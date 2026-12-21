/**
 * Etherfuse client types
 *
 * This module is self-contained: it defines the shapes of the Etherfuse v2
 * REST API that {@link EtherfuseClient} returns. Copy this file alongside `client.ts`
 * and `index.ts` into any
 * TypeScript project; there are no cross-anchor dependencies.
 */

// ---------------------------------------------------------------------------
// Client config
// ---------------------------------------------------------------------------

/** Configuration required to instantiate an {@link EtherfuseClient}. */
export interface EtherfuseConfig {
    /** API key provided by Etherfuse. */
    apiKey: string;
    /** Base URL of the Etherfuse API (e.g. `https://api.etherfuse.com` or `https://api.sand.etherfuse.com`). */
    baseUrl: string;
    /** Default blockchain for operations. Defaults to `"stellar"`. */
    defaultBlockchain?: string;
    /**
     * Log requests, responses, and recovery events to the console. Off by
     * default: request bodies include PII (email, KYC identity). The API key
     * is never logged either way.
     */
    debug?: boolean;
    /** Custom fetch implementation (tests, proxies). Defaults to global `fetch`. */
    fetchFn?: typeof fetch;
}

/**
 * Error thrown by {@link EtherfuseClient} operations.
 *
 * Wraps Etherfuse API errors with a machine-readable `code` and HTTP `statusCode`.
 */
export class EtherfuseError extends Error {
    code: string;
    statusCode: number;

    constructor(message: string, code: string, statusCode: number = 500) {
        super(message);
        this.name = 'EtherfuseError';
        this.code = code;
        this.statusCode = statusCode;
    }
}

// ---------------------------------------------------------------------------
// Token & rail metadata
// ---------------------------------------------------------------------------

/** A token issued by Etherfuse on Stellar. */
export interface EtherfuseTokenInfo {
    /** Token ticker symbol (e.g. `"CETES"`, `"TESOURO"`). */
    symbol: string;
    /** Human-readable token name. */
    name: string;
    /** Stellar asset issuer public key. */
    issuer: string;
    /** Short description of the token. */
    description: string;
    /** ISO 4217 fiat currency this token is denominated in. */
    fiatCurrency: 'MXN' | 'BRL';
    /** Payment rail used to fund/payout this token's fiat side. */
    rail: EtherfuseRail;
}

/** Payment rail identifiers supported by Etherfuse. */
export type EtherfuseRail = 'spei' | 'pix';

/** Webhook event types sent by Etherfuse. */
export type EtherfuseWebhookEventType =
    | 'bank_account_updated'
    | 'customer_updated'
    | 'order_updated'
    | 'quote_updated'
    | 'swap_updated'
    | 'kyc_updated';

/** Incoming webhook payload sent by Etherfuse. */
export interface EtherfuseWebhookPayload {
    event: EtherfuseWebhookEventType;
    data: {
        id: string;
        status: string;
        [key: string]: unknown;
    };
    timestamp: string;
}

// ---------------------------------------------------------------------------
// v2 API: organizations and KYC
// ---------------------------------------------------------------------------

/** KYC state of a v2 organization. */
export type EtherfuseKycStatus = 'notStarted' | 'inProgress' | 'submitted' | 'approved' | 'denied';

/** A v2 organization (one per end user). */
export interface EtherfuseOrganization {
    id: string;
    displayName: string;
    accountType: 'personal' | 'business';
    approvedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

/** One outstanding or satisfied KYC step. */
export interface EtherfuseKycRequirement {
    type: string;
    status: string;
    /** True when the step needs the hosted flow (e.g. selfie). */
    requiresLaunch: boolean;
}

/** v2 KYC state for an organization. */
export interface EtherfuseKyc {
    organizationId: string;
    status: EtherfuseKycStatus;
    approvedAt: string | null;
    needsWork: boolean;
    userMessage: string | null;
    /** Present when requested with `requirements: true`. */
    requirements?: EtherfuseKycRequirement[];
}

/** Mexican identity data for `POST /organization/{id}/verification`. */
export interface EtherfuseVerificationInput {
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    taxId: string;
    country: 'MEX';
    /** Sent on the wire as `additionalInfo.curp`. */
    curp: string;
    address: {
        street: string;
        city: string;
        region: string;
        postalCode: string;
        country: 'MEX';
    };
}

export type EtherfuseRailStatus = 'pending' | 'ready' | (string & {});

/** One direction (source or destination) of a payment account rail. */
export interface EtherfuseRailDirection {
    status: EtherfuseRailStatus;
    isUnderMaintenance: boolean;
    maxAmount?: string;
}

/** v2 payment account: a registered bank (CLABE) or Stellar wallet. */
export interface EtherfusePaymentAccount {
    id: string;
    kind: 'bank' | 'wallet';
    status: EtherfuseRailStatus;
    label: string;
    rails: Record<
        string,
        {
            currency?: string;
            source?: EtherfuseRailDirection;
            destination?: EtherfuseRailDirection;
        }
    >;
    details: { kind: 'bank'; identifierLastFour: string } | { kind: 'wallet'; address: string };
    createdAt: string;
}

/** RFC 9457 problem body returned by the v2 API on errors. */
export interface EtherfuseProblem {
    type?: string;
    title?: string;
    status?: number;
    detail?: string;
}

// =============================================================================
// v2 quotes and orders
// =============================================================================

export type EtherfuseOrderStatus =
    | 'created'
    | 'funded'
    | 'completed'
    | 'failed'
    | 'canceled'
    | 'refunded'
    | 'claimable'
    | 'sourcingLiquidity';

export interface EtherfuseFee {
    type: string;
    amount: string;
    asset: string;
    bps?: number;
}

export interface EtherfuseQuote {
    quoteId: string;
    sourceAsset: string;
    destinationAsset: string;
    sourceAmount: string;
    destinationAmount: string;
    sourceRail: string;
    destinationRail: string;
    rateAfterFees: string;
    feeAmount: string;
    feeBps: number;
    fees: EtherfuseFee[];
    createdAt: string;
    expiresAt: string;
}

export type EtherfuseFundingDestination =
    | { clabe: string; bankName?: string; recipientName?: string }
    | {
          address: string;
          expiresAt: string | null;
          preparedTransaction?: { transaction: string; refreshAfter: string };
      }
    | { brCode: string };

export interface EtherfuseOrder {
    id: string;
    organizationId: string;
    status: EtherfuseOrderStatus;
    fees: EtherfuseFee[];
    fundingInstructions: {
        rail: string;
        fundingDeadline: string;
        reference?: string;
        destination?: EtherfuseFundingDestination;
    } | null;
    fundingTransactionId?: string | null;
    deliveryTransactionId: string | null;
    failure?: { code: string; message?: string } | null;
    createdAt: string;
    updatedAt: string;
    completedAt: string | null;
}
