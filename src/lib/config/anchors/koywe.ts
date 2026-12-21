import type { AnchorProfile } from '#lib/config/anchors/types.ts';
import { makeCriteria } from '#lib/config/anchors/criteria.ts';

export const koywe: AnchorProfile = {
    id: 'koywe',
    name: 'Koywe',
    description:
        'Koywe is a Latin American crypto-finance infrastructure provider offering fiat on/off ramps between local currencies and stablecoins. It ramps Argentine pesos (ARS), Mexican pesos (MXN), and Colombian pesos (COP) to USDC on Stellar via local rails: CVU/QR in Argentina, SPEI in Mexico, and PSE in Colombia.',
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
            note: 'On-ramp settled canonical USDC on Stellar testnet end to end (July 2026); failing with this client in December 2026, under investigation',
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
            kind: 'blocker',
            title: 'Stellar off-ramp orders fail',
            text: 'Fails with this client (December 2026), under investigation: USDC on Stellar off-ramp orders return 500 ("Technical issues with wallet service") for MXN and COP, while a Polygon order succeeds.',
        },
        {
            kind: 'blocker',
            title: 'No on-ramp settles in sandbox',
            text: 'Fails with this client (December 2026), under investigation: Khipu order creation returns 500 ("Error posting to Khipu API") and QRI returns 400; WIREAR orders stay WAITING without a support-simulated wire.',
        },
        {
            kind: 'blocker',
            title: 'Argentina bank-account registration fails',
            text: 'Argentina off-ramp is blocked at bank-account registration: POST /rest/bank-accounts returns a 400 ownership-validation error even for Koywe’s documented DNI↔CVU test pairs. Mexico and Colombia accounts register.',
        },
        {
            kind: 'note',
            title: 'Chile, Peru, and Brazil are not wired',
            text: 'This app wires Argentina (CVU/QR), Mexico (SPEI), and Colombia (PSE) to USDC on Stellar; Koywe also ramps CLP, PEN, and BRL (PIX), but those markets are not wired here yet.',
        },
        {
            kind: 'note',
            title: 'MX and CO off-ramps are unverified',
            text: 'Mexico and Colombia payout accounts register in the sandbox with generated IDs, but Stellar off-ramp orders fail at creation, so neither settles end to end.',
        },
        {
            kind: 'workaround',
            title: 'No USDC issuer in responses',
            text: 'Koywe does not return a Stellar issuer for USDC (it is network-dependent), so the integration injects PUBLIC_USDC_ISSUER for the active network.',
        },
        {
            kind: 'note',
            title: 'Hosted KYC URL is undocumented',
            text: 'POST /rest/kyc-url (email, countryOfOperation) returns a hosted sandbox KYC link but is missing from the OpenAPI spec; this app uses delegated KYC instead.',
        },
        {
            kind: 'note',
            title: 'Stellar tx-hash step is unverified',
            text: 'The destinationAddress order field and the POST /rest/orders/{id}/txHash route are confirmed live, but a Stellar deposit and hash submission has not run end to end.',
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
