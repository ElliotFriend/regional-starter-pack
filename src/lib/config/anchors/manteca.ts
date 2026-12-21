import type { AnchorProfile } from '#lib/config/anchors/types.ts';
import { makeCriteria } from '#lib/config/anchors/criteria.ts';

export const manteca: AnchorProfile = {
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
            note: 'Production ~50-60 bps per survey, above the <25 bps target; sandbox prices embed the spread, so it is not separable',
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
            text: 'In the Argentina sandbox, some identity-document uploads (4 of 10 in December 2026) stay IN_PROGRESS indefinitely, with no rejection reason, so that user never becomes ACTIVE. Onboard a new user to retry.',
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
            text: 'Competitive rates are unverified. Sandbox prices already include Manteca’s spread (USDC/BRL buy and sell ~2.4% apart), so the production spread (~50-60 bps per survey) needs a live account.',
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
            title: 'Brazil off-ramp payout stalls',
            text: 'In sandbox, Brazil’s off-ramp PIX payout stalls at the withdraw stage (PENDING indefinitely) after the USDC is received and sold. Argentina’s payout completes.',
        },
        {
            kind: 'note',
            title: 'Deposit addresses are muxed',
            text: 'Each user gets a per-user muxed Stellar deposit address with no separate memo.',
        },
        {
            kind: 'note',
            title: 'Liquidity depth is unverified',
            text: 'Liquidity depth is unverified: no public volume figures, though the July 2025 Bybit partnership suggests meaningful scale.',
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
            text: 'Authenticate every request with the static `md-api-key` header; no OAuth, no token refresh.',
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
};
