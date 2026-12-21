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
            note: 'Mexico ramps settle on v2, tokens delivered on-chain (December 2026)',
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
            title: 'Brazil not wired to v2 yet',
            text: 'Brazil (BRL ↔ TESOURO over PIX) runs in sandbox on the v2 API but isn’t wired here yet; production isn’t open.',
        },
        {
            kind: 'note',
            title: 'Hosted KYC launch is a follow-up',
            text: 'Onboarding uses sandbox KYC over the API; the hosted /idv launch needs partner JWT setup and is a follow-up.',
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
            comingSoon: true,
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
                title: 'Create Organization',
                description: 'Create the customer organization via the v2 API.',
            },
            {
                title: 'Complete Sandbox KYC',
                description:
                    'Submit identity details and an occupation questionnaire over the API (sandbox KYC).',
            },
            {
                title: 'Register CLABE and Wallet',
                description:
                    'Register the bank account (CLABE) and Stellar wallet for the customer.',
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
                title: 'Fund Order',
                description:
                    'The user sends local currency via SPEI (simulated in sandbox) and the anchor delivers CETES to their Stellar wallet.',
            },
        ],
        offRamp: [
            {
                title: 'Create Organization + KYC',
                description: 'Create the organization and complete sandbox KYC over the API.',
            },
            {
                title: 'Register CLABE and Wallet',
                description: 'Register the payout bank account (CLABE) and Stellar wallet.',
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
                title: 'Fund Order',
                description:
                    'Sign and submit the prepared CETES payment to Etherfuse’s address from the user’s wallet.',
            },
            {
                title: 'Receive Fiat',
                description: 'The anchor sends local currency to the registered CLABE via SPEI.',
            },
        ],
    },
};
