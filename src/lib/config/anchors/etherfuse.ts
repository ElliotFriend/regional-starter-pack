import type { AnchorProfile } from '#lib/config/anchors/types.ts';
import { makeCriteria } from '#lib/config/anchors/criteria.ts';

export const etherfuse: AnchorProfile = {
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
};
