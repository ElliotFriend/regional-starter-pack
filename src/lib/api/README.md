# API Client Functions

Per-provider browser wrappers around the SvelteKit proxy routes for **API-key anchors**. Svelte components call these functions to reach an anchor without importing server-side code or the API key.

```text
src/lib/api/
├── http.ts          <- shared fetch/JSON/error helpers (createApiRequester)
├── etherfuse.ts     <- wraps /api/anchor/etherfuse/*
├── koywe.ts         <- wraps /api/anchor/koywe/*
├── manteca.ts       <- wraps /api/anchor/manteca/*
└── chipper.ts       <- wraps /api/anchor/chipper/*
```

**SEP anchors don't have a wrapper here.** SeevCash, the test anchor, and the TR mock anchor hold no secrets, so their pages instantiate the anchor client (`SeevcashRampClient`, `TestAnchorRampClient`, `TrMockRampClient`) directly in the browser. See [`src/lib/anchors/README.md`](../anchors/README.md#where-clients-run).

## Why This Exists

API-key anchor clients (`#lib/anchors/<provider>/`) need a secret, so they run server-side only, behind route handlers at `/api/anchor/<provider>/`. The files in this directory provide typed functions that call those routes, so components don't need to hand-build `fetch` calls with the right URLs, methods, and error handling.

```text
Component (.svelte)
    │
    │  calls functions from #lib/api/<provider>.ts
    ▼
API wrapper (this directory)
    │
    │  fetch('/api/anchor/<provider>/...')
    ▼
Route handler (src/routes/api/anchor/<provider>/.../+server.ts)
    │
    │  calls get<Provider>() from #lib/server/<provider>Instance.ts
    ▼
Anchor client (#lib/anchors/<provider>/)
    │
    │  fetch to the external anchor API, with the key
    ▼
Anchor API (Etherfuse, Koywe, Manteca, Chipper)
```

Each provider gets its own wrapper module, mirroring the per-provider isolation in `#lib/anchors/`.

## Usage

Every function takes SvelteKit's `fetch` as its first argument, for proper cookie forwarding and SSR support.

### Etherfuse

```svelte
<script lang="ts">
    import * as ef from '#lib/api/etherfuse.ts';

    const org = await ef.ensureOrganization(fetch, { stellarPublicKey, email, displayName });
    const kyc = await ef.getKyc(fetch, org.id);

    await ef.submitSandboxKyc(fetch, org.id, verification);
    await ef.approveSandboxKyc(fetch, org.id);

    const bank = await ef.registerClabe(fetch, org.id, clabe);
    const wallet = await ef.registerStellarWallet(fetch, org.id, stellarPublicKey);

    const quote = await ef.createQuote(fetch, {
        organizationId: org.id,
        sourceAccountId: bank.id,
        destinationAccountId: wallet.id,
        direction: 'onramp',
        sourceAmount: '100',
    });
    const order = await ef.createOrder(fetch, org.id, quote.quoteId);

    // Poll
    const updated = await ef.getOrder(fetch, org.id, order.id);
</script>
```

| Function                     | Route                                   | Description                                      |
| ---------------------------- | --------------------------------------- | ------------------------------------------------ |
| `ensureOrganization`         | `POST /organizations`                   | Create or fetch the organization for a key       |
| `getKyc`                     | `GET /kyc?organizationId=`              | KYC status with per-step requirements            |
| `submitSandboxKyc`           | `POST /kyc`                             | Submit identity data and the occupation answer   |
| `approveSandboxKyc`          | `POST /sandbox` (`approve-kyc`)         | Approve KYC in the sandbox                       |
| `listPaymentAccounts`        | `GET /payment-accounts?organizationId=` | List payment accounts                            |
| `registerClabe`              | `POST /payment-accounts`                | Register a bank account by CLABE                 |
| `registerStellarWallet`      | `POST /payment-accounts`                | Register a Stellar wallet                        |
| `createQuote`                | `POST /quotes`                          | Quote between two stored accounts                |
| `createOrder`                | `POST /orders`                          | Create an order from a quote                     |
| `getOrder`                   | `GET /orders?organizationId=&orderId=`  | Poll an order                                    |
| `refreshFundingInstructions` | `POST /orders` (`refresh-funding`)      | Fresh prepared transaction for an off-ramp order |
| `simulateFiatReceived`       | `POST /sandbox` (`fiat-received`)       | Simulate the SPEI deposit (on-ramp, sandbox)     |

All routes are under `/api/anchor/etherfuse/`. Errors throw `EtherfuseApiError`, which carries the Etherfuse problem `code` (for example `quote-expired`). `getOrder` throws a 404 `EtherfuseApiError` for an unknown order; it does not return `null`.

### Koywe, Manteca, Chipper

These follow the same pattern; read each module for its functions. Some single-resource lookups here (for example Koywe `getOrder`, Manteca `getUser`, Chipper `getOrder`) return `null` on 404 instead of throwing:

- **`koywe.ts`** (`KoyweApiError`): payment providers and token currencies, quotes, on/off-ramp orders, `submitTxHash`, order polling (`getOrder`, `getOrderByExternalId`), delegated KYC accounts, and payout bank accounts.
- **`manteca.ts`** (`MantecaApiError`): user onboarding (`createUser`, `submitOnboarding`, `definePersonalData`, `uploadIdentityImage`), quotes, ramp-on/ramp-off synthetics, `getSynthetic` polling, withdraw-destination validation, and the sandbox deposit.
- **`chipper.ts`** (`ChipperApiError`): capabilities, rate, destination validation, on/off-ramp orders, `getOrder` polling, and the sandbox bank deposit.

## Error Handling

Each wrapper has its own error class (`EtherfuseApiError`, `KoyweApiError`, `MantecaApiError`, `ChipperApiError`) with a numeric `statusCode` and a string message. Catch the specific class per provider:

```typescript
import { EtherfuseApiError } from '#lib/api/etherfuse.ts';

try {
    await ef.createOnRampOrder(fetch, args);
} catch (err) {
    if (err instanceof EtherfuseApiError) {
        console.error(err.statusCode, err.message);
    }
    throw err;
}
```

## Adding a wrapper for a new anchor

Only API-key anchors need one. Add `src/lib/api/<name>.ts` with its own error class, build `apiRequest`/`postJson` from `createApiRequester` in `./http`, and write one function per route. Keep it to `fetch` + JSON marshaling; error mapping, validation, and business logic live server-side in the route handlers and the underlying client.
