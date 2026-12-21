<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { resolve } from '$app/paths';
    import { PUBLIC_STELLAR_NETWORK, PUBLIC_USDC_ISSUER } from '$app/env/public';
    import { getMantecaFlowRegion, sandboxLegalId } from '#lib/config/manteca-regions.ts';
    import { isValidCuit } from '#lib/utils/cuit.ts';
    import { isValidCpf } from '#lib/utils/cpf.ts';
    import { walletStore } from '#lib/stores/wallet.svelte.ts';
    import WalletConnect from '#lib/components/WalletConnect.svelte';
    import TrustlineStatus from '#lib/components/ramp/TrustlineStatus.svelte';
    import AmountInput from '#lib/components/ramp/AmountInput.svelte';
    import QuoteDisplay from '#lib/components/QuoteDisplay.svelte';
    import CompletionStep from '#lib/components/ramp/CompletionStep.svelte';
    import ErrorAlert from '#lib/components/ui/ErrorAlert.svelte';
    import CopyableField from '#lib/components/ui/CopyableField.svelte';
    import DevBox from '#lib/components/ui/DevBox.svelte';
    import { getUsdcAsset } from '#lib/wallet/stellar.ts';
    import { createPoller } from '#lib/utils/poll.svelte.ts';
    import * as manteca from '#lib/api/manteca.ts';
    import type { StellarNetwork } from '#lib/wallet/types.ts';
    import type {
        MantecaUser,
        MantecaQuote,
        MantecaSynthetic,
    } from '#lib/anchors/manteca/index.ts';

    // ------------------------------------------------------------------
    // Region & token derivation (Manteca: BR/AR/CO, fiat → USDC on Stellar)
    // ------------------------------------------------------------------

    const network = (PUBLIC_STELLAR_NETWORK || 'testnet') as StellarNetwork;
    // `?region=` selects the market (defaults to Brazil); everything fiat/rail/
    // KYC-specific derives from the region table.
    const fr = $derived(getMantecaFlowRegion(page.url.searchParams.get('region')));
    const fiatCurrency = $derived(fr.currency);
    const tokenSymbol = 'USDC';
    // Manteca returns no Stellar issuer; inject the network-correct USDC issuer.
    const stellarAsset = getUsdcAsset(PUBLIC_USDC_ISSUER);

    // ------------------------------------------------------------------
    // State machine
    // ------------------------------------------------------------------

    type Step =
        'connect' | 'identity' | 'kyc' | 'idupload' | 'amount' | 'quote' | 'payment' | 'complete';
    let step = $state<Step>('connect');

    // Identity + KYC
    let email = $state('');
    let cpf = $state('');
    let surname = $state('');
    let phoneNumber = $state('');
    let nationality = $state('');
    let sex = $state('');
    let maritalStatus = $state('');
    let birthDate = $state('');
    let street = $state('');
    let missingPersonalData = $state<string[]>([]);
    let user = $state<MantecaUser | null>(null);

    // Identity-document / selfie upload (regions where IDENTITY_VALIDATION or
    // SELFIE_VALIDATION is required, e.g. AR)
    let idFront = $state<File | null>(null);
    let idBack = $state<File | null>(null);
    let selfie = $state<File | null>(null);

    // Ramp state
    let amount = $state('');
    let quote = $state<MantecaQuote | null>(null);
    let synthetic = $state<MantecaSynthetic | null>(null);
    // Per-attempt idempotency key: reused if creation throws and the user retries,
    // so Manteca returns the existing synthetic instead of creating a duplicate.
    let externalId = $state<string | null>(null);
    let hasTrustline = $state(false);

    // UI flags
    let isWorking = $state(false);

    let error = $state<string | null>(null);
    const syntheticPoller = createPoller({
        intervalMs: 5000,
        maxAttempts: 60,
        onTick: pollSynthetic,
    });
    const emailValid = $derived(email.trim().length > 0 && email.includes('@'));

    // "Completing" mode: resuming a user that already has identity on file and a
    // known set of still-missing fields: show/require only those (submit via
    // define-personal-data). Otherwise it's a fresh create (full form).
    const completing = $derived(missingPersonalData.length > 0);

    const missingFieldKeys = $derived(
        new Set(
            missingPersonalData.map((p) => {
                const s = p.startsWith('personalData.') ? p.slice('personalData.'.length) : p;

                return s === 'address.street' ? 'street' : s;
            }),
        ),
    );
    function showField(key: string): boolean {
        return !completing || missingFieldKeys.has(key);
    }
    // Validate the legalId checksum client-side per market (CPF for BR, CUIT for AR).
    function legalIdChecksumValid(v: string): boolean {
        if (fr.exchange === 'BRAZIL') return isValidCpf(v);
        if (fr.exchange === 'ARGENTINA') return isValidCuit(v);
        return true; // other markets: no client-side checksum
    }
    const legalIdInvalid = $derived(cpf.trim().length > 0 && !legalIdChecksumValid(cpf));
    const kycValid = $derived.by(() => {
        const ok = (filled: boolean, key: string) => !showField(key) || filled;
        const legalIdOk = cpf.trim().length > 0 && legalIdChecksumValid(cpf);

        return (
            (completing || legalIdOk) &&
            ok(surname.trim().length > 0, 'surname') &&
            ok(phoneNumber.trim().length > 0, 'phoneNumber') &&
            ok(nationality.trim().length > 0, 'nationality') &&
            ok(sex.trim().length > 0, 'sex') &&
            ok(maritalStatus.trim().length > 0, 'maritalStatus') &&
            ok(birthDate.trim().length > 0, 'birthDate') &&
            ok(street.trim().length > 0, 'street')
        );
    });

    // Adapt MantecaQuote → QuoteDisplay structural shape. Manteca quotes carry a
    // unit price (BRL per USDC) + a fee fraction; derive the leg amounts from the
    // BRL amount the user entered. On-ramp: BRL in, USDC out.
    const displayQuote = $derived.by(() => {
        if (!quote) return null;
        const brl = parseFloat(amount) || 0;
        const price = parseFloat(quote.price) || 0;
        const fee = brl * quote.spreadFraction;
        const usdc = price > 0 ? (brl - fee) / price : 0;
        return {
            fromCurrency: fiatCurrency,
            toCurrency: tokenSymbol,
            fromAmount: brl.toString(),
            toAmount: usdc.toString(),
            exchangeRate: price > 0 ? (1 / price).toString() : '0',
            fee: fee.toString(),
            // Manteca's composed quote has no explicit expiry; show a short window.
            expiresAt: new Date(new Date(quote.quotedAt).getTime() + 60_000).toISOString(),
        };
    });

    // ------------------------------------------------------------------
    // Identity + KYC
    // ------------------------------------------------------------------

    async function createIdentity() {
        if (!emailValid) return;
        isWorking = true;
        error = null;
        try {
            // Detect an in-flight onboarding for this email and resume it rather
            // than re-creating (a duplicate create 409s / 500s). Creation itself
            // happens at the KYC step via submitOnboarding.
            const existing = await manteca.findUser(fetch, { email });
            if (!existing) {
                step = 'kyc';
            } else if (existing.canOperate) {
                user = existing;
                step = 'amount';
            } else if (existing.onboarding?.['IDENTITY_DECLARATION']?.status === 'COMPLETED') {
                // Identity is on file; resume where they left off.
                user = existing;
                missingPersonalData = await manteca.getMissingPersonalData(
                    fetch,
                    existing.numberId,
                );
                step =
                    missingPersonalData.length === 0 && needsIdUpload(existing)
                        ? 'idupload'
                        : 'kyc';
            } else {
                // A user exists for this email but has no identity/CPF on file (a bare
                // account). Manteca won't let us attach identity to an existing email,
                // so it can't be completed, so surface that instead of looping.
                error =
                    'An incomplete account already exists for this email (no identity on file). Use a different email to onboard in the sandbox.';
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to look up Manteca user';
        } finally {
            isWorking = false;
        }
    }

    function fillTestData() {
        cpf = sandboxLegalId(fr);
        surname = 'SILVA';
        phoneNumber = '11999999999';
        nationality = fr.nationalityDefault;
        sex = 'F';
        maritalStatus = 'Soltero';
        birthDate = '1990-01-01';
        street = 'Av Paulista 1000';
    }

    async function submitKyc() {
        if (!kycValid) return;
        isWorking = true;
        error = null;
        try {
            // Only send non-empty fields (in completing mode just the missing ones
            // are shown/filled).
            const personalData = {
                ...(surname.trim() ? { surname } : {}),
                ...(phoneNumber.trim() ? { phoneNumber } : {}),
                ...(nationality.trim() ? { nationality } : {}),
                ...(sex.trim() ? { sex } : {}),
                ...(maritalStatus.trim() ? { maritalStatus } : {}),
                ...(birthDate.trim() ? { birthDate } : {}),
                ...(street.trim() ? { address: { street } } : {}),
            };
            if (user) {
                // Completing an existing user: submit only personalData (a fresh
                // submitOnboarding would 409 on the duplicate email/CPF).
                await manteca.definePersonalData(fetch, user.numberId, personalData);
            } else {
                // Fresh create: submitOnboarding creates the user AND runs KYC.
                try {
                    user = await manteca.submitOnboarding(fetch, {
                        email,
                        legalId: cpf,
                        exchange: fr.exchange,
                        personalData,
                    });
                } catch (err) {
                    // Already exists (dup email or CPF, 409): recover and continue.
                    if (err instanceof manteca.MantecaApiError && err.statusCode === 409) {
                        user =
                            (await manteca.findUser(fetch, { legalId: cpf })) ??
                            (await manteca.findUser(fetch, { email }));

                        if (!user) throw err;
                    } else {
                        throw err;
                    }
                }
            }
            // Re-read the user to pick up canOperate; KYC may not be synchronous.
            const refreshed = user ? await manteca.getUser(fetch, user.numberId) : null;
            if (refreshed) user = refreshed;
            // Discover any still-missing required personalData fields.
            missingPersonalData = user
                ? await manteca.getMissingPersonalData(fetch, user.numberId)
                : [];
            if (missingPersonalData.length > 0) return; // stay on kyc so the user can correct
            step = user && needsIdUpload(user) ? 'idupload' : 'amount';
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to submit Manteca KYC';
        } finally {
            isWorking = false;
        }
    }

    // True when the user still owes a KYC task (identity document and/or selfie).
    function taskPending(u: MantecaUser, key: string): boolean {
        const s = u.onboarding?.[key];
        return !!s?.required && s.status !== 'COMPLETED';
    }
    function needsIdUpload(u: MantecaUser): boolean {
        return (
            !u.canOperate &&
            (taskPending(u, 'IDENTITY_VALIDATION') || taskPending(u, 'SELFIE_VALIDATION'))
        );
    }
    const needsDocument = $derived(!!user && taskPending(user, 'IDENTITY_VALIDATION'));
    const needsSelfie = $derived(!!user && taskPending(user, 'SELFIE_VALIDATION'));
    // A FAILED task carries Manteca's rejectionReason; surface it so the user can re-upload.
    function rejectionOf(key: string): string | null {
        const s = user?.onboarding?.[key];
        return s?.status === 'FAILED' ? (s.rejectionReason ?? 'no reason given') : null;
    }
    const documentRejection = $derived(rejectionOf('IDENTITY_VALIDATION'));
    const selfieRejection = $derived(rejectionOf('SELFIE_VALIDATION'));

    async function uploadIdentity() {
        if (!user) return;
        if ((needsDocument && !idFront) || (needsSelfie && !selfie)) return;
        isWorking = true;
        error = null;
        try {
            const uploaded: { key: string; label: string }[] = [];
            if (needsDocument && idFront) {
                // Both FRONT and BACK are required; reuse the front image for the back
                // if the user only has a single-sided document.
                const back = idBack ?? idFront;
                await manteca.uploadIdentityImage(fetch, {
                    userAnyId: user.numberId,
                    side: 'FRONT',
                    fileName: idFront.name,
                    file: idFront,
                });
                await manteca.uploadIdentityImage(fetch, {
                    userAnyId: user.numberId,
                    side: 'BACK',
                    fileName: back.name,
                    file: back,
                });
                uploaded.push({ key: 'IDENTITY_VALIDATION', label: 'identity document' });
            }
            if (needsSelfie && selfie) {
                await manteca.uploadIdentityImage(fetch, {
                    userAnyId: user.numberId,
                    side: 'SELFIE',
                    fileName: selfie.name,
                    file: selfie,
                });
                uploaded.push({ key: 'SELFIE_VALIDATION', label: 'selfie' });
            }
            // A task that was already FAILED before this upload only counts as a new
            // rejection once Manteca has moved it off FAILED (i.e. re-reviewed it).
            let staleFailed = uploaded
                .filter((t) => user?.onboarding?.[t.key]?.status === 'FAILED')
                .map((t) => t.key);
            // Verification is async; poll until the user can operate.
            for (let i = 0; i < 15; i++) {
                await new Promise((r) => setTimeout(r, 4000));
                const u = await manteca.getUser(fetch, user.numberId);
                if (u) user = u;
                if (u?.canOperate) {
                    step = 'amount';
                    return;
                }
                for (const t of uploaded) {
                    const s = u?.onboarding?.[t.key];
                    if (s?.status !== 'FAILED') {
                        staleFailed = staleFailed.filter((k) => k !== t.key);
                    } else if (!staleFailed.includes(t.key)) {
                        error = `Manteca rejected your ${t.label}: ${s.rejectionReason ?? 'no reason given'}. Re-upload and try again.`;
                        return;
                    }
                }
            }
            error =
                'Identity uploaded, but Manteca is still verifying it. In the sandbox some verifications never finish; if this persists, start over with a new email and ID.';
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to upload identity document';
        } finally {
            isWorking = false;
        }
    }

    // "Fill test data" equivalent for the identity step: load the bundled sample
    // document so the sandbox flow can be exercised without a real ID.
    async function fillSampleId() {
        error = null;
        try {
            const res = await fetch('/sample-dni.jpg');
            const blob = await res.blob();
            idFront = new File([blob], 'sample-dni.jpg', { type: blob.type || 'image/jpeg' });
            idBack = null;
        } catch {
            error = 'Could not load the sample document.';
        }
    }

    // Same sample image, for the SELFIE_VALIDATION task.
    async function fillSampleSelfie() {
        error = null;
        try {
            const res = await fetch('/sample-dni.jpg');
            const blob = await res.blob();
            selfie = new File([blob], 'sample-selfie.jpg', { type: blob.type || 'image/jpeg' });
        } catch {
            error = 'Could not load the sample image.';
        }
    }

    // ------------------------------------------------------------------
    // Quote
    // ------------------------------------------------------------------

    async function getQuote() {
        if (!amount) return;
        isWorking = true;
        error = null;
        // A fresh quote for a (possibly new) amount starts a new ramp attempt.
        externalId = null;
        depositSimulated = false;
        try {
            quote = await manteca.getQuote(fetch, {
                ramp: 'onramp',
                asset: tokenSymbol,
                against: fiatCurrency,
            });
            step = 'quote';
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to get quote';
        } finally {
            isWorking = false;
        }
    }

    async function refreshQuote() {
        if (!amount) return;
        isWorking = true;
        try {
            quote = await manteca.getQuote(fetch, {
                ramp: 'onramp',
                asset: tokenSymbol,
                against: fiatCurrency,
            });
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to refresh quote';
        } finally {
            isWorking = false;
        }
    }

    // ------------------------------------------------------------------
    // Synthetic creation + polling
    // ------------------------------------------------------------------

    async function confirmQuote() {
        if (!quote || !user || !walletStore.publicKey) return;
        isWorking = true;
        error = null;
        // Keep the key across retries of this attempt (idempotent create).
        externalId ??= crypto.randomUUID();
        try {
            synthetic = await manteca.createRampOn(fetch, {
                userAnyId: user.numberId,
                asset: tokenSymbol,
                against: fiatCurrency,
                againstAmount: amount,
                stellarAddress: walletStore.publicKey,
                externalId,
            });
            step = 'payment';
            syntheticPoller.start();
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to create on-ramp';
        } finally {
            isWorking = false;
        }
    }

    async function pollSynthetic({ stop }: { stop: () => void }) {
        if (!synthetic) return;
        const updated = await manteca.getSynthetic(fetch, synthetic.id);
        if (!updated) return;
        synthetic = updated;
        if (updated.failed) {
            // CANCELLED is the only terminal failure.
            error = `Manteca cancelled this on-ramp: ${updated.failureReason ?? 'no reason given'}.`;
            stop();
        } else if (updated.isTerminal && updated.status === 'COMPLETED') {
            step = 'complete';
            stop();
        }
        // `updated.retrying`: a stage errored but Manteca is retrying it, so keep
        // polling; the step view shows a non-fatal notice.
    }

    // Sandbox only: credit the static deposit address (AR CVU) with the order amount.
    let isSimulatingDeposit = $state(false);
    let depositSimulated = $state(false);

    async function simulateDeposit() {
        const legalEntity = fr.sandboxDepositEntity;
        if (!user || !legalEntity) return;
        isSimulatingDeposit = true;
        error = null;
        try {
            await manteca.createSandboxDeposit(fetch, {
                userAnyId: user.numberId,
                legalEntity,
                asset: fiatCurrency,
                amount,
            });
            depositSimulated = true;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to simulate deposit';
        } finally {
            isSimulatingDeposit = false;
        }
    }

    // ------------------------------------------------------------------
    // Reset / lifecycle
    // ------------------------------------------------------------------

    function reset() {
        amount = '';
        quote = null;
        synthetic = null;
        externalId = null;
        depositSimulated = false;
        error = null;
        step = 'amount';
        syntheticPoller.stop();
    }

    function clearError() {
        error = null;
    }

    onMount(() => {
        return () => syntheticPoller.stop();
    });
</script>

<div class="mx-auto max-w-2xl px-4 py-8">
    <header class="mb-6 flex items-center justify-between">
        <div>
            <a href={resolve('anchors/manteca')} class="text-sm text-indigo-600 hover:underline">
                ← Manteca
            </a>

            <h1 class="mt-1 text-2xl font-semibold text-gray-900">
                On-Ramp ({fiatCurrency} → {tokenSymbol})
            </h1>
            <p class="mt-1 text-sm text-gray-500">
                Buy {tokenSymbol} on Stellar with {fiatCurrency} via Manteca's {fr.railLabel} rail.
            </p>
        </div>
        <WalletConnect />
    </header>

    <!-- =================== CONNECT ============================== -->
    {#if step === 'connect'}
        <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            {#if !walletStore.isConnected}
                <h2 class="text-lg font-semibold text-gray-900">Connect your wallet</h2>
                <p class="mt-1 text-sm text-gray-500">
                    Manteca delivers USDC to your Stellar public key. Connect Varial to continue.
                </p>
            {:else}
                <h2 class="text-lg font-semibold text-gray-900">Start</h2>
                <p class="mt-1 text-sm text-gray-500">
                    Next we'll create your Manteca user and run KYC.
                </p>
                <button
                    onclick={() => (step = 'identity')}
                    class="mt-6 w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                    Continue
                </button>
            {/if}
        </div>
    {/if}

    <!-- =================== IDENTITY ============================== -->
    {#if step === 'identity'}
        <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <h2 class="text-lg font-semibold text-gray-900">Your email</h2>
            <p class="mt-1 text-sm text-gray-500">
                Manteca scopes your user account to an email address.
            </p>

            <label class="mt-4 block">
                <span class="text-sm font-medium text-gray-700">Email</span>
                <input
                    type="email"
                    bind:value={email}
                    placeholder="you@example.com"
                    class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                />
            </label>

            <button
                onclick={createIdentity}
                disabled={!emailValid || isWorking}
                class="mt-6 w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
                {isWorking ? 'Creating…' : 'Continue'}
            </button>
        </div>
    {/if}

    <!-- =================== KYC =================================== -->
    {#if step === 'kyc'}
        <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div class="flex items-start justify-between">
                <div>
                    <h2 class="text-lg font-semibold text-gray-900">Identity verification</h2>
                    <p class="mt-1 text-sm text-gray-500">
                        Enter your {fr.legalIdLabel} and personal details. Manteca auto-populates some
                        fields (name, birth date, work) from the {fr.legalIdLabel}; the rest is
                        required.
                    </p>
                </div>
                <button
                    onclick={fillTestData}
                    class="shrink-0 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                    Fill test data
                </button>
            </div>

            {#if !completing}
                <label class="mt-6 block">
                    <span class="text-sm font-medium text-gray-700">{fr.legalIdLabel}</span>
                    <input
                        type="text"
                        bind:value={cpf}
                        placeholder={fr.legalIdPlaceholder}
                        class="mt-1 block w-full rounded-md border px-3 py-2 font-mono text-sm focus:ring-indigo-500 {legalIdInvalid
                            ? 'border-red-400 focus:border-red-500'
                            : 'border-gray-300 focus:border-indigo-500'}"
                    />
                    {#if legalIdInvalid}
                        <span class="mt-1 block text-xs text-red-600">
                            Invalid {fr.legalIdLabel}.
                        </span>
                    {/if}
                </label>
            {/if}

            {#if showField('surname')}
                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Surname</span>
                    <input
                        type="text"
                        bind:value={surname}
                        placeholder="SILVA"
                        class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                    />
                </label>
            {/if}

            {#if showField('phoneNumber')}
                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Phone number</span>
                    <input
                        type="text"
                        bind:value={phoneNumber}
                        placeholder="11999999999"
                        class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                    />
                </label>
            {/if}

            {#if showField('nationality')}
                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Nationality</span>
                    <input
                        type="text"
                        bind:value={nationality}
                        placeholder="Brasil"
                        class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                    />
                </label>
            {/if}

            {#if showField('sex')}
                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Sex</span>
                    <select
                        bind:value={sex}
                        class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                    >
                        <option value="" disabled>Select…</option>
                        <option value="M">M</option>
                        <option value="F">F</option>
                    </select>
                </label>
            {/if}

            {#if showField('maritalStatus')}
                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Marital status</span>
                    <select
                        bind:value={maritalStatus}
                        class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                    >
                        <option value="" disabled>Select…</option>
                        <option value="Soltero">Soltero</option>
                        <option value="Casado">Casado</option>
                        <option value="Divorciado">Divorciado</option>
                        <option value="Viudo">Viudo</option>
                        <option value="Otros">Otros</option>
                    </select>
                </label>
            {/if}

            {#if showField('birthDate')}
                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Date of birth</span>
                    <input
                        type="date"
                        bind:value={birthDate}
                        class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                    />
                </label>
            {/if}

            {#if showField('street')}
                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Address street</span>
                    <input
                        type="text"
                        bind:value={street}
                        placeholder="Av Paulista 1000"
                        class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                    />
                </label>
            {/if}

            {#if missingPersonalData.length > 0}
                <div class="mt-4 rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                    <p class="font-medium">Manteca still needs more information</p>
                    <ul class="mt-1 list-inside list-disc">
                        {#each missingPersonalData as field (field)}
                            <li class="font-mono">{field}</li>
                        {/each}
                    </ul>
                </div>
            {/if}

            {#if user && !user.canOperate}
                <p class="mt-3 text-xs text-amber-700">
                    Account status: <span class="font-mono">{user.status}</span>. You can continue
                    once Manteca activates the account; KYC may take a moment to settle.
                </p>
            {/if}

            <button
                onclick={submitKyc}
                disabled={!kycValid || isWorking}
                class="mt-6 w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
                {isWorking ? 'Submitting…' : 'Submit KYC'}
            </button>
        </div>
    {/if}

    <!-- =================== IDENTITY UPLOAD ======================= -->
    {#if step === 'idupload'}
        <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <h2 class="text-lg font-semibold text-gray-900">Identity verification</h2>
            <p class="mt-1 text-sm text-gray-500">
                {fr.exchange} requires {needsDocument && needsSelfie
                    ? `a photo of your identity document (${fr.legalIdLabel}) and a selfie`
                    : needsSelfie
                      ? 'a selfie'
                      : `a photo of your identity document (${fr.legalIdLabel})`}. Manteca verifies
                it before your account can operate.
            </p>

            {#if needsDocument}
                <div class="mt-6 flex items-start justify-between">
                    <h3 class="text-sm font-semibold text-gray-900">Identity document</h3>
                    <button
                        onclick={fillSampleId}
                        class="shrink-0 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                        Use sample document
                    </button>
                </div>

                {#if documentRejection}
                    <div class="mt-3 rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                        <p class="font-medium">Manteca rejected your identity document</p>
                        <p class="mt-1">{documentRejection}</p>
                        <p class="mt-1">Upload a new image to try again.</p>
                    </div>
                {/if}

                {#if idFront}
                    <p class="mt-3 text-xs text-gray-500">
                        Selected: <span class="font-mono">{idFront.name}</span>
                    </p>
                {/if}

                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Document (front)</span>
                    <input
                        type="file"
                        accept="image/*"
                        onchange={(e) => (idFront = e.currentTarget.files?.[0] ?? null)}
                        class="mt-1 block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700"
                    />
                </label>

                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">
                        Document (back, optional)
                    </span>
                    <input
                        type="file"
                        accept="image/*"
                        onchange={(e) => (idBack = e.currentTarget.files?.[0] ?? null)}
                        class="mt-1 block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700"
                    />
                    <span class="mt-1 block text-xs text-gray-400">
                        Leave empty to reuse the front image for both sides.
                    </span>
                </label>
            {/if}

            {#if needsSelfie}
                <div class="mt-6 flex items-start justify-between">
                    <h3 class="text-sm font-semibold text-gray-900">Selfie</h3>
                    <button
                        onclick={fillSampleSelfie}
                        class="shrink-0 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                        Use sample image
                    </button>
                </div>

                {#if selfieRejection}
                    <div class="mt-3 rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                        <p class="font-medium">Manteca rejected your selfie</p>
                        <p class="mt-1">{selfieRejection}</p>
                        <p class="mt-1">Upload a new image to try again.</p>
                    </div>
                {/if}

                {#if selfie}
                    <p class="mt-3 text-xs text-gray-500">
                        Selected: <span class="font-mono">{selfie.name}</span>
                    </p>
                {/if}

                <label class="mt-4 block">
                    <span class="text-sm font-medium text-gray-700">Selfie</span>
                    <input
                        type="file"
                        accept="image/*"
                        onchange={(e) => (selfie = e.currentTarget.files?.[0] ?? null)}
                        class="mt-1 block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700"
                    />
                </label>
            {/if}

            <button
                onclick={uploadIdentity}
                disabled={(needsDocument && !idFront) || (needsSelfie && !selfie) || isWorking}
                class="mt-6 w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
                {isWorking ? 'Uploading & verifying…' : 'Upload & verify'}
            </button>
        </div>
    {/if}

    <!-- =================== AMOUNT ================================ -->
    {#if step === 'amount'}
        <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            {#if user && !user.canOperate}
                <div class="mb-4 rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                    <p class="font-medium">
                        Manteca can't operate this account yet (status: {user.status}).
                    </p>
                    <p class="mt-1">
                        You can continue, but Manteca will only deliver USDC once verification
                        completes.
                    </p>
                </div>
            {/if}

            <h2 class="text-lg font-semibold text-gray-900">Amount</h2>
            <p class="mt-1 text-sm text-gray-500">
                Enter the {fiatCurrency} amount to convert to {tokenSymbol}.
            </p>

            <TrustlineStatus
                {stellarAsset}
                {network}
                onStatusChange={(s) => (hasTrustline = s.hasTrustline)}
            />

            <AmountInput
                bind:amount
                label="Amount ({fiatCurrency})"
                placeholder="100"
                inputPrefix={fr.currencySymbol}
                isWalletConnected={walletStore.isConnected}
                {hasTrustline}
                isGettingQuote={isWorking}
                onSubmit={getQuote}
            />
        </div>
    {/if}

    <!-- =================== QUOTE ================================= -->
    {#if step === 'quote' && displayQuote}
        <div class="space-y-4">
            <QuoteDisplay quote={displayQuote} onRefresh={refreshQuote} isRefreshing={isWorking} />
            <div class="flex gap-3">
                <button
                    onclick={() => (step = 'amount')}
                    class="flex-1 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                    Cancel
                </button>
                <button
                    onclick={confirmQuote}
                    disabled={isWorking}
                    class="flex-1 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                    {isWorking ? 'Creating order…' : `Confirm & get ${fr.railLabel} details`}
                </button>
            </div>
        </div>
    {/if}

    <!-- =================== PAYMENT =============================== -->
    {#if step === 'payment' && synthetic}
        <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div class="flex items-center justify-between">
                <h2 class="text-lg font-semibold text-gray-900">Pay via {fr.railLabel}</h2>
                <span
                    class="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800"
                >
                    {synthetic.status}
                </span>
            </div>

            {#if synthetic.details.depositQr || synthetic.details.depositAddress || synthetic.details.depositAlias}
                <div class="mt-4 space-y-3 rounded-md bg-gray-50 p-4 text-sm">
                    {#if synthetic.details.depositQr}
                        <div>
                            <span class="text-gray-500">{fr.railLabel} code (copy & paste)</span>
                            <p class="font-medium">
                                <CopyableField value={synthetic.details.depositQr.code} mono />
                            </p>
                        </div>
                        <div>
                            <span class="text-gray-500">QR</span>
                            <p class="font-medium">
                                <a
                                    href={synthetic.details.depositQr.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="text-indigo-600 underline"
                                >
                                    Open {fr.railLabel} QR
                                </a>
                            </p>
                        </div>
                    {/if}
                    {#if synthetic.details.depositAddress}
                        <div>
                            <span class="text-gray-500">{fr.railLabel} deposit</span>
                            <p class="font-medium">
                                <CopyableField value={synthetic.details.depositAddress} mono />
                            </p>
                        </div>
                    {/if}
                    {#if synthetic.details.depositAlias}
                        <div>
                            <span class="text-gray-500">Alias</span>
                            <p class="font-medium">
                                <CopyableField value={synthetic.details.depositAlias} mono />
                            </p>
                        </div>
                    {/if}
                    <div class="border-t border-gray-200 pt-3">
                        <span class="text-gray-500">Amount</span>
                        <p class="text-xl font-bold text-indigo-600">
                            <CopyableField
                                value="{fr.currencySymbol} {parseFloat(amount).toLocaleString()}"
                            />
                        </p>
                    </div>
                </div>
            {:else}
                <div class="mt-4 rounded-md bg-amber-50 p-4 text-sm text-amber-800">
                    No {fr.railLabel} instructions were returned for this synthetic. Synthetic ID:
                    <CopyableField value={synthetic.id} mono />
                </div>
            {/if}

            {#if fr.sandboxDepositEntity && !synthetic.isTerminal}
                <button
                    onclick={simulateDeposit}
                    disabled={isSimulatingDeposit || depositSimulated}
                    class="mt-4 w-full rounded-md border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                    {isSimulatingDeposit
                        ? 'Simulating deposit…'
                        : depositSimulated
                          ? 'Deposit simulated'
                          : 'Simulate deposit (sandbox)'}
                </button>
            {/if}

            <!--
                Sandbox deposits: Brazil PIX and Colombia BRE-B QR deposits are
                auto-detected by the sandbox, which converts and advances the
                synthetic on its own. Argentina's static CVU deposit is not; it is
                credited via the sandbox create-deposit action (the button above,
                shown when the region sets `sandboxDepositEntity`). The Stellar
                WITHDRAW leg then settles real testnet USDC to the wallet. The
                poller below reflects real synthetic status.
            -->

            {#if synthetic.retrying}
                <div class="mt-4 rounded-md bg-amber-50 p-4 text-sm text-amber-800">
                    <p class="font-medium">Manteca is retrying a stage</p>
                    <p class="mt-1">
                        Manteca hit an error on a stage and is retrying it ({synthetic.failureReason ??
                            'no reason given'}). This can take a few minutes.
                    </p>
                </div>
            {/if}

            <div class="mt-6">
                {#if syntheticPoller.timedOut}
                    <div class="rounded-md bg-amber-50 p-4 text-sm text-amber-800">
                        <p class="font-medium">Still processing</p>
                        <p class="mt-1">
                            We haven't detected delivery yet. You can close this page and check back
                            later.
                        </p>
                        <div class="mt-3">
                            <span class="text-xs text-amber-600">Synthetic ID</span>
                            <p class="mt-0.5"><CopyableField value={synthetic.id} mono /></p>
                        </div>
                    </div>
                {:else}
                    <p class="text-center text-sm text-gray-500">
                        Waiting for confirmation… polling Manteca.
                    </p>
                {/if}
            </div>
        </div>
    {/if}

    <!-- =================== COMPLETE ============================== -->
    {#if step === 'complete' && synthetic}
        {@const usdcOut = displayQuote?.toAmount}
        {@const completionDetails = usdcOut
            ? [{ label: 'Amount', value: `${usdcOut} ${tokenSymbol}` }]
            : []}
        <CompletionStep
            title="{tokenSymbol} delivered"
            message="Manteca sent {tokenSymbol} to your Stellar wallet."
            details={completionDetails}
            onReset={reset}
        />
    {/if}

    {#if error}
        <ErrorAlert message={error} onDismiss={clearError} />
    {/if}
</div>

<section class="mx-auto mt-8 max-w-2xl px-4">
    <DevBox
        items={[
            {
                text: 'View this page source',
                link: 'https://github.com/ElliotFriend/regional-starter-pack/blob/main/src/routes/anchors/manteca/onramp/+page.svelte',
            },
            {
                text: 'View MantecaClient',
                link: 'https://github.com/ElliotFriend/regional-starter-pack/blob/main/src/lib/anchors/manteca/client.ts',
            },
            {
                text: 'View Manteca API routes',
                link: 'https://github.com/ElliotFriend/regional-starter-pack/tree/main/src/routes/api/anchor/manteca',
            },
        ]}
    />
</section>
