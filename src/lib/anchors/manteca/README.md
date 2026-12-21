# Manteca anchor

Portable, framework-agnostic client for the [Manteca](https://manteca.dev) v2
crypto fiat on/off-ramp API. Copy `client.ts`, `types.ts`, and `index.ts`
together into any TypeScript project — the only external dependency is
`@stellar/stellar-sdk` (used to validate Stellar public keys).

> **Status: Brazil, Argentina, and Colombia sandbox-verified (re-verified for
> Brazil and Argentina in December 2026).** Built from Manteca's published API
> reference ([developers.manteca.dev](https://developers.manteca.dev), markdown
> mirror + `llms.txt` index), then checked against the live sandbox. Docs pages
> carry an `updatedAt` frontmatter date, which is the quickest way to spot
> changes (Manteca publishes no changelog).
>
> - **Both Stellar legs settle end to end.** The on-ramp delivers real testnet
>   USDC to the user's Stellar address, and the off-ramp detects the inbound
>   on-chain payment to the per-user muxed `M…` address and sells it. The pooled
>   sandbox accounts trustline the same Circle testnet USDC (`GBBD47IF…`).
> - **Fiat legs are mocked.** The sandbox auto-detects PIX (BR) and BRE-B (CO)
>   QR deposits. Argentina's static CVU deposit is credited with
>   `createSandboxDeposit` (`POST /crypto/v2/sandbox-actions/create-deposit`).
>   Argentina's payout completes; Brazil's PIX payout can stall at the withdraw
>   stage (still `PENDING` in December 2026).
> - **Test identities.** Argentina and Colombia accept any well-formed ID (a
>   checksum-valid CUIT, or an 8 to 10 digit cédula; verified December 2026),
>   as Brazil did for CPFs in September. Every random CUIT maps to the same
>   canned person. "Fill test data" generates a fresh ID for AR/CO and uses the
>   sandbox CPF `12345678909` for Brazil.
> - **Argentina identity validation is flaky.** After the FRONT/BACK document
>   upload, about half of new users stay at `IDENTITY_VALIDATION: IN_PROGRESS`
>   indefinitely, with no rejection reason; re-uploading doesn't help. Onboard
>   a new user instead.
> - **Wire shapes we corrected** against the sandbox: nested `effectivePrice`,
>   the `{user, person}` onboarding envelope, the PIX/BRE-B QR deposit object,
>   and `sex` F/M/X. For a ramp-off, pay the `details.depositAddresses.STELLAR`
>   entry (muxed `M…`), NOT the `depositAddress` scalar (Manteca fills it with
>   the EVM address). A sandbox CVU lookup returns the recipient name
>   `"undefined undefined"`, which the client drops (December 2026). See
>   `knownIssues` in `src/lib/config/anchors/manteca.ts`.

## What it does

Local fiat ⇆ USDC on Stellar across **three wired markets**, selected by the
`?region=` query param on the flow pages (default Brazil):

| Region       | `exchange`  | Fiat  | Rail          | Legal ID    |
| ------------ | ----------- | ----- | ------------- | ----------- |
| 🇧🇷 Brazil    | `BRAZIL`    | `BRL` | PIX           | CPF         |
| 🇦🇷 Argentina | `ARGENTINA` | `ARS` | CVU/CBU/alias | CUIT / DNI  |
| 🇨🇴 Colombia  | `COLOMBIA`  | `COP` | BRE-B         | Cédula (CC) |

- **On-ramp** (fiat → USDC): onboard user → create a ramp-on _synthetic_ →
  Manteca returns local deposit instructions (a PIX QR in Brazil; account/alias
  for AR/CO) → user pays → Manteca converts and settles USDC to the user's
  Stellar address.
- **Off-ramp** (USDC → fiat): onboard user → validate the payout destination
  (PIX key / CVU / Bre-B key) → create a ramp-off _synthetic_ → user sends USDC
  to Manteca's Stellar deposit address → Manteca sells and pays out fiat.

The per-region presentation + onboarding metadata lives in one table,
`src/lib/config/manteca-regions.ts` (consumed by both flow pages). Manteca also
serves ~9 other markets (Mexico SPEI, Chile, Peru, Philippines InstaPay, etc.)
that the client's `against`-currency + destination shape generalize to but the
demo app does not yet wire.

> **Verification status:** all three regions have run a sandbox ramp. Brazil
> and Argentina were re-run on both legs in December 2026; Colombia (BRE-B QR
> on-ramp, structured bank-account off-ramp) was not re-run then.

## Auth model

A single **static API key** sent in the `md-api-key` header on every request —
no OAuth, no token refresh. **Server-side only**: the key must never reach the
browser. In this repo the key comes from `$app/env/private` and is read by
`src/lib/server/mantecaInstance.ts`; the browser talks to
`/api/anchor/manteca/*` proxy routes.

```ts
import { MantecaClient } from '#lib/anchors/manteca/index.ts';

const manteca = new MantecaClient({
    apiKey: process.env.MANTECA_API_KEY!,
    baseUrl: process.env.MANTECA_BASE_URL!, // https://sandbox.manteca.dev
    usdcIssuer: process.env.PUBLIC_USDC_ISSUER!,
    defaultExchange: 'BRAZIL',
});
```

## Client surface

| Method                       | Endpoint                                                        | Purpose                                                       |
| ---------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------- |
| `createUser`                 | `POST /crypto/v2/users`                                         | Create an end-user (returns per-user Stellar deposit address) |
| `getUser`                    | `GET /crypto/v2/users/{anyId}`                                  | Read onboarding status / `canOperate`                         |
| `findUser`                   | `GET /crypto/v2/users?email=&legalId=`                          | Look up an existing user (null when none)                     |
| `submitOnboarding`           | `POST /crypto/v2/onboarding-actions/initial`                    | Create user + submit CPF and `personalData`                   |
| `definePersonalData`         | `POST /crypto/v2/onboarding-actions/define-personal-data`       | Fill pending `personalData` for an existing user              |
| `getMissingPersonalData`     | `GET /crypto/v2/stats/onboarding/missing-personal-data/{anyId}` | Which KYC fields are still pending                            |
| `getPrice`                   | `GET /crypto/v2/prices/direct/{ticker}`                         | Nominal + effective buy/sell for e.g. `USDC_BRL`              |
| `getQuote`                   | _(composed)_                                                    | Quote from the price's effective buy/sell + spread            |
| `createRampOn`               | `POST /crypto/v2/synthetics/ramp-on`                            | Fiat → USDC-on-Stellar synthetic                              |
| `createRampOff`              | `POST /crypto/v2/synthetics/ramp-off`                           | USDC-on-Stellar → fiat synthetic                              |
| `getSynthetic`               | `GET /crypto/v2/synthetics/{anyId}`                             | Poll ramp progress (`isTerminal`)                             |
| `getWithdrawDestinationInfo` | `GET /crypto/v2/info/withdraw-destination/{dest}`               | Validate a PIX key / CBU / CVU                                |
| `uploadIdentityImage`        | `POST /crypto/v2/onboarding-actions/upload-identity-image`      | Presigned ID document upload (`FRONT` / `BACK`)               |
| `uploadSelfieImage`          | `POST /crypto/v2/onboarding-actions/upload-selfie-image`        | Presigned selfie upload (`SELFIE_VALIDATION`)                 |
| `createSandboxDeposit`       | `POST /crypto/v2/sandbox-actions/create-deposit`                | Sandbox only: credit a static deposit address (AR CVU)        |

### Synthetics

A _synthetic_ is Manteca's orchestration entity: one API call chains
`DEPOSIT → ORDER → WITHDRAW` and reports overall progress via status
(`STARTING → WAITING → ACTIVE → COMPLETED`/`CANCELLED`). This client uses
**automatic mode** so the demo app can poll `getSynthetic` to completion rather
than running a webhook receiver. `MantecaSynthetic.isTerminal` is `true` once a
terminal status is reached — stop polling then.

A stage error does not end a synthetic: Manteca retries the stage for several
minutes while the status stays `ACTIVE` (`retrying: true`, error text in
`failureReason` as `"<code>: <label>"`). Only `CANCELLED` is a failure
(`failed: true`), after Manteca appends `REFUND` / `ORDER_REVERSAL` stages.

Creation is idempotent on `externalId`. Pass one per attempt: a retried create
returns `409 SYNTHETIC_EXISTS`, and the client fetches and returns the original
synthetic by that `externalId`.

### Onboarding (per the create-user recipe)

`submitOnboarding` calls `POST /crypto/v2/onboarding-actions/initial`, which is
the canonical create-user call (returns `id` + `numberId`; use `numberId` as
`userAnyId`). `personalData` is required. In Brazil the CPF fills most of it:
`name`, `surname`, `phoneNumber`, `nationality`, and `address.street` reach
`ACTIVE` without `sex`, `maritalStatus`, or `work` (verified September 2026).
Call `getMissingPersonalData` to see what's still pending, and poll `getUser`
until `status === 'ACTIVE'`. Onboarding task statuses are `PENDING`,
`IN_PROGRESS`, `COMPLETED`, `FAILED` (with `rejectionReason`), and `EXPIRED`.

### Pricing — no separate fee endpoint

Crypto ramp economics live in the price itself: `getPrice` returns nominal
`buy`/`sell` **and** `effectiveBuy`/`effectiveSell` (spread/fee-inclusive). The
`/broker/v1/.../fee/{ticker}` endpoint belongs to Manteca's separate
**Broker-as-a-Service** (Argentine securities: MEP dollar, CEDEARs, bonds) and
does **not** apply to crypto ramps — we do not call it. `getQuote` transacts at
the effective price (buy for on-ramp, sell for off-ramp) and reports the implied
`spreadFraction`. Note that `buy`/`sell` already include Manteca's spread, so
`spreadFraction` measures only the integrator's configured fee on top of it.

### Errors

API errors use Manteca's envelope `{ status, internalStatus, message, errors? }`.
The client maps these to `MantecaError` with `code` = `internalStatus`,
`statusCode` = HTTP status, and `requestId` = the `X-RequestId` header. Handle on
`code`, not `message`. A `429` is retried once after `Retry-After`.

## Quality-criteria assessment (curated bar)

| Criterion                            | Status                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Locally denominated asset on Stellar | **USDC on Stellar** (no BRL-denominated Stellar token)                                              |
| Local payment rails                  | **PIX** (BR), **CVU/CBU/alias** (AR), and **BRE-B** (CO) exercised in sandbox                       |
| Competitive rates (<25 bps)          | **Unverified** — sandbox prices embed Manteca's spread; production ~50–60 bps per survey            |
| Well-documented developer access     | **Strong** docs; sandbox keys sales-gated (not self-serve)                                          |
| High-fidelity sandbox                | **Met** — both Stellar legs settle end-to-end in sandbox (on-ramp lands USDC, off-ramp receives it) |
| Deep liquidity                       | **Unverified** — no public volume figures                                                           |

High-fidelity-sandbox is scored **met**: both Stellar legs now settle end-to-end
in Manteca's sandbox — the on-ramp lands real testnet USDC on-chain and the
off-ramp detects the inbound on-chain USDC payment and sells it (the mocked fiat
payout can stall afterwards). The earlier Stellar-settlement gap was fixed by Manteca (June 2026).
Manteca stays **curated**. (Note: the developer-readiness scorecard still computes
a `blocked` verdict, but on `open-access` — sandbox keys are sales-gated, not
self-serve — which is independent of the now-resolved Stellar issue.)

## Tests

`tests/anchors/manteca/client.test.ts` (Vitest + MSW) covers every client
method, the error-envelope mapping, Stellar-address validation, and the
debug-logging contract (silent by default, logs request/response when
`debug: true`, never logs the API key).

## Docs note

The legacy portal `docs.manteca.dev` bot-blocks scrapers (403/429). Use
`developers.manteca.dev` instead — every page is available as raw markdown
(append `.md`), and `developers.manteca.dev/llms.txt` indexes them all.
