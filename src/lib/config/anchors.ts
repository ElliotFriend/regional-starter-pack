/**
 * Anchor Profile Configuration
 *
 * Defines anchor provider profiles and their regional capabilities.
 * The `AnchorProfile` type is the config-side representation — distinct from
 * the runtime `Anchor` interface in `#lib/anchors/types.ts`.
 *
 * Runtime capability flags (`AnchorCapabilities`) and provider-intrinsic metadata
 * (display name, supported tokens, currencies, rails) live on the `Anchor`
 * interface and client classes in `#lib/anchors/`.
 */

export interface AnchorCapability {
    onRamp: boolean;
    offRamp: boolean;
    paymentRails: string[]; // IDs of supported payment rails
    tokens: string[]; // Symbols of supported tokens
    kycRequired: boolean;
    minAmount?: string;
    maxAmount?: string;
    comingSoon?: boolean;
}

export interface DevOnboardingStep {
    text: string;
    link?: string;
}

export interface IntegrationStep {
    title: string;
    description: string;
}

export interface IntegrationFlow {
    onRamp: IntegrationStep[];
    offRamp: IntegrationStep[];
}

/**
 * How a known issue affects someone building against the anchor:
 *   blocker    — a flow or feature doesn't work and there's no way around it yet
 *   workaround — broken or surprising, but the app or a documented step routes around it
 *   note       — a caveat or limitation worth knowing; nothing is broken
 */
export type KnownIssueKind = 'blocker' | 'workaround' | 'note';

export interface KnownIssue {
    kind: KnownIssueKind;
    /** Short, scannable summary (a few words). */
    title: string;
    text: string;
    link?: string;
}

export interface AnchorProfile {
    id: string;
    name: string;
    description: string;
    links: Record<string, string>;
    logo?: string;
    knownIssues?: KnownIssue[];
    regions: Record<string, AnchorCapability>; // keyed by region ID
    devOnboarding?: DevOnboardingStep[];
    integrationFlow?: IntegrationFlow;
    /** Two-lens criteria scores. Omitted for anchors not yet scored. */
    scorecard?: ScoredCriterion[];
    /**
     * Reference/test anchor (no-value testnet) — exempt from the commercial
     * gate when computing {@link curationStatus}.
     */
    referenceAnchor?: boolean;
    /**
     * The integration behind this entry is a stand-in — a mock built by a third
     * party to model an anchor that has not shipped — rather than a real
     * provider. Renders a "Sandbox stand-in" badge. Distinct from
     * {@link referenceAnchor}, which only means "not a production provider".
     */
    mock?: boolean;
}

// =============================================================================
// Quality Criteria
// =============================================================================

/** Four-state score for a single criterion (✅ 🟡 ❌ ❔). */
export type CriterionStatus = 'met' | 'partial' | 'failed' | 'unverified';

/** Which lens a criterion belongs to. */
export type Lens = 'commercial' | 'developer';

/** A lens-tagged criterion definition. */
export interface CriterionDef {
    id: string;
    /** Full label — used in the detailed scorecard on an anchor's own page. */
    label: string;
    /** Brief label — used in the compact scorecard on listing / region pages. */
    shortLabel: string;
    lens: Lens;
}

/** A criterion scored for a specific anchor. */
export interface ScoredCriterion extends CriterionDef {
    status: CriterionStatus;
    note?: string;
}

/**
 * Commercial lens — the curation / end-user-value bar. Fee + liquidity are
 * vetted elsewhere and are typically `unverified` in our data.
 */
export const COMMERCIAL_CRITERIA: readonly CriterionDef[] = [
    {
        id: 'local-asset',
        label: 'Locally denominated asset (stablecoin or stablebond) on Stellar',
        shortLabel: 'Locally denominated asset',
        lens: 'commercial',
    },
    {
        id: 'local-rails',
        label: 'Support for local payment rails connected to Stellar',
        shortLabel: 'Local payment rails',
        lens: 'commercial',
    },
    {
        id: 'competitive-rates',
        label: 'Competitive rates (wholesale <25 bps conversion)',
        shortLabel: 'Competitive rates',
        lens: 'commercial',
    },
    {
        id: 'deep-liquidity',
        label: 'Deep liquidity for low slippage (local ↔ global assets)',
        shortLabel: 'Deep liquidity',
        lens: 'commercial',
    },
] as const;

/**
 * Developer lens — buildability. Distilled from the developer-friction rubric;
 * supplements (does not replace) the commercial bar.
 */
export const DEVELOPER_CRITERIA: readonly CriterionDef[] = [
    {
        id: 'open-access',
        label: 'Open self-service access (credentials + sandbox, no human in the loop)',
        shortLabel: 'Open self-service access',
        lens: 'developer',
    },
    {
        id: 'accurate-docs',
        label: 'Accurate, well-documented API (docs match the wire)',
        shortLabel: 'Accurate docs',
        lens: 'developer',
    },
    {
        id: 'high-fidelity-sandbox',
        label: 'High-fidelity sandbox (a completed test ramp lands real on-chain testnet tokens)',
        shortLabel: 'High-fidelity sandbox',
        lens: 'developer',
    },
    {
        id: 'agent-buildable',
        label: 'Agent-buildable (machine-readable docs/spec, diagnosable failures)',
        shortLabel: 'Agent-buildable',
        lens: 'developer',
    },
    {
        id: 'fee-discoverability',
        label: 'Fee/rate discoverability (costs findable via pricing docs or a quote/fee API)',
        shortLabel: 'Fee discoverability',
        lens: 'developer',
    },
] as const;

/** The full criteria set, commercial lens first. */
export const QUALITY_CRITERIA: readonly CriterionDef[] = [
    ...COMMERCIAL_CRITERIA,
    ...DEVELOPER_CRITERIA,
];

/**
 * Compute the advisory curation flag for a scorecard.
 *
 * - Commercial lens passes unless **two or more** criteria are `failed` (a
 *   single failure — typically the missing local asset — is tolerated).
 * - Developer lens passes unless **any** criterion is `failed`.
 * - `partial` / `unverified` never count against either lens.
 * - Reference anchors (`exempt`) are always curated.
 *
 * Advisory only — it does not move anchors between {@link ANCHORS} and
 * {@link HONORABLE_MENTIONS}; placement stays a manual editorial decision.
 */
export function curationStatus(
    scorecard: ScoredCriterion[],
    opts: { exempt?: boolean } = {},
): { status: 'curated' | 'flagged'; flags: ScoredCriterion[] } {
    if (opts.exempt) return { status: 'curated', flags: [] };
    const failed = scorecard.filter((c) => c.status === 'failed');
    const commercialFails = failed.filter((c) => c.lens === 'commercial').length;
    const developerFails = failed.filter((c) => c.lens === 'developer').length;
    const status = commercialFails >= 2 || developerFails >= 1 ? 'flagged' : 'curated';
    return { status, flags: failed };
}

// =============================================================================
// Curated Anchors
// =============================================================================

export const ANCHORS: Record<string, AnchorProfile> = {
    etherfuse: {
        id: 'etherfuse',
        name: 'Etherfuse',
        description:
            'Etherfuse bridges traditional finance and decentralized finance, making financial systems more inclusive, transparent, and efficient for everyone.',
        logo: '/anchor-logos/etherfuse.png',
        scorecard: makeCriteria({
            'local-asset': { status: 'met', note: 'CETES / TESOURO stablebonds on Stellar' },
            'local-rails': { status: 'met', note: 'SPEI (MX); PIX (BR)' },
            'competitive-rates': {
                status: 'met',
                note: 'Stablebond yield offsets conversion cost',
            },
            'deep-liquidity': { status: 'met' },
            'open-access': { status: 'met', note: 'Self-serve signup; sandbox live 24/7' },
            'accurate-docs': { status: 'met', note: 'Guides + reference match the wire (MX)' },
            'high-fidelity-sandbox': {
                status: 'met',
                note: 'Sandbox delivers on-chain tokens; off-ramp burns tokens',
            },
            'agent-buildable': { status: 'met', note: 'MCP docs server + OpenAPI spec' },
            'fee-discoverability': {
                status: 'met',
                note: 'Quote API returns fee + rate per transaction; public pricing docs',
            },
        }),
        links: {
            website: 'https://www.etherfuse.com',
            documentation: 'https://docs.etherfuse.com',
            'sandbox app': 'https://devnet.etherfuse.com',
        },
        knownIssues: [
            {
                kind: 'blocker',
                title: 'Brazil (PIX) support is unverified',
                text: "Brazil support (BRL ↔ TESOURO over PIX) is underway and undocumented: Etherfuse's published FX API and OpenAPI spec currently cover only Mexico (MXN ↔ CETES over SPEI) plus USD-denominated stablecoins (USDC, EURC). The Brazil/PIX request and response shapes in this client are speculative and unverified against a live environment.",
            },
            {
                kind: 'workaround',
                title: 'Agreements API returns 406',
                text: 'If you try to create your customers through API calls, submitting the various "agreements" via POST requests to Etherfuse currently fails with a 406 error. This blocks customer KYC via these API methods. The Onboarding URL approach still works.',
            },
        ],
        regions: {
            mexico: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['spei'],
                tokens: ['CETES'],
                kycRequired: true,
            },
            brazil: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['pix'],
                tokens: ['TESOURO'],
                kycRequired: true,
            },
        },
        devOnboarding: [
            {
                text: 'Developers must sign up and create an organization to get API Keys',
                link: 'https://devnet.etherfuse.com/ramp',
            },
            { text: 'KYB/KYC is required for developers prior to launching on Mainnet' },
        ],
        integrationFlow: {
            onRamp: [
                {
                    title: 'Create Customer',
                    description: 'Register the user and receive a KYC onboarding URL.',
                },
                {
                    title: 'Complete KYC via Iframe',
                    description: 'Embed the onboarding URL in an iframe for identity verification.',
                },
                {
                    title: 'Get Quote',
                    description: 'Request a quote for the local currency to token conversion.',
                },
                {
                    title: 'Create On-Ramp Order',
                    description: 'Submit the order and receive local payment instructions.',
                },
                {
                    title: 'Transfer Fiat via Bank',
                    description:
                        'The user sends local currency via their payment rail using the provided details.',
                },
                {
                    title: 'Receive Tokens',
                    description:
                        "The anchor delivers locally denominated tokens to the user's Stellar wallet.",
                },
            ],
            offRamp: [
                {
                    title: 'Create Customer + KYC',
                    description: 'Register and complete identity verification via iframe.',
                },
                {
                    title: 'Get Quote',
                    description: 'Request a quote for the token to local currency conversion.',
                },
                {
                    title: 'Create Off-Ramp Order',
                    description: 'Submit the off-ramp order to the anchor.',
                },
                {
                    title: 'Poll for Signable Transaction',
                    description: 'Wait for the burn transaction XDR to appear via polling.',
                },
                {
                    title: 'Sign with Varial',
                    description: 'Sign the burn transaction in Varial and submit to Stellar.',
                },
                {
                    title: 'Receive Fiat',
                    description:
                        "The anchor sends local currency to the user's bank via their payment rail.",
                },
            ],
        },
    },
    koywe: {
        id: 'koywe',
        name: 'Koywe',
        description:
            'Koywe is a Latin American crypto-finance infrastructure provider offering fiat on/off ramps between local currencies and stablecoins. It ramps Argentine pesos (ARS), Mexican pesos (MXN), and Colombian pesos (COP) to USDC on Stellar via local rails — CVU/QR in Argentina, SPEI in Mexico, and PSE in Colombia.',
        logo: '/anchor-logos/koywe.png',
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'USDC only',
            },
            'local-rails': { status: 'met', note: 'WIREAR/QRI (AR) + SPEI (MX) + PSE (CO)' },
            'competitive-rates': {
                status: 'partial',
            },
            'deep-liquidity': { status: 'unverified' },
            'open-access': {
                status: 'partial',
                note: 'Credentials by email request (lightweight human step)',
            },
            'accurate-docs': { status: 'met', note: 'Authoritative OpenAPI spec' },
            'high-fidelity-sandbox': {
                status: 'met',
                note: 'On-ramp settles canonical USDC on Stellar testnet, verified end-to-end',
            },
            'agent-buildable': {
                status: 'partial',
                note: 'OpenAPI good; opaque/silent sandbox failures',
            },
            'fee-discoverability': {
                status: 'met',
                note: 'Quote API returns fee per transaction',
            },
        }),
        links: {
            website: 'https://koywe.com',
            documentation: 'https://docs-crypto.koywe.com/en',
        },
        knownIssues: [
            {
                kind: 'note',
                title: 'Chile, Peru, and Brazil are not wired',
                text: "Regional coverage wired here: Argentina (CVU/QR), Mexico (SPEI), Colombia (PSE) — all to USDC on Stellar. Chile (CLP) and Peru (PEN) are also supported by Koywe but not yet wired into this app. Brazil (BRL) on-ramps via PIX, but its off-ramp is not in Koywe's bank-account currency enum, so Brazil is intentionally excluded for now.",
            },
            {
                kind: 'note',
                title: 'MX and CO off-ramps are unverified',
                text: 'Off-ramp payout-account registration is only sandbox-verifiable for Argentina (which has documented whitelisted test pairs, and is itself currently Koywe-side broken). Mexico and Colombia off-ramps are wired to spec but have no published sandbox test identities, so they cannot be verified end-to-end in the sandbox.',
            },
            {
                kind: 'workaround',
                title: 'No USDC issuer in responses',
                text: 'Koywe does not return a Stellar issuer for USDC (it is network-dependent), so the integration injects PUBLIC_USDC_ISSUER for the active network.',
            },
            {
                kind: 'workaround',
                title: 'Hosted KYC widget is unconfirmed',
                text: 'The hosted KYC widget URL endpoint is unconfirmed in the sandbox — the client surfaces a clear "not implemented" state until it is wired up. Complete KYC for the test user via the Koywe dashboard.',
            },
            {
                kind: 'workaround',
                title: 'Only Khipu on-ramps settle in sandbox',
                text: 'On-ramp is verified end-to-end in the sandbox: a Khipu order (pay 1234/123456 on the hosted test page) advances WAITING → EXECUTING → IN_PROGRESS → DELIVERED and lands canonical USDC on Stellar testnet at the destination address, matching the quoted amount. WIREAR and QRI orders stay in WAITING (only Khipu has a sandbox pay page).',
            },
            {
                kind: 'note',
                title: 'Off-ramp order fields are unverified',
                text: 'The off-ramp order field name and the submit-tx-hash REST path follow the documented OpenAPI spec but have not been verified end-to-end against the live sandbox.',
            },
            {
                kind: 'blocker',
                title: 'Bank-account registration fails',
                text: "Off-ramp is blocked at bank-account registration: POST /rest/bank-accounts returns a 400 ownership-validation error even for Koywe's own documented DNI↔CVU test pairs. Appears to be a non-functional sandbox validation backend on Koywe's side.",
            },
            {
                kind: 'note',
                title: 'Test identities are single-use',
                text: 'KYC document numbers are single-use: re-using a whitelisted test DNI on a new account returns "account already exists with that document number", so the small pool of sandbox test identities is quickly exhausted. Account verification status is read live via GET /rest/accounts/{email}/check.',
            },
        ],
        regions: {
            argentina: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['wirear', 'qri'],
                tokens: ['USDC'],
                kycRequired: true,
            },
            mexico: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['spei'],
                tokens: ['USDC'],
                kycRequired: true,
            },
            colombia: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['pse'],
                tokens: ['USDC'],
                kycRequired: true,
            },
        },
        devOnboarding: [
            {
                text: 'Request sandbox integration credentials (clientId + secret) from Koywe.',
                link: 'https://docs-crypto.koywe.com/en',
            },
            {
                text: 'Authenticate with POST /rest/auth to obtain a 24h JWT scoped to the end-user email.',
            },
        ],
        integrationFlow: {
            onRamp: [
                {
                    title: 'Authenticate',
                    description:
                        'Exchange the integration clientId/secret for a JWT scoped to the user email.',
                },
                {
                    title: 'Select Payment Method',
                    description:
                        'Fetch ARS payment providers (WIREAR / QRI / Khipu) and let the user pick a rail.',
                },
                {
                    title: 'Get Quote',
                    description:
                        'Request an executable ARS → USDC quote for the chosen payment method.',
                },
                {
                    title: 'Create On-Ramp Order',
                    description:
                        'Submit the order with the user’s Stellar address; receive CVU instructions or a hosted redirect.',
                },
                {
                    title: 'Pay via Local Rail',
                    description:
                        'The user transfers ARS via CVU, or completes the hosted QR/Khipu redirect.',
                },
                {
                    title: 'Receive USDC',
                    description:
                        'Koywe delivers USDC to the user’s Stellar wallet once funds settle.',
                },
            ],
            offRamp: [
                {
                    title: 'Authenticate',
                    description: 'Exchange the integration credentials for a user-scoped JWT.',
                },
                {
                    title: 'Get Quote',
                    description: 'Request an executable USDC → ARS quote.',
                },
                {
                    title: 'Create Off-Ramp Order',
                    description:
                        'Submit the order against a registered bank account; receive a Koywe deposit address.',
                },
                {
                    title: 'Send USDC',
                    description:
                        'Sign and submit the USDC payment to the Koywe deposit address with Varial.',
                },
                {
                    title: 'Submit Tx Hash',
                    description:
                        'Attach the Stellar transaction hash so Koywe can reconcile the transfer.',
                },
                {
                    title: 'Receive ARS',
                    description: 'Koywe pays out ARS to the user’s bank account.',
                },
            ],
        },
    },
    manteca: {
        id: 'manteca',
        name: 'Manteca',
        description:
            'Manteca is a Buenos Aires-based B2B financial-infrastructure provider whose crypto API lets fintechs embed on/off ramps across 12 LatAm markets. In Brazil it ramps Brazilian reais (BRL) to USDC on Stellar via PIX, orchestrating fiat deposit, conversion, and crypto settlement in a single "synthetic" operation.',
        logo: '/anchor-logos/manteca.svg',
        links: {
            website: 'https://manteca.dev',
            documentation: 'https://developers.manteca.dev',
            'api reference': 'https://developers.manteca.dev/llms.txt',
        },
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'USDC/XLM on Stellar; no locally denominated asset',
            },
            'local-rails': {
                status: 'met',
                note: 'PIX (BR) + CVU/CBU/alias (AR) + BRE-B (CO)',
            },
            'competitive-rates': {
                status: 'failed',
                note: 'Production ~50–60 bps per survey, above the <25 bps target; sandbox prices embed the spread, so it is not separable',
            },
            'deep-liquidity': { status: 'met', note: '~$10M/day per survey; Bybit partnership' },
            'open-access': {
                status: 'failed',
                note: 'Sandbox keys are sales-gated (not self-serve)',
            },
            'accurate-docs': {
                status: 'partial',
                note: 'Mostly match the wire; residual gaps in the ramp-off Stellar address shape, the Colombia bank list, and whether ramp-off destination.network is required',
            },
            'high-fidelity-sandbox': {
                status: 'met',
                note: 'Re-verified on testnet (September 2026): on-ramp settles USDC to the user’s Stellar address; off-ramp detects the on-chain payment and sells it. Fiat legs are mocked.',
            },
            'agent-buildable': {
                status: 'met',
                note: 'Markdown docs + llms.txt; built a full client from them and onboarded a sandbox user end-to-end',
            },
            'fee-discoverability': {
                status: 'met',
                note: 'Confirmed live: per-quote fee on the ramp synthetic (withdrawCostInAsset/withdrawCostInAgainst + effectivePrice)',
            },
        }),
        knownIssues: [
            {
                kind: 'workaround',
                title: 'Argentina ID uploads can stall',
                text: 'In the Argentina sandbox, about half of identity-document uploads stay IN_PROGRESS indefinitely, with no rejection reason, so that user never becomes ACTIVE (seen December 2026). Onboard a new user to retry.',
            },
            {
                kind: 'note',
                title: 'Argentina requires an ID upload',
                text: 'Argentina onboarding requires an identity-document upload (plus a selfie where requested) before the account can operate. Brazil and Colombia require one once cumulative amounts pass a threshold.',
            },
            {
                kind: 'workaround',
                title: 'Colombia bank codes differ from docs',
                text: 'Colombia off-ramp uses a structured bank destination (account number, bank, account type). Manteca’s docs list different bank codes than the live bank endpoint; the app follows the live list.',
            },
            {
                kind: 'note',
                title: 'Docs drift from the live API',
                text: 'Several request/response shapes were corrected against the live sandbox after building from the docs (pricing, onboarding, deposit instructions, and field enums).',
            },
            {
                kind: 'note',
                title: 'Production spread is unverified',
                text: 'Competitive rates are unverified. Sandbox prices already include Manteca’s spread (USDC/BRL buy and sell ~2.4% apart), so the production spread (~50–60 bps per survey) needs a live account.',
            },
            {
                kind: 'note',
                title: 'Argentina deposits are simulated',
                text: 'Sandbox Brazil PIX and Colombia BRE-B deposits settle automatically. Argentina’s CVU deposit is simulated with the sandbox create-deposit action (the Simulate deposit button).',
            },
            {
                kind: 'note',
                title: 'Ramps are idempotent on externalId',
                text: 'Ramp creation is idempotent on externalId, so the app reuses one per attempt and retries safely. A failed stage is retried by Manteca for several minutes before the ramp is cancelled.',
            },
            {
                kind: 'blocker',
                title: 'Brazil off-ramp payout can stall',
                text: 'In sandbox, Brazil’s off-ramp PIX payout can stall at the withdraw stage after the USDC is received and sold. Argentina’s payout completes.',
            },
            {
                kind: 'note',
                title: 'Deposit addresses are muxed',
                text: 'Each user gets a per-user muxed Stellar deposit address with no separate memo.',
            },
            {
                kind: 'note',
                title: 'Liquidity depth is unverified',
                text: 'Liquidity depth is unverified — no public volume figures, though the July 2025 Bybit partnership suggests meaningful scale.',
            },
        ],
        regions: {
            brazil: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['pix'],
                tokens: ['USDC'],
                kycRequired: true,
            },
            argentina: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['cvu'],
                tokens: ['USDC'],
                kycRequired: true,
            },
            colombia: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['breb'],
                tokens: ['USDC'],
                kycRequired: true,
            },
        },
        devOnboarding: [
            {
                text: 'Contact Manteca to obtain sandbox API keys (not self-serve) and an integration manager.',
                link: 'https://developers.manteca.dev/docs/authentication',
            },
            {
                text: 'Authenticate every request with the static `md-api-key` header — no OAuth, no token refresh.',
            },
            {
                text: 'Onboard end-users programmatically via POST /crypto/v2/onboarding-actions/initial with a nested personalData object. In Brazil, name, surname, phoneNumber, nationality, and address.street are enough; the CPF fills the rest. Use the missing-personal-data endpoint to check what is pending, then poll the user until ACTIVE.',
            },
            {
                text: 'Send an externalId on every ramp. A retried create returns 409 SYNTHETIC_EXISTS, and the original is fetchable by that externalId.',
            },
        ],
        integrationFlow: {
            onRamp: [
                {
                    title: 'Onboard User',
                    description:
                        'Create the end-user and submit their CPF; Manteca runs KYC and auto-populates personal data for Brazil.',
                },
                {
                    title: 'Get Quote',
                    description: 'Read the USDC_BRL price and fee to estimate the conversion.',
                },
                {
                    title: 'Create Ramp-On Synthetic',
                    description:
                        'Create a ramp-on synthetic with the Stellar destination; receive PIX deposit instructions.',
                },
                {
                    title: 'Pay via PIX',
                    description:
                        'The user pays the PIX deposit to trigger the synthetic; the sandbox detects it automatically.',
                },
                {
                    title: 'Receive USDC',
                    description:
                        'Manteca converts BRL to USDC and settles it to the user’s Stellar address; poll until COMPLETED.',
                },
            ],
            offRamp: [
                {
                    title: 'Onboard User',
                    description: 'Create and KYC the end-user (CPF) if not already active.',
                },
                {
                    title: 'Validate PIX Key',
                    description:
                        'Resolve the payout PIX key to confirm the recipient name and masked legal ID.',
                },
                {
                    title: 'Create Ramp-Off Synthetic',
                    description:
                        'Create a ramp-off synthetic with the PIX key as destination; receive the Stellar deposit address.',
                },
                {
                    title: 'Send USDC',
                    description:
                        'Sign and submit the USDC payment to the Manteca Stellar address with Varial.',
                },
                {
                    title: 'Receive BRL',
                    description:
                        'Manteca sells USDC and pays out BRL via PIX; poll the synthetic until COMPLETED.',
                },
            ],
        },
    },
    chipper: {
        id: 'chipper',
        name: 'Chipper',
        description:
            'Pan-African payments platform whose API collects and pays out over mobile money and bank transfer. An order ramps Ghanaian cedis or Kenyan shillings to USDC on Stellar, or back, in one call, and the sandbox settles on the real Stellar testnet.',
        logo: '/anchor-logos/chipper.svg',
        links: {
            website: 'https://chipper.ai',
            documentation: 'https://docs.platform.chipper.ai',
            'api reference': 'https://docs.platform.chipper.ai/llms.txt',
        },
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'USD stablecoins and XLM on Stellar; its UGX token is not on Stellar',
            },
            'local-rails': {
                status: 'met',
                note: 'Mobile money and bank payouts in Ghana and Kenya; bank pay-ins in Kenya',
            },
            'competitive-rates': {
                status: 'unverified',
                note: 'Sandbox orders charge a 0.5% fee (50 bps) at a zero-spread rate',
            },
            'deep-liquidity': { status: 'unverified' },
            'open-access': {
                status: 'met',
                note: 'Self-serve sandbox keys; production requires platform KYB',
            },
            'accurate-docs': {
                status: 'met',
                note: 'Every documented call matched the wire in a live probe',
            },
            'high-fidelity-sandbox': {
                status: 'met',
                note: 'Verified on testnet in Ghana and Kenya: mobile money → USDC lands in ~40s; USDC → mobile money completes ~20s after the memo’d payment',
            },
            'agent-buildable': {
                status: 'met',
                note: 'llms.txt, OpenAPI, an AI-agents guide, and machine-readable sandbox rules',
            },
            'fee-discoverability': {
                status: 'met',
                note: 'Rates endpoint plus per-order fee and rate',
            },
        }),
        knownIssues: [
            {
                kind: 'workaround',
                title: 'Sandbox cents choose the outcome',
                text: 'In sandbox, a mobile money collection’s cents choose its outcome, and orders collect amount + 0.5% fee. A total ending in .51 or .52 fails, and .50 or .99 completes after a delay (e.g. 100 GHS collects 100.50); the app warns before you confirm.',
            },
            {
                kind: 'note',
                title: 'Off-ramp payments need the memo ID',
                text: 'Off-ramp USDC must be sent with the order’s memo ID; a payment without it is held for manual review.',
            },
            {
                kind: 'note',
                title: 'No bank on-ramp in Ghana yet',
                text: 'Bank-transfer pay-ins (virtual accounts) are still rolling out and aren’t available in Ghana yet, so the app offers bank on-ramps in Kenya only. Bank payouts work in both.',
            },
            {
                kind: 'note',
                title: 'Bank deposits are simulated',
                text: 'A bank on-ramp pays into a per-order virtual account; in sandbox the transfer is simulated with the Simulate deposit button.',
            },
            {
                kind: 'note',
                title: 'PYUSD is not on testnet',
                text: 'PYUSD on Stellar is listed in capabilities but isn’t on testnet yet, so the app offers USDC only.',
            },
            {
                kind: 'note',
                title: 'Production requires KYB',
                text: 'Production requires the platform to complete KYB, and each order carries the end user’s details in from.kyc. The sandbox doesn’t require it, and the field list isn’t documented yet.',
            },
        ],
        regions: {
            ghana: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['mobile-money', 'bank'],
                tokens: ['USDC'],
                kycRequired: true,
            },
            kenya: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['mpesa', 'mobile-money', 'bank'],
                tokens: ['USDC'],
                kycRequired: true,
            },
        },
        devOnboarding: [
            {
                text: 'Sign up for the sandbox dashboard and create a secret key (sk_test_…) under Developers → API keys.',
                link: 'https://docs.platform.chipper.ai/authentication',
            },
            {
                text: 'Authenticate every request with Authorization: Bearer <key>; pin chipper-version: 2026-02-20.',
            },
            {
                text: 'Read GET /v1/capabilities/{country} at runtime for method codes and limits; they differ between sandbox and production.',
            },
            {
                text: 'Create one order per ramp with an externalReference you reuse on retry; a replay returns the original order.',
            },
        ],
        integrationFlow: {
            onRamp: [
                {
                    title: 'Pick a method',
                    description:
                        'Read mobile money collection methods for the country from capabilities, or pick the payer’s bank.',
                },
                {
                    title: 'Preview the rate',
                    description: 'Read the all-in GHS or KES → USDC rate.',
                },
                {
                    title: 'Create an order',
                    description:
                        'Collect from the payer’s phone or a per-order bank account and deliver usdc_stellar to their Stellar address.',
                },
                {
                    title: 'Approve the prompt',
                    description:
                        'The payer approves the mobile money prompt with their PIN, or transfers to the order’s virtual account (both simulated in sandbox).',
                },
                {
                    title: 'Receive USDC',
                    description:
                        'Chipper pays USDC to the Stellar address; poll the order until completed.',
                },
            ],
            offRamp: [
                {
                    title: 'Validate the recipient',
                    description:
                        'Resolve the holder name for the mobile money number or bank account.',
                },
                {
                    title: 'Create an order',
                    description:
                        'Collect usdc_stellar and pay out to the recipient’s phone or bank account; receive a Stellar address and memo ID.',
                },
                {
                    title: 'Send USDC',
                    description:
                        'Sign a USDC payment for the exact amount with the memo ID in Varial.',
                },
                {
                    title: 'Receive the payout',
                    description:
                        'Chipper detects the payment and pays out; poll the order until completed.',
                },
            ],
        },
    },
    seevcash: {
        id: 'seevcash',
        name: 'SeevCash',
        description:
            'Ghanaian anchor that bridges USDC on Stellar with Ghanaian cedis over MTN, Telecel, and AirtelTigo mobile money. It speaks the standard SEPs with no API key, so a wallet integrates straight from the browser, and the testnet anchor settles real testnet USDC.',
        logo: '/anchor-logos/seevcash.png',
        links: {
            website: 'https://seevcash.com',
            documentation: 'https://docs.seevcash.com/docs/anchor',
            'api reference': 'https://docs.seevcash.com/llms-full.txt',
            'stellar.toml': 'https://anchor.seevcash.com/.well-known/stellar.toml',
        },
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'USDC only; GHS is off-chain fiat',
            },
            'local-rails': {
                status: 'met',
                note: 'Ghana mobile money (MTN, Telecel, AirtelTigo) and bank',
            },
            'competitive-rates': {
                status: 'unverified',
                note: 'Testnet SEP-38 quotes ~3%; production pricing unconfirmed',
            },
            'deep-liquidity': { status: 'unverified' },
            'open-access': {
                status: 'met',
                note: 'Standard SEP-10 auth on testnet; no keys or signup',
            },
            'accurate-docs': {
                status: 'partial',
                note: 'SEP-standard, but docs drift: wrong SEP-24 paths, missing withdraw params, mainnet values on testnet pages',
            },
            'high-fidelity-sandbox': {
                status: 'met',
                note: 'SEP-6 deposit and withdraw settle real testnet USDC; mobile money leg simulated',
            },
            'agent-buildable': {
                status: 'partial',
                note: 'llms.txt + SEP contract; SEP-12 silently accepts unknown fields, SEP-24 page returns 500',
            },
            'fee-discoverability': {
                status: 'partial',
                note: 'SEP-38 quotes work; fees disagree across /info, SEP-6, and SEP-38',
            },
        }),
        knownIssues: [
            {
                kind: 'workaround',
                title: 'SEP-24 page returns a server error',
                text: 'SEP-24 (interactive) is advertised, but its hosted page returns a server error, so the app uses SEP-6 only.',
            },
            {
                kind: 'workaround',
                title: 'Withdrawals need funding_method=mobile',
                text: 'The SEP-6 withdrawal requires funding_method=mobile, which the docs omit. Mobile money payouts go to the number on the SEP-12 customer, not a per-request destination.',
            },
            {
                kind: 'workaround',
                title: 'SEP-12 accepts unrecognised fields',
                text: 'SEP-12 reports ACCEPTED for any field it is sent, recognised or not. Use SEP-9 names such as birth_date; the docs’ date_of_birth is not recognised.',
            },
            {
                kind: 'workaround',
                title: 'Deposits don’t create accounts',
                text: 'Deposits don’t create accounts despite account_creation in /info; the Stellar account must exist and trust USDC first.',
            },
            {
                kind: 'note',
                title: 'Fees disagree across endpoints',
                text: 'Fees disagree across /sep6/info, the SEP-24 /info, the SEP-6 responses, and SEP-38 quotes.',
            },
        ],
        regions: {
            ghana: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['mobile-money'],
                tokens: ['USDC'],
                kycRequired: true,
            },
        },
        devOnboarding: [
            {
                text: 'No signup or API key: read the anchor’s stellar.toml for its SEP endpoints and signing key.',
                link: 'https://anchor.seevcash.com/.well-known/stellar.toml',
            },
            {
                text: 'Authenticate the user’s wallet with SEP-10; the JWT lasts 15 minutes.',
                link: 'https://docs.seevcash.com/docs/anchor/authentication',
            },
            {
                text: 'Register the customer with SEP-12, including mobile_money_number and mobile_money_provider. Testnet approves immediately.',
                link: 'https://docs.seevcash.com/docs/anchor/kyc',
            },
        ],
        integrationFlow: {
            onRamp: [
                {
                    title: 'Authenticate',
                    description: 'Sign a SEP-10 challenge with the wallet for a JWT.',
                },
                {
                    title: 'Register the customer',
                    description:
                        'Submit SEP-12 KYC with the mobile money number and provider to collect from.',
                },
                {
                    title: 'Preview the rate',
                    description: 'Read a SEP-38 price for GHS → USDC over mobile money.',
                },
                {
                    title: 'Start the deposit',
                    description:
                        'Call SEP-6 deposit; the anchor sends a mobile money prompt for the GHS amount (simulated on testnet).',
                },
                {
                    title: 'Receive USDC',
                    description: 'The anchor pays USDC on Stellar; poll the SEP-6 transaction.',
                },
            ],
            offRamp: [
                {
                    title: 'Authenticate and register',
                    description:
                        'SEP-10 auth, then SEP-12 KYC with the mobile money number to pay out to.',
                },
                {
                    title: 'Start the withdrawal',
                    description:
                        'Call SEP-6 withdraw with funding_method=mobile; receive the anchor’s Stellar account and a memo.',
                },
                {
                    title: 'Send USDC',
                    description: 'Sign a USDC payment to that account with the memo in Varial.',
                },
                {
                    title: 'Receive the payout',
                    description:
                        'The anchor pays GHS to mobile money (simulated on testnet); poll the SEP-6 transaction.',
                },
            ],
        },
    },
    testanchor: {
        id: 'testanchor',
        name: 'Test Anchor',
        description:
            'The Stellar Development Foundation reference anchor (testanchor.stellar.org). It implements the full SEP stack on testnet and is wired here as a dual-facet anchor: SEP-24 interactive (the default flow) and SEP-6 programmatic, both authenticated with SEP-10 wallet signatures.',
        logo: '/anchor-logos/testanchor.png',
        referenceAnchor: true,
        scorecard: makeCriteria({
            // Reference SEP test anchor (no-value testnet) — exempt from the
            // commercial gate; the gold standard on the developer lens.
            'open-access': { status: 'met', note: 'No signup; open testnet' },
            'accurate-docs': { status: 'met', note: 'SEP standard + stellar.toml' },
            'high-fidelity-sandbox': {
                status: 'met',
                note: 'Issues real testnet SRT + USDC',
            },
            'agent-buildable': { status: 'met', note: 'Standard SEPs' },
            'fee-discoverability': {
                status: 'met',
                note: 'SEP-38 firm quotes + SEP-6 fee fields',
            },
        }),
        links: {
            website: 'https://testanchor.stellar.org',
            documentation:
                'https://developers.stellar.org/docs/learn/fundamentals/stellar-ecosystem-proposals',
            'stellar.toml': 'https://testanchor.stellar.org/.well-known/stellar.toml',
        },
        knownIssues: [
            {
                kind: 'note',
                title: 'Testnet-only reference anchor',
                text: 'The test anchor issues no-value testnet assets (SRT and testnet USDC) and exists only for integration testing — it is not a curated production provider and does not offer locally denominated assets.',
            },
            {
                kind: 'workaround',
                title: 'SEP-6 withdrawals never become payable',
                text: 'SEP-6 withdrawals stay incomplete and never reach pending_user_transfer_start, so the programmatic off-ramp can’t finish. The SEP-24 off-ramp works.',
            },
            {
                kind: 'note',
                title: 'Auth errors lack CORS headers',
                text: 'A 403 for a missing or invalid SEP-10 token has no CORS header, so a browser sees a network error instead of the 403.',
            },
        ],
        regions: {
            testnet: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['bank'],
                tokens: ['SRT', 'USDC'],
                kycRequired: true,
            },
        },
        devOnboarding: [
            {
                text: 'No signup required — the test anchor is open on Stellar testnet.',
                link: 'https://testanchor.stellar.org/.well-known/stellar.toml',
            },
            {
                text: 'Fund a testnet wallet and add a trustline to the asset you want to ramp.',
            },
        ],
        integrationFlow: {
            onRamp: [
                {
                    title: 'Authenticate (SEP-10)',
                    description:
                        'Sign a challenge transaction with the wallet to obtain a session token.',
                },
                {
                    title: 'Start Interactive Deposit (SEP-24)',
                    description: 'Request a hosted deposit session and receive an interactive URL.',
                },
                {
                    title: 'Complete in Hosted UI',
                    description:
                        'The user finishes KYC, amount entry, and payment in the anchor-hosted popup.',
                },
                {
                    title: 'Poll Until Complete',
                    description:
                        "Poll the transaction status until the anchor delivers the asset to the user's wallet.",
                },
            ],
            offRamp: [
                {
                    title: 'Authenticate (SEP-10)',
                    description:
                        'Sign a challenge transaction with the wallet to obtain a session token.',
                },
                {
                    title: 'Start Interactive Withdrawal (SEP-24)',
                    description:
                        'Request a hosted withdrawal session and receive an interactive URL.',
                },
                {
                    title: 'Complete in Hosted UI',
                    description:
                        'The user provides payout details and sends the asset from the hosted flow.',
                },
                {
                    title: 'Poll Until Complete',
                    description: 'Poll the transaction status until the payout is confirmed.',
                },
            ],
        },
    },
    trmock: {
        id: 'trmock',
        name: 'TR Mock Anchor',
        description:
            'A Turkish TRY↔USDC sandbox anchor on Stellar testnet, built by Kaan Kacar to model what a production Turkish ramp would look like. It implements SEP-1/10/6/12/38; the bank transfer and KYC are simulated, the Stellar leg is real testnet USDC. It is not operated by BiLira and no real money moves.',
        referenceAnchor: true,
        mock: true,
        scorecard: makeCriteria({
            // Developer lens only — exempt from the commercial gate via
            // `referenceAnchor`. Verified live 2026-09-15 (internal notes,
            // not in this repo).
            'open-access': { status: 'met', note: 'No signup; open testnet SEP door' },
            'high-fidelity-sandbox': {
                status: 'met',
                note: 'Pays real testnet USDC; SEP-38 quotes honoured exactly',
            },
            'agent-buildable': {
                status: 'partial',
                note: 'llms.txt + sitemap.md, but no OpenAPI and the exchange endpoints deviate from SEP-6',
            },
            'accurate-docs': {
                status: 'partial',
                note: 'The guide documents an exchange asset format the server rejects',
            },
            'fee-discoverability': {
                status: 'met',
                note: 'SEP-38 firm quotes; 50 bps spread documented',
            },
        }),
        links: {
            website: 'https://tr-mock-anchor.fly.dev',
            documentation: 'https://tr-mock-anchor.fly.dev/sep',
            guide: 'https://tr-mock-anchor.fly.dev/guide',
            mainnet: 'https://tr-mock-anchor.fly.dev/mainnet',
            repository: 'https://github.com/kaankacar/tr-mock-anchor',
            'stellar.toml': 'https://tr-mock-anchor.fly.dev/.well-known/stellar.toml',
        },
        knownIssues: [
            {
                kind: 'note',
                title: 'Mock anchor, not operated by BiLira',
                text: 'This is a mock, not a live anchor. It is built by an independent developer to model a Turkish ramp, is not operated by BiLira, and moves no real money. Treat it as a sandbox stand-in until a production Turkish anchor ships.',
                link: 'https://tr-mock-anchor.fly.dev/mainnet',
            },
            {
                kind: 'workaround',
                title: 'Exchange endpoints need bare asset codes',
                text: 'The SEP-6 exchange endpoints require a bare asset code in destination_asset / source_asset rather than the SEP-38 identifier the spec calls for. The client sends the form the anchor accepts.',
            },
            {
                kind: 'note',
                title: 'KYC always approves',
                text: 'SEP-12 auto-approves every customer, so the KYC rejection and NEEDS_INFO paths cannot be exercised against this anchor.',
            },
        ],
        regions: {
            turkiye: {
                onRamp: true,
                offRamp: true,
                paymentRails: ['fast'],
                tokens: ['USDC'],
                kycRequired: true,
            },
        },
        devOnboarding: [
            {
                text: 'No signup required — the SEP door is open on Stellar testnet.',
                link: 'https://tr-mock-anchor.fly.dev/.well-known/stellar.toml',
            },
            {
                text: 'Fund a testnet wallet and add a USDC trustline so the deposit can be paid directly.',
            },
            {
                text: 'Read the SEP path guide — it is the authoritative integration reference.',
                link: 'https://tr-mock-anchor.fly.dev/sep',
            },
        ],
        integrationFlow: {
            onRamp: [
                {
                    title: 'Authenticate (SEP-10)',
                    description:
                        'Sign a challenge transaction with the wallet to obtain a session token.',
                },
                {
                    title: 'Verify Customer (SEP-12)',
                    description: 'Submit SEP-9 fields. The sandbox auto-approves every customer.',
                },
                {
                    title: 'Lock a Quote (SEP-38)',
                    description:
                        'Request a firm TRY→USDC quote at the mid rate plus a 50 bps spread.',
                },
                {
                    title: 'Start Deposit (SEP-6)',
                    description:
                        'Call deposit-exchange with the quote to receive an IBAN and a transfer reference.',
                },
                {
                    title: 'Simulate the Bank Transfer',
                    description:
                        'Trigger the sandbox bank leg; the anchor then pays real testnet USDC.',
                },
            ],
            offRamp: [
                {
                    title: 'Authenticate (SEP-10)',
                    description:
                        'Sign a challenge transaction with the wallet to obtain a session token.',
                },
                {
                    title: 'Lock a Quote (SEP-38)',
                    description: 'Request a firm USDC→TRY quote.',
                },
                {
                    title: 'Start Withdrawal (SEP-6)',
                    description:
                        'Call withdraw-exchange to receive the treasury address and a memo.',
                },
                {
                    title: 'Send USDC',
                    description:
                        'Sign and submit the payment with the memo attached; the anchor pays out simulated TRY.',
                },
            ],
        },
    },
};

export function getAnchor(id: string): AnchorProfile | undefined {
    return ANCHORS[id];
}

export function getAllAnchors(): AnchorProfile[] {
    return Object.values(ANCHORS);
}

// =============================================================================
// Honorable Mentions
// =============================================================================

export interface HonorableMention {
    id: string;
    name: string;
    description: string;
    website: string;
    tokens: string[];
    rails: string[];
    regions: string[];
    scorecard: ScoredCriterion[];
    /**
     * `true` for a branch/candidate anchor we are still actively evaluating —
     * its scorecard is hand-authored from preliminary investigation notes, not
     * a verified live integration. Consumers should label these "under
     * evaluation".
     */
    vetting?: boolean;
}

/**
 * Build a full two-lens scorecard. Unspecified criteria default to
 * `unverified` (honest absence of data, rather than an implied failure).
 */
function makeCriteria(
    overrides: Partial<Record<string, { status: CriterionStatus; note?: string }>> = {},
): ScoredCriterion[] {
    return QUALITY_CRITERIA.map((c) => ({
        ...c,
        status: overrides[c.id]?.status ?? 'unverified',
        note: overrides[c.id]?.note,
    }));
}

export const HONORABLE_MENTIONS: Record<string, HonorableMention> = {
    alfredpay: {
        id: 'alfredpay',
        name: 'Alfred Pay',
        description:
            'Latin American collections and payouts API (rebuilt as a /v1 API in September 2026) converting local currencies to USDC, with Stellar among its payout chains. Its sandbox simulates the Stellar leg rather than settling on testnet.',
        website: 'https://alfredpay.io',
        tokens: ['USDC'],
        rails: ['spei', 'pix', 'cvu', 'bank'],
        regions: ['mexico', 'brazil', 'argentina', 'colombia'],
        scorecard: makeCriteria({
            'local-asset': {
                status: 'unverified',
                note: 'Docs list MXNa/ARSa/COPa/BRZ balances; sandbox exposes none, chain unstated',
            },
            'local-rails': {
                status: 'met',
                note: 'SPEI, PIX, COELSA, and ACH (CO) routes; sandbox-status only',
            },
            'competitive-rates': {
                status: 'unverified',
                note: 'Sandbox BRL→USDC quote itemizes a 50 bps conversion fee',
            },
            'deep-liquidity': { status: 'unverified' },
            'open-access': {
                status: 'met',
                note: 'Self-serve API keys from the dashboard; Bearer auth',
            },
            'accurate-docs': {
                status: 'failed',
                note: 'Webhook, virtual account, and settlement fields differ from the wire; many 422s are bare',
            },
            'high-fidelity-sandbox': {
                status: 'failed',
                note: 'Stellar payout leg is simulated (confirmed by Alfred): "COMPLETE" with no tx hash; XLM deposit address invalid',
            },
            'agent-buildable': {
                status: 'partial',
                note: 'llms.txt + per-endpoint OpenAPI, but many 422s carry no detail',
            },
            'fee-discoverability': { status: 'met', note: 'Quotes itemize fees' },
        }),
    },
    blindpay: {
        id: 'blindpay',
        name: 'BlindPay',
        description:
            'Global payment infrastructure enabling worldwide money transfers using traditional fiat currencies and stablecoins.',
        website: 'https://blindpay.com',
        tokens: ['USDB'],
        rails: ['spei'],
        regions: ['mexico'],
        scorecard: makeCriteria({
            'local-asset': { status: 'failed', note: 'USDC only' },
            'local-rails': { status: 'met' },
            'competitive-rates': { status: 'unverified' },
            'deep-liquidity': { status: 'unverified' },
            'open-access': { status: 'met', note: 'Self-serve signup + rich sandbox' },
            'high-fidelity-sandbox': {
                status: 'partial',
                note: 'Off-ramp sends tokens; on-ramp blocked by a wrong USDB issuer',
            },
        }),
    },
    abroad: {
        id: 'abroad',
        name: 'Abroad Finance',
        description:
            'Cross-border off-ramp infrastructure enabling conversion from digital assets to BRL via PIX.',
        website: 'https://abroad.finance',
        tokens: ['USDC'],
        rails: ['pix'],
        regions: ['brazil'],
        scorecard: makeCriteria({
            'local-asset': { status: 'failed', note: 'USDC only' },
            'local-rails': { status: 'partial', note: 'Off-ramp only' },
            'competitive-rates': {
                status: 'failed',
            },
            'deep-liquidity': {
                status: 'failed',
            },
            'open-access': {
                status: 'failed',
                note: 'No sandbox at all — test with small live amounts',
            },
            'high-fidelity-sandbox': { status: 'failed', note: 'No testnet environment' },
        }),
    },
    transfero: {
        id: 'transfero',
        name: 'Transfero',
        description:
            'Banking-as-a-Service infrastructure for fiat on/off ramps in Brazil. Issuer of the BRZ stablecoin on Stellar.',
        website: 'https://transfero.com',
        tokens: ['USDC', 'BRZ'],
        rails: ['pix'],
        regions: ['brazil'],
        scorecard: makeCriteria({
            // BRZ is a genuine BRL-pegged Stellar asset (Transfero is the issuer);
            'local-asset': {
                status: 'partial',
                note: 'BRZ is Transfero-issued, but availability/activity is unclear',
            },
            'local-rails': { status: 'met' },
            'competitive-rates': { status: 'unverified' },
            'deep-liquidity': { status: 'unverified' },
            'open-access': {
                status: 'failed',
                note: 'Sandbox requires contacting support for credentials',
            },
            'high-fidelity-sandbox': { status: 'unverified' },
        }),
    },
    // --- In-vetting branch candidates (assessments are preliminary,
    // hand-authored from investigation notes, not verified live integrations). ---
    pdax: {
        id: 'pdax',
        name: 'PDAX',
        description:
            'Philippine licensed exchange evaluated as a PHP ramp. Integration access is heavily gated (password-gated docs, credentials by request) and no crypto transaction has completed end-to-end.',
        website: 'https://pdax.ph',
        tokens: ['USDC'],
        rails: ['instapay', 'pesonet'],
        regions: ['philippines'],
        vetting: true,
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'USDCXLM (= USDC) — no locally denominated asset',
            },
            'local-rails': {
                status: 'unverified',
                note: 'PHP bank rails; never confirmed end-to-end',
            },
            'competitive-rates': { status: 'unverified' },
            'deep-liquidity': { status: 'unverified' },
            'open-access': {
                status: 'failed',
                note: 'Password-gated docs + Telegram-gated credentials — no self-serve',
            },
            'accurate-docs': {
                status: 'failed',
                note: 'No first-party spec; reverse-engineered and drifts from the wire',
            },
            'high-fidelity-sandbox': {
                status: 'failed',
                note: 'No crypto tx ever completed; sandbox appears to use an internal ledger, not real testnet',
            },
            'agent-buildable': {
                status: 'failed',
                note: 'Gated, no machine-readable spec, opaque NOT_FOUND errors',
            },
        }),
    },
    coinsph: {
        id: 'coinsph',
        name: 'Coins.ph',
        description:
            'Philippine wallet/exchange evaluated as a launch-only on-ramp. Stellar + USDC support itself is unconfirmed.',
        website: 'https://coins.ph',
        tokens: ['USDC'],
        rails: ['instapay', 'pesonet'],
        regions: ['philippines'],
        vetting: true,
        scorecard: makeCriteria({
            'local-asset': { status: 'failed', note: 'USDC — no locally denominated asset' },
            'local-rails': { status: 'unverified', note: 'PHP rails; unconfirmed' },
            'competitive-rates': { status: 'unverified' },
            'deep-liquidity': { status: 'unverified' },
            'open-access': { status: 'failed', note: 'Blocked on credentials — not self-serve' },
            'accurate-docs': {
                status: 'failed',
                note: 'Docs list only EVM/Solana; do not reflect any Stellar capability',
            },
            'high-fidelity-sandbox': {
                status: 'unverified',
                note: 'Blocked; Stellar support unconfirmed',
            },
            'agent-buildable': {
                status: 'partial',
                note: 'Docs + HMAC signing exist, but core capability is unconfirmable',
            },
        }),
    },
    // --- Additional vetting candidates (assessments are preliminary,
    // hand-authored from research, not verified live integrations). ---
    bitso: {
        id: 'bitso',
        name: 'Bitso',
        description:
            'Major LATAM exchange. Bitso Business supports USDC on Stellar (production) with SPEI/PIX/PSE rails; local stablecoins (MXNB, BRL1) are on EVM chains, not Stellar. A treasury/exchange API, the fund-holder (B2B2C) carrying money-transmission and KYC obligations.',
        website: 'https://bitso.com/business',
        tokens: ['USDC'],
        rails: ['spei', 'pix', 'pse'],
        regions: ['mexico', 'brazil', 'argentina', 'colombia'],
        vetting: true,
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'USDC on Stellar; MXNB/BRL1 local tokens are on Arbitrum/Polygon, not Stellar',
            },
            'local-rails': { status: 'met', note: 'SPEI/PIX/PSE; ARS rails partial' },
            'competitive-rates': { status: 'unverified', note: 'Spreads not published' },
            'deep-liquidity': { status: 'met', note: 'One of LATAM’s largest exchanges' },
            'open-access': {
                status: 'partial',
                note: 'Self-serve API keys + staging confirmed live (conversions + USDC-on-Stellar withdrawal work); fiat pay-in (CLABE/SPEI/PIX) is permission-gated per market (403 until activated)',
            },
            'accurate-docs': { status: 'met', note: 'Comprehensive public docs portal' },
            'high-fidelity-sandbox': {
                status: 'met',
                note: 'Confirmed live: a staging USDC withdrawal (xlm_sac) delivers real Stellar testnet USDC on-chain',
            },
            'agent-buildable': {
                status: 'met',
                note: 'OpenAPI + llms.txt (explicit AI-agent index)',
            },
            'fee-discoverability': {
                status: 'met',
                note: 'Conversion quote returns fee_amount/fee_percentage; withdrawal_methods lists per-method fees (confirmed live)',
            },
        }),
    },
    yellowcard: {
        id: 'yellowcard',
        name: 'Yellow Card',
        description:
            'Pan-African ramp. USDC on Stellar is live in its B2B API (custodial REST + hosted MCP, not a SEP anchor). Kenya served via M-Pesa; Ghana not yet served.',
        website: 'https://yellowcard.io',
        tokens: ['USDC', 'USDT'],
        rails: ['mpesa', 'mobile-money'],
        regions: ['kenya', 'ghana'],
        vetting: true,
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'USD stablecoins only; no KES/GHS token on Stellar',
            },
            'local-rails': {
                status: 'partial',
                note: 'Kenya (M-Pesa) live; Ghana/GHS not yet served',
            },
            'competitive-rates': { status: 'unverified' },
            'deep-liquidity': {
                status: 'partial',
                note: 'Licensed pan-African ramp; depth not disclosed',
            },
            'open-access': {
                status: 'failed',
                note: 'Discovery call + KYB + signed legal agreement required before API keys',
            },
            'accurate-docs': { status: 'met', note: 'Public docs + OpenAPI + llms.txt' },
            'high-fidelity-sandbox': {
                status: 'failed',
                note: 'USDC-XLM partially wired to testnet but not reconciled: on-ramp payout fails → refund (no txHash); off-ramp gives a real testnet deposit address but ignores the on-chain credit (mock completes via sender name, totalCryptoReceived=0)',
            },
            'agent-buildable': {
                status: 'met',
                note: 'Hosted MCP server + llms.txt + OpenAPI + error codes',
            },
        }),
    },
    fonbnk: {
        id: 'fonbnk',
        name: 'Fonbnk',
        description:
            'African airtime/mobile-money ⇄ crypto ramp. USDC on Stellar is live (on/off-ramp) with self-serve API access and mobile-money rails in Kenya and Ghana. Proprietary REST/widget, not a SEP anchor.',
        website: 'https://fonbnk.com',
        tokens: ['USDC'],
        rails: ['mpesa', 'mobile-money', 'airtime'],
        regions: ['kenya', 'ghana'],
        vetting: true,
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'Stellar asset is USDC; cKES/cGHS local stablecoins are on Celo, not Stellar',
            },
            'local-rails': { status: 'met', note: 'Mobile money + airtime, Kenya and Ghana' },
            'competitive-rates': {
                status: 'unverified',
                note: 'Mobile-money ramps typically 1–4%; API rate unconfirmed',
            },
            'deep-liquidity': { status: 'unverified' },
            'open-access': {
                status: 'met',
                note: 'Self-serve sandbox registration; clientId/secret from dashboard',
            },
            'accurate-docs': {
                status: 'met',
                note: 'Public versioned GitBook docs + HMAC signing guide',
            },
            'high-fidelity-sandbox': {
                status: 'failed',
                note: 'Pay Widget sandbox rejects STELLAR/USDC ("blockchain asset not available"); USDC works on other chains (e.g. Ethereum), so no Stellar on-ramp today',
            },
            'agent-buildable': {
                status: 'partial',
                note: 'llms.txt + REST docs, but no OpenAPI/MCP and not SEP-standard',
            },
            'fee-discoverability': {
                status: 'met',
                note: 'v2 price/quote API returns fees',
            },
        }),
    },
    bilira: {
        id: 'bilira',
        name: 'BiLira',
        description:
            'Issuer of TRYB, a TRY-pegged stablecoin (the rare genuine local asset). TRYB is live on EVM/Solana but NOT on Stellar yet. BiLira has agreed to implement a SEP-6 anchor but has not scheduled it, and is moving to a business-and-enterprise-only model.',
        website: 'https://bilira.co',
        tokens: ['TRYB'],
        rails: ['fast'],
        regions: ['turkiye'],
        vetting: true,
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'TRYB is TRY-pegged but not issued on Stellar (EVM/Solana only)',
            },
            'local-rails': {
                status: 'met',
                note: 'TRY↔TRYB via Turkish bank accounts; BiLira Direct ramp',
            },
            'competitive-rates': { status: 'unverified' },
            'deep-liquidity': {
                status: 'partial',
                note: 'TRYB liquidity thin/fragmented; none on Stellar',
            },
            'open-access': {
                status: 'failed',
                note: 'Partner/contact-only; no public self-serve ramp API',
            },
            'accurate-docs': {
                status: 'unverified',
                note: 'API PDF received; never checked against the wire',
            },
            'high-fidelity-sandbox': { status: 'failed', note: 'No sandbox found' },
            'agent-buildable': { status: 'unverified', note: 'Not assessed' },
        }),
    },
    onafriq: {
        id: 'onafriq',
        name: 'Onafriq',
        description:
            'Pan-African mobile-money aggregator (ex-MFS Africa) with deep KES/GHS rails. No Stellar support today — USDC pilots (Circle/Conduit) are backend settlement on unnamed chains. Access is enterprise/contract-only.',
        website: 'https://onafriq.com',
        tokens: ['USDC'],
        rails: ['mpesa', 'mobile-money'],
        regions: ['kenya', 'ghana'],
        vetting: true,
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'No KES/GHS token on Stellar; USDC pilots not Stellar-confirmed',
            },
            'local-rails': {
                status: 'met',
                note: 'Mobile money + bank across KE/GH; very deep reach',
            },
            'competitive-rates': { status: 'unverified', note: 'Per-contract pricing' },
            'deep-liquidity': { status: 'met', note: 'Largest African payments network' },
            'open-access': {
                status: 'failed',
                note: 'Enterprise/contract-led onboarding; no self-serve',
            },
            'accurate-docs': {
                status: 'partial',
                note: 'Developer portal exists but credential-gated',
            },
            'high-fidelity-sandbox': {
                status: 'failed',
                note: 'No Stellar integration; no on-chain testnet path',
            },
            'agent-buildable': { status: 'unverified', note: 'No public OpenAPI/SEP found' },
        }),
    },
    flutterwave: {
        id: 'flutterwave',
        name: 'Flutterwave',
        description:
            'Major African PSP with excellent self-serve fiat developer DX and strong M-Pesa/Ghana MoMo rails — but no Stellar leg (used Stellar in 2021, pivoted to Polygon in 2025). A fiat-rail partner, not a Stellar ramp.',
        website: 'https://flutterwave.com',
        tokens: ['USDC'],
        rails: ['mpesa', 'mobile-money'],
        regions: ['kenya', 'ghana'],
        vetting: true,
        scorecard: makeCriteria({
            'local-asset': {
                status: 'failed',
                note: 'No KES/GHS token on Stellar; stablecoin roadmap is Polygon',
            },
            'local-rails': { status: 'met', note: 'M-Pesa (KE) + Ghana mobile money, first-class' },
            'competitive-rates': {
                status: 'failed',
                note: '%-level PSP fees (2–3%), far above the <25 bps bar',
            },
            'deep-liquidity': {
                status: 'partial',
                note: 'Large fiat float; not Stellar on-chain liquidity',
            },
            'open-access': {
                status: 'met',
                note: 'Self-serve signup + instant test/live API keys',
            },
            'accurate-docs': { status: 'met', note: 'Public, well-maintained docs (v3/v4)' },
            'high-fidelity-sandbox': {
                status: 'failed',
                note: 'Rich fiat sandbox but no Stellar leg — no on-chain testnet result possible',
            },
            'agent-buildable': { status: 'met', note: 'OpenAPI + llms.txt; diagnosable errors' },
        }),
    },
};

export function getHonorableMentionsForRegion(regionId: string): HonorableMention[] {
    return Object.values(HONORABLE_MENTIONS).filter((hm) => hm.regions.includes(regionId));
}

export function getAllHonorableMentions(): HonorableMention[] {
    return Object.values(HONORABLE_MENTIONS);
}
