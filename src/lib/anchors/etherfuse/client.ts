/**
 * Etherfuse API Client (v2)
 *
 * A standalone, framework-agnostic client for the Etherfuse fiat on/off ramp API.
 * Depends only on `@stellar/stellar-sdk` for Stellar public-key validation; copy
 * `client.ts`, `types.ts`, `clabe.ts`, and `index.ts` together into any TypeScript project.
 *
 * **Server-side only**: authenticates with an API key that must never be
 * exposed to the browser.
 *
 * @example
 * ```ts
 * import { EtherfuseClient } from 'path/to/anchors/etherfuse';
 *
 * const etherfuse = new EtherfuseClient({
 *     apiKey: process.env.ETHERFUSE_API_KEY!,
 *     baseUrl: process.env.ETHERFUSE_BASE_URL!,
 * });
 *
 * const org = await etherfuse.ensureOrganization({
 *     stellarPublicKey: 'G...',
 *     email: 'user@example.com',
 *     displayName: 'Ada',
 * });
 * ```
 */

import {
    EtherfuseError,
    type EtherfuseConfig,
    type EtherfuseTokenInfo,
    type EtherfuseRail,
    type EtherfuseOrganization,
    type EtherfuseQuote,
    type EtherfuseOrder,
    type EtherfuseKyc,
    type EtherfuseVerificationInput,
    type EtherfuseProblem,
    type EtherfusePaymentAccount,
} from './types';

/** Fixed UUIDv5 namespace for deriving organization IDs from Stellar public keys. */
export const ETHERFUSE_ORG_NAMESPACE = '6f1c3b0e-6e0a-4b6e-9f2a-2f4c8d1e7a55';

/**
 * Client for the Etherfuse v2 fiat on/off ramp API.
 *
 * Organization-scoped: organizations, sandbox KYC, payment accounts, quotes,
 * and orders for MXN over SPEI against CETES on Stellar.
 */
export class EtherfuseClient {
    /** Machine-readable provider identifier. */
    readonly name = 'etherfuse';
    /** Human-readable provider name. */
    readonly displayName = 'Etherfuse';
    /** Tokens issued by Etherfuse on Stellar. */
    readonly supportedTokens: readonly EtherfuseTokenInfo[] = [
        {
            symbol: 'CETES',
            name: 'Etherfuse CETES',
            issuer: 'GC3CW7EDYRTWQ635VDIGY6S4ZUF5L6TQ7AA4MWS7LEQDBLUSZXV7UPS4',
            description:
                "Etherfuse CETES, officially known as Mexican Federal Treasury Certificates, are Mexico's oldest short-term debt securities issued by the Ministry of Finance.",
            fiatCurrency: 'MXN',
            rail: 'spei',
        },
    ];
    /** ISO 4217 fiat currency codes supported by Etherfuse. */
    readonly supportedCurrencies: readonly string[] = ['MXN'];
    /** Payment rails supported by Etherfuse. */
    readonly supportedRails: readonly EtherfuseRail[] = ['spei'];

    private readonly config: EtherfuseConfig;
    private readonly fetchFn: typeof fetch;
    private cetesAsset?: string;

    constructor(config: EtherfuseConfig) {
        this.config = config;
        this.fetchFn = config.fetchFn || ((input, init) => fetch(input, init));
    }

    /** Console-log when `config.debug` is set. Never passed the API key. */
    private debugLog(...args: unknown[]): void {
        if (this.config.debug) console.log(...args);
    }

    /** Console-error when `config.debug` is set. */
    private debugError(...args: unknown[]): void {
        if (this.config.debug) console.error(...args);
    }

    // =========================================================================
    // Organizations and sandbox KYC
    // =========================================================================

    /**
     * Deterministic organization ID for a Stellar public key: UUIDv5 under
     * {@link ETHERFUSE_ORG_NAMESPACE}, computed with browser-safe `crypto.subtle`.
     */
    async organizationIdFor(stellarPublicKey: string): Promise<string> {
        const ns = ETHERFUSE_ORG_NAMESPACE.replace(/-/g, '');
        const nsBytes = new Uint8Array(16);
        for (let i = 0; i < 16; i++) nsBytes[i] = parseInt(ns.slice(i * 2, i * 2 + 2), 16);
        const nameBytes = new TextEncoder().encode(stellarPublicKey);
        const data = new Uint8Array(16 + nameBytes.length);
        data.set(nsBytes);
        data.set(nameBytes, 16);
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', data)).slice(0, 16);
        hash[6] = (hash[6] & 0x0f) | 0x50;
        hash[8] = (hash[8] & 0x3f) | 0x80;
        const hex = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    /**
     * Create the organization for a Stellar public key, or fetch it if it
     * already exists (409).
     */
    async ensureOrganization(args: {
        stellarPublicKey: string;
        email: string;
        displayName: string;
    }): Promise<EtherfuseOrganization> {
        const id = await this.organizationIdFor(args.stellarPublicKey);
        try {
            return await this.request<EtherfuseOrganization>('POST', '/organization', {
                id,
                accountType: 'personal',
                displayName: args.displayName,
                userInfo: { displayName: args.displayName, email: args.email },
            });
        } catch (err) {
            if (err instanceof EtherfuseError && err.statusCode === 409) {
                this.debugLog(`[Etherfuse] Organization ${id} exists, fetching`);
                return this.request<EtherfuseOrganization>('GET', `/organization/${id}`);
            }
            throw err;
        }
    }

    /** Get KYC status, optionally with the per-step requirements. */
    async getKyc(organizationId: string, opts?: { requirements?: boolean }): Promise<EtherfuseKyc> {
        const query = opts?.requirements ? '?requirements=true' : '';
        return this.request<EtherfuseKyc>('GET', `/organization/${organizationId}/kyc${query}`);
    }

    /** Submit personal data for verification (`curp` is sent as `additionalInfo.curp`). */
    async submitVerification(
        organizationId: string,
        input: EtherfuseVerificationInput,
    ): Promise<void> {
        const { curp, ...rest } = input;
        await this.request('POST', `/organization/${organizationId}/verification`, {
            ...rest,
            additionalInfo: { curp },
        });
    }

    /** Answer the occupation questionnaire with the fixed sandbox values. */
    async submitOccupation(organizationId: string): Promise<void> {
        await this.request('POST', `/organization/${organizationId}/verification/questionnaire`, {
            type: 'occupation',
            jobTitle: 'Engineer',
            industry: '4430200',
        });
    }

    /** Approve KYC in the sandbox. Not available in production. */
    async simulateKycApproval(organizationId: string): Promise<void> {
        await this.request('POST', `/organization/${organizationId}/kyc/simulate`, {
            result: 'approved',
        });
    }

    /** Register a bank account by CLABE. Re-registering in the same org returns the existing account. */
    async registerClabe(
        organizationId: string,
        args: { clabe: string; label: string },
    ): Promise<EtherfusePaymentAccount> {
        return this.request<EtherfusePaymentAccount>(
            'POST',
            `/organization/${organizationId}/payment_account`,
            {
                kind: 'bank',
                country: 'MX',
                currency: 'MXN',
                label: args.label,
                accountDetails: { kind: 'clabe', clabe: args.clabe },
            },
        );
    }

    /** Register a Stellar wallet as a payment account. */
    async registerStellarWallet(
        organizationId: string,
        args: { address: string; label: string },
    ): Promise<EtherfusePaymentAccount> {
        return this.request<EtherfusePaymentAccount>(
            'POST',
            `/organization/${organizationId}/payment_account`,
            {
                kind: 'wallet',
                label: args.label,
                accountDetails: { kind: 'address', chain: 'stellar', address: args.address },
            },
        );
    }

    async getPaymentAccount(organizationId: string, id: string): Promise<EtherfusePaymentAccount> {
        return this.request<EtherfusePaymentAccount>(
            'GET',
            `/organization/${organizationId}/payment_account/${id}`,
        );
    }

    /** List payment accounts (plural path; the singular path returns 405). */
    async listPaymentAccounts(organizationId: string): Promise<EtherfusePaymentAccount[]> {
        const page = await this.request<{ items: EtherfusePaymentAccount[] }>(
            'GET',
            `/organization/${organizationId}/payment_accounts`,
        );
        return page.items;
    }

    /** Create a quote between two stored payment accounts. */
    async createQuote(
        organizationId: string,
        args: {
            sourceAccountId: string;
            destinationAccountId: string;
            sourceAsset: string;
            destinationAsset: string;
            sourceAmount: string;
        },
    ): Promise<EtherfuseQuote> {
        return this.request<EtherfuseQuote>('POST', `/organization/${organizationId}/quote`, {
            source: { type: 'stored', id: args.sourceAccountId },
            destination: { type: 'stored', id: args.destinationAccountId },
            sourceAsset: args.sourceAsset,
            destinationAsset: args.destinationAsset,
            sourceAmount: args.sourceAmount,
        });
    }

    /**
     * Create an order from a quote. An off-ramp order's
     * `fundingInstructions.destination` is absent here and appears on a later `getOrder`.
     */
    async createOrder(organizationId: string, quoteId: string): Promise<EtherfuseOrder> {
        return this.request<EtherfuseOrder>('POST', `/organization/${organizationId}/order`, {
            quoteId,
        });
    }

    /** Refresh funding instructions once `preparedTransaction.refreshAfter` has passed. */
    async refreshFundingInstructions(
        organizationId: string,
        orderId: string,
    ): Promise<EtherfuseOrder> {
        return this.request<EtherfuseOrder>(
            'POST',
            `/organization/${organizationId}/order/${orderId}/funding_instructions/refresh`,
        );
    }

    /** Fetch an order, or `null` if it does not exist. */
    async getOrder(organizationId: string, orderId: string): Promise<EtherfuseOrder | null> {
        try {
            return await this.request<EtherfuseOrder>(
                'GET',
                `/organization/${organizationId}/order/${orderId}`,
            );
        } catch (e) {
            if (e instanceof EtherfuseError && e.statusCode === 404) return null;
            throw e;
        }
    }

    /** Simulate an incoming fiat deposit for an on-ramp order. **Sandbox only.** */
    async simulateFiatReceived(
        organizationId: string,
        orderId: string,
        amount: string,
    ): Promise<void> {
        await this.request(
            'POST',
            `/organization/${organizationId}/order/${orderId}/fiat_received`,
            { amount },
        );
    }

    /** CETES asset id (`CODE:ISSUER`) on Stellar, cached per client instance. */
    async cetesAssetId(): Promise<string> {
        if (this.cetesAsset) return this.cetesAsset;
        const res = await this.request<{ tokens: { asset: string; symbol: string }[] }>(
            'GET',
            '/supported_assets?chain=stellar&currency=mxn',
        );
        const cetes = res.tokens.find((t) => t.symbol === 'CETES');
        if (!cetes) {
            throw new EtherfuseError('CETES not listed in supported assets', 'UNKNOWN_ERROR', 0);
        }
        this.cetesAsset = cetes.asset;
        return cetes.asset;
    }

    /**
     * Send an authenticated JSON request to the API. Errors are RFC 9457
     * problems: `code` is the last path segment of `type`.
     */
    private async request<T = void>(
        method: 'GET' | 'POST',
        endpoint: string,
        body?: unknown,
    ): Promise<T> {
        const url = `${this.config.baseUrl}${endpoint}`;
        this.debugLog(`[Etherfuse] ${method} ${url}`, body ? JSON.stringify(body) : '');

        const response = await this.fetchFn(url, {
            method,
            headers: {
                'Content-Type': 'application/json',
                Authorization: this.config.apiKey,
            },
            body: body ? JSON.stringify(body) : undefined,
        });

        const text = await response.text();
        if (!response.ok) {
            this.debugError(`[Etherfuse] Error ${response.status}:`, text);
            let problem: EtherfuseProblem = {};
            try {
                problem = JSON.parse(text) as EtherfuseProblem;
            } catch {
                // Not JSON
            }
            const code = problem.type?.split('/').filter(Boolean).pop() || 'UNKNOWN_ERROR';
            throw new EtherfuseError(
                problem.detail ||
                    problem.title ||
                    text ||
                    `Etherfuse API error: ${response.status}`,
                code,
                response.status,
            );
        }

        this.debugLog(`[Etherfuse] Response:`, text || '(empty)');
        return (text ? JSON.parse(text) : undefined) as T;
    }
}

/** True when the account's rail is ready in the given direction. */
export function isRailReady(
    account: EtherfusePaymentAccount,
    rail: 'spei' | 'stellar',
    direction: 'source' | 'destination',
): boolean {
    return account.rails[rail]?.[direction]?.status === 'ready';
}
