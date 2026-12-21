/**
 * Client-side wrapper for the Etherfuse API routes at `/api/anchor/etherfuse/*`.
 *
 * Lets Svelte components call Etherfuse v2 operations without importing server
 * code. Pass `fetch` from SvelteKit's load/component context for SSR support.
 */

import type {
    EtherfuseOrganization,
    EtherfuseKyc,
    EtherfuseVerificationInput,
    EtherfusePaymentAccount,
    EtherfuseQuote,
    EtherfuseOrder,
} from '#lib/anchors/etherfuse/index.ts';
import { createApiRequester, type Fetch } from './http';

/** Error thrown by client-side Etherfuse API calls. */
export class EtherfuseApiError extends Error {
    constructor(
        public statusCode: number,
        message: string,
        /** Etherfuse problem code (e.g. `quote-expired`), when the proxy passes it through. */
        public code?: string,
    ) {
        super(message);
        this.name = 'EtherfuseApiError';
    }
}

const { apiRequest, postJson } = createApiRequester(
    (statusCode, message, code) => new EtherfuseApiError(statusCode, message, code),
);

const BASE = '/api/anchor/etherfuse';

// ---------------------------------------------------------------------------
// Organizations and KYC
// ---------------------------------------------------------------------------

/** Create the organization for a Stellar public key, or fetch it if it exists. */
export async function ensureOrganization(
    fetch: Fetch,
    args: { stellarPublicKey: string; email: string; displayName: string },
): Promise<EtherfuseOrganization> {
    return postJson<EtherfuseOrganization>(fetch, `${BASE}/organizations`, args);
}

/** KYC status with per-step requirements. */
export async function getKyc(fetch: Fetch, organizationId: string): Promise<EtherfuseKyc> {
    return apiRequest<EtherfuseKyc>(
        fetch,
        `${BASE}/kyc?organizationId=${encodeURIComponent(organizationId)}`,
    );
}

/** Submit identity data plus the occupation questionnaire. */
export async function submitSandboxKyc(
    fetch: Fetch,
    organizationId: string,
    verification: EtherfuseVerificationInput,
): Promise<void> {
    await postJson(fetch, `${BASE}/kyc`, { organizationId, verification });
}

/** Approve KYC in the sandbox. */
export async function approveSandboxKyc(fetch: Fetch, organizationId: string): Promise<void> {
    await postJson(fetch, `${BASE}/sandbox`, { action: 'approve-kyc', organizationId });
}

// ---------------------------------------------------------------------------
// Payment accounts
// ---------------------------------------------------------------------------

export async function listPaymentAccounts(
    fetch: Fetch,
    organizationId: string,
): Promise<EtherfusePaymentAccount[]> {
    return apiRequest<EtherfusePaymentAccount[]>(
        fetch,
        `${BASE}/payment-accounts?organizationId=${encodeURIComponent(organizationId)}`,
    );
}

export async function registerClabe(
    fetch: Fetch,
    organizationId: string,
    clabe: string,
): Promise<EtherfusePaymentAccount> {
    return postJson<EtherfusePaymentAccount>(fetch, `${BASE}/payment-accounts`, {
        organizationId,
        kind: 'clabe',
        clabe,
    });
}

export async function registerStellarWallet(
    fetch: Fetch,
    organizationId: string,
    address: string,
): Promise<EtherfusePaymentAccount> {
    return postJson<EtherfusePaymentAccount>(fetch, `${BASE}/payment-accounts`, {
        organizationId,
        kind: 'wallet',
        address,
    });
}

// ---------------------------------------------------------------------------
// Quotes and orders
// ---------------------------------------------------------------------------

export async function createQuote(
    fetch: Fetch,
    args: {
        organizationId: string;
        sourceAccountId: string;
        destinationAccountId: string;
        direction: 'onramp' | 'offramp';
        sourceAmount: string;
    },
): Promise<EtherfuseQuote> {
    return postJson<EtherfuseQuote>(fetch, `${BASE}/quotes`, args);
}

export async function createOrder(
    fetch: Fetch,
    organizationId: string,
    quoteId: string,
): Promise<EtherfuseOrder> {
    return postJson<EtherfuseOrder>(fetch, `${BASE}/orders`, { organizationId, quoteId });
}

export async function getOrder(
    fetch: Fetch,
    organizationId: string,
    orderId: string,
): Promise<EtherfuseOrder> {
    return apiRequest<EtherfuseOrder>(
        fetch,
        `${BASE}/orders?organizationId=${encodeURIComponent(organizationId)}&orderId=${encodeURIComponent(orderId)}`,
    );
}

/** Refresh funding instructions once `preparedTransaction.refreshAfter` has passed. */
export async function refreshFundingInstructions(
    fetch: Fetch,
    organizationId: string,
    orderId: string,
): Promise<EtherfuseOrder> {
    return postJson<EtherfuseOrder>(fetch, `${BASE}/orders`, {
        action: 'refresh-funding',
        organizationId,
        orderId,
    });
}

/** Simulate an incoming fiat deposit for an on-ramp order. Sandbox only. */
export async function simulateFiatReceived(
    fetch: Fetch,
    organizationId: string,
    orderId: string,
    amount: string,
): Promise<void> {
    await postJson(fetch, `${BASE}/sandbox`, {
        action: 'fiat-received',
        organizationId,
        orderId,
        amount,
    });
}
