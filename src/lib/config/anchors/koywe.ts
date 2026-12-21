import type { AnchorProfile } from '#lib/config/anchors/types.ts';
import { makeCriteria } from '#lib/config/anchors/criteria.ts';

export const koywe: AnchorProfile = {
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
                description: 'Koywe delivers USDC to the user’s Stellar wallet once funds settle.',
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
};
