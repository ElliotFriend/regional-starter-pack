# Etherfuse Client

Self-contained TypeScript client for the [Etherfuse](https://etherfuse.com) v2 ramp API. Copy `client.ts`, `types.ts`, `clabe.ts`, and `index.ts` into any TypeScript project (`etherfuse.openapi-v2.json` is the vendored API spec, for reference). The only runtime dependency outside this directory is `@stellar/stellar-sdk`.

Scope: **Mexico**, MXN ↔ CETES on Stellar via SPEI. Brazil (BRL, PIX, TESOURO) is a follow-up, see [Follow-ups](#follow-ups).

**Server-side only.** The API key goes in the `Authorization` header with no `Bearer` prefix.

| File        | Purpose                                                            |
| ----------- | ------------------------------------------------------------------ |
| `client.ts` | `EtherfuseClient` (organization-scoped v2 calls) and `isRailReady` |
| `types.ts`  | v2 request/response types, `EtherfuseProblem`, `EtherfuseError`    |
| `clabe.ts`  | `generateTestClabe()` for sandbox bank accounts                    |
| `index.ts`  | Re-exports                                                         |

## Setup

```typescript
import { EtherfuseClient } from 'path/to/anchors/etherfuse';

const etherfuse = new EtherfuseClient({
    apiKey: process.env.ETHERFUSE_API_KEY!,
    baseUrl: process.env.ETHERFUSE_BASE_URL!, // e.g. https://api.sand.etherfuse.com
});
```

Optional: `debug` (logs requests and responses; bodies carry PII, so keep it off outside local development) and `fetchFn`.

## Flow

Organization → sandbox KYC → payment accounts → rails `ready` → quote → order → fund.

```typescript
// 1. Organization (one per end user; id is a UUIDv5 of the Stellar public key; 409 is recovered)
const org = await etherfuse.ensureOrganization({ stellarPublicKey, email, displayName });

// 2. Sandbox KYC
await etherfuse.submitVerification(org.id, {/* personal data, curp */});
await etherfuse.submitOccupation(org.id);
await etherfuse.simulateKycApproval(org.id); // sandbox only; poll getKyc() until 'approved'

// 3. Payment accounts
const bank = await etherfuse.registerClabe(org.id, { clabe: generateTestClabe(), label: 'SPEI' });
const wallet = await etherfuse.registerStellarWallet(org.id, {
    address: stellarPublicKey,
    label: 'Stellar',
});

// 4. Wait for the rails: poll getPaymentAccount() until isRailReady(account, 'spei', 'source') etc.

// 5. Quote (stored account refs) and order
const cetes = await etherfuse.cetesAssetId();
const quote = await etherfuse.createQuote(org.id, {
    sourceAccountId: bank.id,
    destinationAccountId: wallet.id,
    sourceAsset: 'MXN',
    destinationAsset: cetes,
    sourceAmount: '100',
});
const order = await etherfuse.createOrder(org.id, quote.quoteId);
```

Quotes expire after 2 minutes; an expired quote fails order creation with `quote-expired`.

### Funding

- **On-ramp (MXN to CETES):** the SPEI details are in `order.fundingInstructions`. In the sandbox, call `simulateFiatReceived(org.id, order.id, amount)` instead of paying.
- **Off-ramp (CETES to MXN):** `fundingInstructions.destination` is absent on the create response and appears on a later `getOrder()`. Sign and submit `destination.preparedTransaction.transaction`; once `preparedTransaction.refreshAfter` has passed, call `refreshFundingInstructions()` to get a fresh one.

Order status: `created → funded → completed`, with `failed`, `canceled`, `refunded`, `claimable`, and `sourcingLiquidity` as other states. Sandbox delivery can stall in `funded` for a while, so poll patiently.

## Errors

Methods throw `EtherfuseError`. The API returns RFC 9457 problems; `code` is the last path segment of `type` (e.g. `quote-expired`), `statusCode` is the HTTP status. `getOrder()` returns `null` on 404.

## Wire quirks (verified 2026-12-21)

- Listing payment accounts uses the plural `/payment_accounts`; the singular path returns 405.
- Re-registering the same CLABE in the same organization returns 200 with the existing account, not 409. A CLABE registered in another organization is a 409.
- Quotes need no registered rail, only stored account refs; orders need the rails `ready`.
- Sandbox orders are capped at 500 MXN each.

Details and the raw probe: `docs/revet-2026-12/etherfuse.md`.

## Follow-ups

- **Brazil on v2:** BRL and PIX are not yet implemented in this client (`EtherfuseRail` still includes `'pix'`).
- **Hosted `/idv` launch:** selfie and document steps (`requiresLaunch`) need Etherfuse's hosted flow, which takes a partner JWT. Not wired up; the sandbox uses `kyc/simulate`.

## MCP Server

An Etherfuse docs MCP server is configured in the repository's `.mcp.json` (`https://docs.etherfuse.com/mcp`) and loads automatically in Claude Code.
