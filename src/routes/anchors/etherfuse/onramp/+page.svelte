<script lang="ts">
    import { onMount, untrack } from 'svelte';
    import { page } from '$app/state';
    import { resolve } from '$app/paths';
    import { PUBLIC_STELLAR_NETWORK } from '$app/env/public';
    import { walletStore } from '#lib/stores/wallet.svelte.ts';
    import WalletConnect from '#lib/components/WalletConnect.svelte';
    import TrustlineStatus from '#lib/components/ramp/TrustlineStatus.svelte';
    import AmountInput from '#lib/components/ramp/AmountInput.svelte';
    import QuoteDisplay from '#lib/components/QuoteDisplay.svelte';
    import CompletionStep from '#lib/components/ramp/CompletionStep.svelte';
    import ErrorAlert from '#lib/components/ui/ErrorAlert.svelte';
    import CopyableField from '#lib/components/ui/CopyableField.svelte';
    import DevBox from '#lib/components/ui/DevBox.svelte';
    import { getStellarAsset } from '#lib/wallet/stellar.ts';
    import { createPoller } from '#lib/utils/poll.svelte.ts';
    import * as ef from '#lib/api/etherfuse.ts';
    import { EtherfuseApiError } from '#lib/api/etherfuse.ts';
    import { generateTestClabe, isRailReady } from '#lib/anchors/etherfuse/index.ts';
    import type { StellarNetwork } from '#lib/wallet/types.ts';
    import type {
        EtherfuseOrganization,
        EtherfuseKycStatus,
        EtherfusePaymentAccount,
        EtherfuseQuote,
        EtherfuseOrder,
    } from '#lib/anchors/etherfuse/index.ts';

    // ------------------------------------------------------------------
    // Token derivation (Mexico only; Brazil is not yet on the v2 API)
    // ------------------------------------------------------------------

    const CETES_ISSUER = 'GC3CW7EDYRTWQ635VDIGY6S4ZUF5L6TQ7AA4MWS7LEQDBLUSZXV7UPS4';
    const SANDBOX_CAP_MXN = 500;

    const network = (PUBLIC_STELLAR_NETWORK || 'testnet') as StellarNetwork;

    const isBrazil = $derived(page.url.searchParams.get('region') === 'brazil');
    const fiatCurrency = 'MXN';
    const tokenSymbol = 'CETES';
    const rail = 'SPEI';
    const currencySymbol = '$';
    const stellarAsset = getStellarAsset(tokenSymbol, CETES_ISSUER);

    // ------------------------------------------------------------------
    // State machine
    // ------------------------------------------------------------------

    type Step = 'onboarding' | 'amount' | 'quote' | 'payment' | 'complete';
    let step = $state<Step>('onboarding');

    // Onboarding sub-state
    let email = $state('');
    let organization = $state<EtherfuseOrganization | null>(null);
    let kycStatus = $state<EtherfuseKycStatus | null>(null);
    let accounts = $state<EtherfusePaymentAccount[]>([]);
    // True when personal data or the occupation answer is still missing (partial KYC).
    let kycNeedsForm = $state(false);
    // Wallet the organization was created for; plain variable, never read reactively.
    let organizationWallet: string | null = null;
    let clabe = $state('');

    let firstName = $state('');
    let lastName = $state('');
    let dateOfBirth = $state('');
    let rfc = $state('');
    let curp = $state('');
    let street = $state('');
    let city = $state('');
    let region = $state('');
    let postalCode = $state('');

    // Ramp state
    let amount = $state('');
    let quote = $state<EtherfuseQuote | null>(null);
    let order = $state<EtherfuseOrder | null>(null);
    let hasTrustline = $state(false);

    // UI flags
    let isWorking = $state(false);
    let error = $state<string | null>(null);

    // Sandbox
    let isSimulatingFiat = $state(false);
    let fiatSimulated = $state(false);

    // Polling: KYC and rail readiness run until done (capped at 10 min); the
    // order polls every 4s for ~5.5 min (funded to completed takes ~80s).
    const kycPoller = createPoller({
        intervalMs: 5000,
        maxAttempts: 120,
        onTick: pollKyc,
    });
    const railPoller = createPoller({
        intervalMs: 4000,
        maxAttempts: 150,
        onTick: pollAccounts,
    });
    const orderPoller = createPoller({
        intervalMs: 4000,
        maxAttempts: 80,
        onTick: pollOrder,
    });

    const kycApproved = $derived(kycStatus === 'approved');
    const bankAccount = $derived(accounts.find((a) => a.kind === 'bank') ?? null);
    const walletAccount = $derived(
        accounts.find(
            (a) =>
                a.kind === 'wallet' &&
                a.details.kind === 'wallet' &&
                a.details.address === walletStore.publicKey,
        ) ?? null,
    );
    const bankReady = $derived(bankAccount ? isRailReady(bankAccount, 'spei', 'source') : false);
    const walletReady = $derived(
        walletAccount ? isRailReady(walletAccount, 'stellar', 'destination') : false,
    );

    const orderTerminal = $derived(
        order?.status === 'failed' || order?.status === 'canceled' || order?.status === 'refunded',
    );
    const kycPending = $derived(kycStatus === 'submitted' || kycStatus === 'inProgress');

    const exceedsCap = $derived(parseFloat(amount) > SANDBOX_CAP_MXN);

    const funding = $derived(order?.fundingInstructions ?? null);
    const fundingDestination = $derived(
        funding?.destination && 'clabe' in funding.destination ? funding.destination : null,
    );

    // ------------------------------------------------------------------
    // Adapt EtherfuseQuote to the QuoteDisplay primitive's structural shape
    // ------------------------------------------------------------------

    const displayQuote = $derived(
        quote
            ? {
                  id: quote.quoteId,
                  fromCurrency: quote.sourceAsset.split(':')[0],
                  toCurrency: quote.destinationAsset.split(':')[0],
                  fromAmount: quote.sourceAmount,
                  toAmount: quote.destinationAmount,
                  exchangeRate: quote.rateAfterFees,
                  fee: quote.feeAmount,
                  expiresAt: quote.expiresAt,
                  createdAt: quote.createdAt,
              }
            : null,
    );

    // ------------------------------------------------------------------
    // Onboarding actions
    // ------------------------------------------------------------------

    async function startOnboarding() {
        if (!walletStore.publicKey) return;
        if (!email) {
            error = 'Email is required';
            return;
        }
        isWorking = true;
        error = null;
        try {
            const org = await ef.ensureOrganization(fetch, {
                stellarPublicKey: walletStore.publicKey,
                email,
                displayName: email.split('@')[0] || 'Etherfuse user',
            });
            organization = org;
            organizationWallet = walletStore.publicKey;
            const kyc = await ef.getKyc(fetch, org.id);
            kycStatus = kyc.status;
            // A returning wallet may have only part of the KYC on file. Show the
            // form until personal data and occupation are both satisfied; poll
            // only once they are and approval is pending.
            const satisfied = (type: string) =>
                kyc.requirements?.some((r) => r.type === type && r.status === 'satisfied') ?? false;
            kycNeedsForm = !satisfied('personalData') || !satisfied('occupation');
            if (kyc.status === 'approved') {
                kycNeedsForm = false;
                await enterBankStep();
            } else if (
                !kycNeedsForm &&
                (kyc.status === 'submitted' || kyc.status === 'inProgress')
            ) {
                kycPoller.start();
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to start onboarding';
        } finally {
            isWorking = false;
        }
    }

    function fillTestData() {
        firstName = 'CARLOS';
        lastName = 'RAMIREZ LOPEZ';
        dateOfBirth = '1990-01-01';
        rfc = 'HEGL900101AB6';
        curp = 'HEGL900101MDFRNT00';
        street = 'Av Reforma 100';
        city = 'Ciudad de Mexico';
        region = 'CDMX';
        postalCode = '06600';
    }

    async function submitKyc(event: SubmitEvent) {
        event.preventDefault();
        if (!organization) return;
        isWorking = true;
        error = null;
        try {
            await ef.submitSandboxKyc(fetch, organization.id, {
                firstName,
                lastName,
                dateOfBirth,
                taxId: rfc,
                country: 'MEX',
                curp,
                address: { street, city, region, postalCode, country: 'MEX' },
            });
            await ef.approveSandboxKyc(fetch, organization.id);
            kycStatus = 'submitted';
            kycNeedsForm = false;
            kycPoller.start();
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to submit KYC';
        } finally {
            isWorking = false;
        }
    }

    let kycBusy = false;
    let accountsBusy = false;
    let orderBusy = false;

    async function retryKyc() {
        if (!organization) return;
        isWorking = true;
        error = null;
        try {
            await ef.approveSandboxKyc(fetch, organization.id);
            kycPoller.start();
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to retry verification';
        } finally {
            isWorking = false;
        }
    }

    function retryRails() {
        railPoller.start();
    }

    async function pollKyc({ stop }: { stop: () => void }) {
        if (!organization || kycBusy) return;
        kycBusy = true;
        try {
            const kyc = await ef.getKyc(fetch, organization.id);
            kycStatus = kyc.status;
            if (kyc.status === 'approved') {
                stop();
                await enterBankStep();
            } else if (kyc.status === 'denied') {
                stop();
                error = kyc.userMessage ?? 'Identity verification was denied';
            }
        } catch (err) {
            console.warn('[Etherfuse onramp] KYC status poll failed:', err);
        } finally {
            kycBusy = false;
        }
    }

    async function enterBankStep() {
        await refreshAccounts();
        if (bankReady && walletReady) {
            step = 'amount';
        } else if (bankAccount && walletAccount) {
            railPoller.start();
        }
    }

    async function refreshAccounts() {
        if (!organization) return;
        accounts = await ef.listPaymentAccounts(fetch, organization.id);
    }

    async function pollAccounts({ stop }: { stop: () => void }) {
        if (accountsBusy) return;
        accountsBusy = true;
        try {
            await refreshAccounts();
            if (bankReady && walletReady) {
                stop();
                step = 'amount';
            }
        } catch (err) {
            console.warn('[Etherfuse onramp] Account poll failed:', err);
        } finally {
            accountsBusy = false;
        }
    }

    async function registerAccounts() {
        if (!organization || !walletStore.publicKey) return;
        if (!bankAccount && !clabe) {
            error = 'Enter a CLABE or generate a test one';
            return;
        }
        isWorking = true;
        error = null;
        try {
            if (!bankAccount) {
                await ef.registerClabe(fetch, organization.id, clabe);
            }
            if (!walletAccount) {
                await ef.registerStellarWallet(fetch, organization.id, walletStore.publicKey);
            }
            await refreshAccounts();
            if (bankReady && walletReady) {
                step = 'amount';
            } else {
                railPoller.start();
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to register accounts';
            if (err instanceof EtherfuseApiError && err.code === 'payment-account-unavailable') {
                error += ' Generate a new test CLABE and retry.';
            }
        } finally {
            isWorking = false;
        }
    }

    // ------------------------------------------------------------------
    // Quote
    // ------------------------------------------------------------------

    async function requestQuote(): Promise<EtherfuseQuote | null> {
        if (!amount || !organization || !bankAccount || !walletAccount) {
            error = 'Bank account or wallet not registered yet. Finish onboarding first.';
            return null;
        }
        return ef.createQuote(fetch, {
            organizationId: organization.id,
            sourceAccountId: bankAccount.id,
            destinationAccountId: walletAccount.id,
            direction: 'onramp',
            sourceAmount: amount,
        });
    }

    async function getQuote() {
        isWorking = true;
        error = null;
        try {
            const q = await requestQuote();
            if (!q) return;
            quote = q;
            step = 'quote';
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to get quote';
        } finally {
            isWorking = false;
        }
    }

    async function refreshQuote() {
        isWorking = true;
        error = null;
        try {
            const q = await requestQuote();
            if (q) quote = q;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to refresh quote';
        } finally {
            isWorking = false;
        }
    }

    // ------------------------------------------------------------------
    // Order creation + polling
    // ------------------------------------------------------------------

    async function confirmQuote() {
        if (!quote || !organization) return;
        isWorking = true;
        error = null;
        try {
            order = await ef.createOrder(fetch, organization.id, quote.quoteId);
            step = 'payment';
            orderPoller.start();
        } catch (err) {
            if (
                (err instanceof EtherfuseApiError && err.code === 'quote-expired') ||
                (err instanceof Error && /expire/i.test(err.message))
            ) {
                error = 'Quote expired, refresh to continue';
            } else {
                error = err instanceof Error ? err.message : 'Failed to create order';
            }
        } finally {
            isWorking = false;
        }
    }

    async function pollOrder({ stop }: { stop: () => void }) {
        if (!order || !organization || orderBusy) return;
        orderBusy = true;
        let updated: EtherfuseOrder;
        try {
            updated = await ef.getOrder(fetch, organization.id, order.id);
        } catch (err) {
            // A freshly created order can briefly 404; keep polling.
            if (!(err instanceof EtherfuseApiError && err.statusCode === 404)) {
                console.warn('[Etherfuse onramp] Order poll failed:', err);
            }
            return;
        } finally {
            orderBusy = false;
        }
        order = updated;
        if (updated.status === 'completed') {
            step = 'complete';
            stop();
        } else if (
            updated.status === 'failed' ||
            updated.status === 'canceled' ||
            updated.status === 'refunded'
        ) {
            stop();
        }
    }

    function keepChecking() {
        orderPoller.start();
    }

    // ------------------------------------------------------------------
    // Sandbox
    // ------------------------------------------------------------------

    async function simulateDeposit() {
        if (!order || !organization) return;
        isSimulatingFiat = true;
        error = null;
        try {
            await ef.simulateFiatReceived(fetch, organization.id, order.id, amount);
            fiatSimulated = true;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to simulate deposit';
        } finally {
            isSimulatingFiat = false;
        }
    }

    // ------------------------------------------------------------------
    // Reset / lifecycle
    // ------------------------------------------------------------------

    function reset() {
        orderPoller.stop();
        amount = '';
        quote = null;
        order = null;
        error = null;
        fiatSimulated = false;
        step = 'amount';
    }

    function resetForWalletChange() {
        kycPoller.stop();
        railPoller.stop();
        orderPoller.stop();
        organization = null;
        organizationWallet = null;
        accounts = [];
        kycStatus = null;
        kycNeedsForm = false;
        amount = '';
        quote = null;
        order = null;
        fiatSimulated = false;
        error = null;
        step = 'onboarding';
    }

    function clearError() {
        error = null;
    }

    // Start over when the wallet changes (or disconnects) after the organization
    // was set. Only local state is reset; nothing here prompts the wallet.
    $effect(() => {
        const publicKey = walletStore.publicKey;
        untrack(() => {
            if (organization && publicKey !== organizationWallet) resetForWalletChange();
        });
    });

    onMount(() => {
        return () => {
            kycPoller.stop();
            railPoller.stop();
            orderPoller.stop();
        };
    });
</script>

<div class="mx-auto max-w-2xl px-4 py-8">
    <header class="mb-6 flex items-center justify-between">
        <div>
            <a href={resolve('anchors/etherfuse')} class="text-sm text-indigo-600 hover:underline">
                ← Etherfuse
            </a>
            <h1 class="mt-1 text-2xl font-semibold text-gray-900">
                {isBrazil ? 'On-Ramp' : `On-Ramp (${fiatCurrency} → ${tokenSymbol})`}
            </h1>
            {#if !isBrazil}
                <p class="mt-1 text-sm text-gray-500">
                    Buy {tokenSymbol} on Stellar with {fiatCurrency} via {rail}.
                </p>
            {/if}
        </div>
        <WalletConnect />
    </header>

    {#if isBrazil}
        <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <p class="text-sm text-gray-700">Brazil (PIX) is coming soon on Etherfuse's v2 API.</p>
        </div>
    {:else}
        <!-- =================== ONBOARDING ============================ -->
        {#if step === 'onboarding'}
            <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                {#if !walletStore.isConnected}
                    <h2 class="text-lg font-semibold text-gray-900">Connect your wallet</h2>
                    <p class="mt-1 text-sm text-gray-500">
                        Etherfuse ties each organization to a Stellar public key. Connect your
                        wallet to continue.
                    </p>
                {:else if !organization}
                    <h2 class="text-lg font-semibold text-gray-900">Onboarding</h2>
                    <p class="mt-1 text-sm text-gray-500">
                        Enter your email to register with Etherfuse. Identity verification and bank
                        registration come next.
                    </p>
                    <label class="mt-4 block text-sm font-medium text-gray-700" for="email">
                        Email
                    </label>
                    <input
                        id="email"
                        type="email"
                        bind:value={email}
                        placeholder="you@example.com"
                        class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    />
                    <button
                        onclick={startOnboarding}
                        disabled={isWorking || !email}
                        class="mt-6 w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                        {isWorking ? 'Registering…' : 'Continue'}
                    </button>
                {:else if !kycApproved}
                    <h2 class="text-lg font-semibold text-gray-900">Identity verification</h2>
                    {#if kycPoller.running}
                        <p class="mt-1 text-sm text-gray-500">
                            Verification submitted. Waiting for Etherfuse to approve it (this can
                            take a minute).
                        </p>
                        <div class="mt-4 rounded-md bg-gray-50 p-3 text-xs text-gray-600">
                            Status: <span class="font-mono">{kycStatus}</span>
                        </div>
                    {:else if kycPending && !kycNeedsForm}
                        <p class="mt-1 text-sm text-gray-500">
                            Verification hasn't been approved yet. Retry to re-run the sandbox
                            approval and keep waiting.
                        </p>
                        <button
                            onclick={retryKyc}
                            disabled={isWorking}
                            class="mt-4 w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                            {isWorking ? 'Retrying…' : 'Retry approval'}
                        </button>
                    {:else}
                        <p class="mt-1 text-sm text-gray-500">
                            Sandbox identity data. Approval is simulated.
                        </p>
                        <form onsubmit={submitKyc} class="mt-4 space-y-3">
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-first"
                                >
                                    First name
                                </label>
                                <input
                                    id="kyc-first"
                                    type="text"
                                    bind:value={firstName}
                                    placeholder=""
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-last"
                                >
                                    Last name
                                </label>
                                <input
                                    id="kyc-last"
                                    type="text"
                                    bind:value={lastName}
                                    placeholder=""
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-dob"
                                >
                                    Date of birth
                                </label>
                                <input
                                    id="kyc-dob"
                                    type="text"
                                    bind:value={dateOfBirth}
                                    placeholder="YYYY-MM-DD"
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-rfc"
                                >
                                    RFC
                                </label>
                                <input
                                    id="kyc-rfc"
                                    type="text"
                                    bind:value={rfc}
                                    placeholder=""
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-curp"
                                >
                                    CURP
                                </label>
                                <input
                                    id="kyc-curp"
                                    type="text"
                                    bind:value={curp}
                                    placeholder=""
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-street"
                                >
                                    Street
                                </label>
                                <input
                                    id="kyc-street"
                                    type="text"
                                    bind:value={street}
                                    placeholder=""
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-city"
                                >
                                    City
                                </label>
                                <input
                                    id="kyc-city"
                                    type="text"
                                    bind:value={city}
                                    placeholder=""
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-region"
                                >
                                    State / region
                                </label>
                                <input
                                    id="kyc-region"
                                    type="text"
                                    bind:value={region}
                                    placeholder=""
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-sm font-medium text-gray-700"
                                    for="kyc-postal"
                                >
                                    Postal code
                                </label>
                                <input
                                    id="kyc-postal"
                                    type="text"
                                    bind:value={postalCode}
                                    placeholder=""
                                    required
                                    class="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div class="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onclick={fillTestData}
                                    class="flex-1 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                                >
                                    Fill test data
                                </button>
                                <button
                                    type="submit"
                                    disabled={isWorking}
                                    class="flex-1 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                                >
                                    {isWorking ? 'Submitting…' : 'Submit verification'}
                                </button>
                            </div>
                        </form>
                    {/if}
                {:else}
                    <h2 class="text-lg font-semibold text-gray-900">Bank account and wallet</h2>
                    <p class="mt-1 text-sm text-gray-500">
                        Register a {rail} bank account (CLABE) to pay from and your connected wallet to
                        receive {tokenSymbol}.
                    </p>
                    {#if bankAccount}
                        <p class="mt-4 rounded-md bg-gray-50 p-3 text-sm">
                            Bank account ending {bankAccount.details.kind === 'bank'
                                ? bankAccount.details.identifierLastFour
                                : ''}: {bankReady ? 'ready' : 'pending'}
                        </p>
                    {:else}
                        <label class="mt-4 block text-sm font-medium text-gray-700" for="clabe">
                            CLABE
                        </label>
                        <div class="mt-1 flex gap-2">
                            <input
                                id="clabe"
                                type="text"
                                inputmode="numeric"
                                maxlength="18"
                                bind:value={clabe}
                                placeholder="18 digits"
                                class="block w-full rounded-md border-gray-300 font-mono shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                            />
                            <button
                                type="button"
                                onclick={() => (clabe = generateTestClabe())}
                                class="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium whitespace-nowrap text-gray-700 hover:bg-gray-50"
                            >
                                Generate test CLABE
                            </button>
                        </div>
                    {/if}
                    {#if walletAccount}
                        <p class="mt-3 rounded-md bg-gray-50 p-3 text-sm">
                            Wallet: {walletReady ? 'ready' : 'pending'}
                        </p>
                    {/if}
                    {#if railPoller.running}
                        <p class="mt-4 text-center text-sm text-gray-500">
                            Waiting for Etherfuse to activate your accounts…
                        </p>
                    {:else if railPoller.timedOut && bankAccount && walletAccount}
                        <div class="mt-4 rounded-md bg-amber-50 p-4 text-sm text-amber-800">
                            <p>
                                Your accounts aren't ready yet. Etherfuse may still be activating
                                them.
                            </p>
                            <button
                                onclick={retryRails}
                                class="mt-2 text-indigo-600 hover:underline"
                            >
                                Check again
                            </button>
                        </div>
                    {:else if !bankAccount || !walletAccount}
                        <button
                            onclick={registerAccounts}
                            disabled={isWorking || (!bankAccount && !clabe)}
                            class="mt-6 w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                            {isWorking ? 'Registering…' : 'Register and continue'}
                        </button>
                    {/if}
                {/if}
            </div>
        {/if}

        <!-- =================== AMOUNT ================================ -->
        {#if step === 'amount'}
            <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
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
                    inputPrefix={currencySymbol}
                    isWalletConnected={walletStore.isConnected}
                    {hasTrustline}
                    isGettingQuote={isWorking}
                    additionalDisabled={exceedsCap}
                    onSubmit={getQuote}
                />
                <p class="mt-2 text-xs {exceedsCap ? 'text-red-600' : 'text-gray-500'}">
                    Sandbox cap: {SANDBOX_CAP_MXN} MXN per order
                </p>
            </div>
        {/if}

        <!-- =================== QUOTE ================================= -->
        {#if step === 'quote' && displayQuote}
            <div class="space-y-4">
                <QuoteDisplay
                    quote={displayQuote}
                    onRefresh={refreshQuote}
                    isRefreshing={isWorking}
                />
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
                        {isWorking ? 'Creating order…' : 'Confirm & get instructions'}
                    </button>
                </div>
            </div>
        {/if}

        <!-- =================== PAYMENT =============================== -->
        {#if step === 'payment' && order}
            <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                <div class="flex items-center justify-between">
                    <h2 class="text-lg font-semibold text-gray-900">
                        Send {fiatCurrency} via {rail}
                    </h2>
                    <span
                        class="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800"
                    >
                        {order.status}
                    </span>
                </div>

                <div class="mt-4 space-y-3 rounded-md bg-gray-50 p-4 text-sm">
                    {#if funding?.reference}
                        <div>
                            <span class="text-gray-500">Reference</span>
                            <p class="font-medium">
                                <CopyableField value={funding.reference} mono />
                            </p>
                        </div>
                    {/if}
                    {#if fundingDestination}
                        <div>
                            <span class="text-gray-500">CLABE</span>
                            <p class="font-medium">
                                <CopyableField value={fundingDestination.clabe} mono />
                            </p>
                        </div>
                        {#if fundingDestination.bankName}
                            <div>
                                <span class="text-gray-500">Bank</span>
                                <p class="font-medium">
                                    <CopyableField value={fundingDestination.bankName} />
                                </p>
                            </div>
                        {/if}
                        {#if fundingDestination.recipientName}
                            <div>
                                <span class="text-gray-500">Recipient</span>
                                <p class="font-medium">
                                    <CopyableField value={fundingDestination.recipientName} />
                                </p>
                            </div>
                        {/if}
                    {:else}
                        <p class="text-gray-500">Bank details pending from Etherfuse</p>
                    {/if}
                    <div class="border-t border-gray-200 pt-3">
                        <span class="text-gray-500">Amount</span>
                        <p class="text-xl font-bold text-indigo-600">
                            <CopyableField value="{amount} {fiatCurrency}" />
                        </p>
                    </div>
                </div>

                <div class="mt-6 rounded-md bg-blue-50 p-4 text-sm text-blue-700">
                    <strong>Important:</strong> Use the exact amount and reference. {tokenSymbol} will
                    be delivered to your wallet once Etherfuse confirms receipt.
                </div>

                {#if order.status === 'claimable'}
                    <div class="mt-6 rounded-md bg-amber-50 p-4 text-sm text-amber-800">
                        <p>
                            Your {tokenSymbol} is ready to claim. Add the {tokenSymbol} trustline to your
                            wallet to receive it.
                        </p>
                        <TrustlineStatus
                            {stellarAsset}
                            {network}
                            onStatusChange={(s) => (hasTrustline = s.hasTrustline)}
                        />
                    </div>
                {/if}

                <!-- Sandbox helper: Etherfuse is sandbox-only in this app. -->
                {#if !orderTerminal}
                    <div class="mt-6 rounded-lg border border-amber-300 bg-amber-100 p-4">
                        <p class="text-sm font-medium text-amber-800">Sandbox Mode</p>
                        <p class="mt-1 text-xs text-amber-700">
                            Simulate Etherfuse receiving your {rail} transfer.
                        </p>
                        {#if fiatSimulated}
                            <p class="mt-3 text-sm font-medium text-green-700">
                                Deposit simulated successfully.
                            </p>
                        {:else}
                            <button
                                onclick={simulateDeposit}
                                disabled={isSimulatingFiat}
                                class="mt-3 rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                            >
                                {isSimulatingFiat ? 'Simulating…' : 'Simulate deposit'}
                            </button>
                        {/if}
                    </div>
                {/if}

                <div class="mt-6">
                    {#if order.status === 'failed' || order.status === 'canceled' || order.status === 'refunded'}
                        <div class="rounded-md bg-red-50 p-4 text-sm text-red-800">
                            <p class="font-medium">Order {order.status}</p>
                            {#if order.failure?.message}
                                <p class="mt-1">{order.failure.message}</p>
                            {/if}
                            <button
                                onclick={reset}
                                class="mt-3 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                            >
                                Start over
                            </button>
                        </div>
                    {:else if orderPoller.timedOut}
                        <div class="rounded-md bg-amber-50 p-4 text-sm text-amber-800">
                            <p class="font-medium">Still processing</p>
                            <p class="mt-1">
                                We haven't received confirmation yet. Keep checking here, or close
                                this page and use the order ID below to look it up later.
                            </p>
                            <button
                                onclick={keepChecking}
                                class="mt-2 text-indigo-600 hover:underline"
                            >
                                Keep checking
                            </button>
                            <div class="mt-3">
                                <span class="text-xs text-amber-600">Order ID</span>
                                <p class="mt-0.5"><CopyableField value={order.id} mono /></p>
                            </div>
                        </div>
                    {:else}
                        <p class="text-center text-sm text-gray-500">
                            Waiting for {rail} confirmation… polling Etherfuse.
                        </p>
                    {/if}
                </div>
            </div>
        {/if}

        <!-- =================== COMPLETE ============================== -->
        {#if step === 'complete' && order}
            {@const completionDetails = quote
                ? [
                      {
                          label: 'Amount',
                          value: `${quote.destinationAmount} ${tokenSymbol}`,
                      },
                      { label: 'Fee', value: quote.feeAmount },
                  ]
                : []}
            {@const completionLinks = order.deliveryTransactionId
                ? [
                      {
                          label: 'View on Stellar Expert ↗',
                          href: `https://stellar.expert/explorer/${network}/tx/${order.deliveryTransactionId}`,
                      },
                  ]
                : []}
            <CompletionStep
                title="{tokenSymbol} delivered"
                message="Etherfuse sent {tokenSymbol} to your Stellar wallet."
                details={completionDetails}
                links={completionLinks}
                onReset={reset}
            />
        {/if}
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
                link: 'https://github.com/ElliotFriend/regional-starter-pack/blob/main/src/routes/anchors/etherfuse/onramp/+page.svelte',
            },
            {
                text: 'View EtherfuseClient',
                link: 'https://github.com/ElliotFriend/regional-starter-pack/blob/main/src/lib/anchors/etherfuse/client.ts',
            },
            {
                text: 'View Etherfuse API routes',
                link: 'https://github.com/ElliotFriend/regional-starter-pack/tree/main/src/routes/api/anchor/etherfuse',
            },
        ]}
    />
</section>
