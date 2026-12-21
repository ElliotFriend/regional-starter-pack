import type { HonorableMention } from '#lib/config/anchors/types.ts';
import { makeCriteria } from '#lib/config/anchors/criteria.ts';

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
                note: 'Mobile-money ramps typically 1-4%; API rate unconfirmed',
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
                note: '%-level PSP fees (2-3%), far above the <25 bps bar',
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
