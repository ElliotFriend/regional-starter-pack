import { describe, it, expect, vi, afterEach } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test-setup';
import { EtherfuseClient } from '#lib/anchors/etherfuse/client.ts';
import { isRailReady } from '#lib/anchors/etherfuse/index.ts';
import { EtherfuseError } from '#lib/anchors/etherfuse/types.ts';
import type {
    EtherfusePaymentAccount,
    EtherfuseVerificationInput,
} from '#lib/anchors/etherfuse/types.ts';
import organizationCreate from './fixtures/organization-create.json';
import organization409 from './fixtures/organization-409.json';
import organizationGet from './fixtures/organization-get.json';
import kycInProgress from './fixtures/kyc-in-progress.json';
import paymentAccountBankPending from './fixtures/payment-account-bank-pending.json';
import paymentAccountBankReady from './fixtures/payment-account-bank-ready.json';
import paymentAccountWalletReady from './fixtures/payment-account-wallet-ready.json';
import paymentAccountsList from './fixtures/payment-accounts-list.json';
import paymentAccount409 from './fixtures/payment-account-409.json';
import verificationSubmit from './fixtures/verification-submit.json';

const BASE_URL = 'http://etherfuse.test';
const API_KEY = 'test-api-key';
const STELLAR_PUBKEY = 'GASAZERTFNL6EWRFIHKQV53GMYBTUQAHAUE37N4N6D6WXQE34B47Q5HH';
const OTHER_PUBKEY = 'GCXFZP7JMNTCN2F2YEQX3PZL4AIR3WHN5W6IRPPRMLIHX6K33O35VC6R';
const ORG_ID = organizationCreate.id;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function createClient(debug = false) {
    return new EtherfuseClient({ apiKey: API_KEY, baseUrl: BASE_URL, debug });
}

afterEach(() => vi.restoreAllMocks());

describe('organizationIdFor', () => {
    it('returns the same UUID for the same key and a different one for another key', async () => {
        const client = createClient();
        const a = await client.organizationIdFor(STELLAR_PUBKEY);
        const b = await client.organizationIdFor(STELLAR_PUBKEY);
        const c = await client.organizationIdFor(OTHER_PUBKEY);
        expect(a).toMatch(UUID_PATTERN);
        expect(a[14]).toBe('5');
        expect('89ab').toContain(a[19]);
        expect(b).toBe(a);
        expect(c).not.toBe(a);
    });
});

describe('ensureOrganization', () => {
    it('POSTs /organization with the derived id and userInfo', async () => {
        const client = createClient();
        const expectedId = await client.organizationIdFor(STELLAR_PUBKEY);
        let body: Record<string, unknown> | undefined;
        let auth: string | null = null;
        server.use(
            http.post(`${BASE_URL}/organization`, async ({ request }) => {
                body = (await request.json()) as Record<string, unknown>;
                auth = request.headers.get('authorization');
                return HttpResponse.json(organizationCreate, { status: 201 });
            }),
        );

        const org = await client.ensureOrganization({
            stellarPublicKey: STELLAR_PUBKEY,
            email: 'user@example.com',
            displayName: 'Probe MX',
        });

        expect(body).toMatchObject({
            id: expectedId,
            accountType: 'personal',
            displayName: 'Probe MX',
            userInfo: { displayName: 'Probe MX', email: 'user@example.com' },
        });
        expect(auth).toBe(API_KEY);
        expect(org.id).toBe(organizationCreate.id);
        expect(org.accountType).toBe('personal');
        expect(org.approvedAt).toBeNull();
    });

    it('falls back to GET on 409', async () => {
        const client = createClient();
        const expectedId = await client.organizationIdFor(STELLAR_PUBKEY);
        let getPath = '';
        server.use(
            http.post(`${BASE_URL}/organization`, () =>
                HttpResponse.json(organization409, {
                    status: 409,
                    headers: { 'Content-Type': 'application/problem+json' },
                }),
            ),
            http.get(`${BASE_URL}/organization/:id`, ({ request }) => {
                getPath = new URL(request.url).pathname;
                return HttpResponse.json(organizationGet);
            }),
        );

        const org = await client.ensureOrganization({
            stellarPublicKey: STELLAR_PUBKEY,
            email: 'user@example.com',
            displayName: 'Probe MX',
        });

        expect(getPath).toBe(`/organization/${expectedId}`);
        expect(org.id).toBe(organizationGet.id);
        expect(org.displayName).toBe('Probe MX');
    });
});

describe('fetchFn', () => {
    it('uses an injected fetchFn when provided', async () => {
        const fetchFn = vi.fn(
            async (_input: RequestInfo | URL, _init?: RequestInit) =>
                new Response(JSON.stringify(organizationGet), { status: 200 }),
        );
        const client = new EtherfuseClient({
            apiKey: API_KEY,
            baseUrl: BASE_URL,
            fetchFn: fetchFn as typeof fetch,
        });

        const org = await client.ensureOrganization({
            stellarPublicKey: STELLAR_PUBKEY,
            email: 'user@example.com',
            displayName: 'Probe MX',
        });

        expect(fetchFn).toHaveBeenCalledTimes(1);
        expect(fetchFn.mock.calls[0][0]).toBe(`${BASE_URL}/organization`);
        expect(org.id).toBe(organizationGet.id);
    });
});

describe('submitVerification', () => {
    it('sends curp under additionalInfo and the MEX address', async () => {
        const input: EtherfuseVerificationInput = {
            firstName: 'CARLOS',
            lastName: 'RAMIREZ LOPEZ',
            dateOfBirth: '1990-01-01',
            taxId: 'HEGL900101AB6',
            country: 'MEX',
            curp: 'HEGL900101MDFRNT00',
            address: {
                street: 'Av Reforma 100',
                city: 'Ciudad de Mexico',
                region: 'CDMX',
                postalCode: '06600',
                country: 'MEX',
            },
        };
        let body: Record<string, unknown> | undefined;
        server.use(
            http.post(`${BASE_URL}/organization/${ORG_ID}/verification`, async ({ request }) => {
                body = (await request.json()) as Record<string, unknown>;
                return HttpResponse.json(verificationSubmit, { status: 202 });
            }),
        );

        await expect(createClient().submitVerification(ORG_ID, input)).resolves.toBeUndefined();

        expect(body).toEqual({
            firstName: 'CARLOS',
            lastName: 'RAMIREZ LOPEZ',
            dateOfBirth: '1990-01-01',
            taxId: 'HEGL900101AB6',
            country: 'MEX',
            additionalInfo: { curp: 'HEGL900101MDFRNT00' },
            address: input.address,
        });
        expect(body).not.toHaveProperty('curp');
    });
});

describe('submitOccupation', () => {
    it('POSTs the occupation questionnaire', async () => {
        let body: unknown;
        server.use(
            http.post(
                `${BASE_URL}/organization/${ORG_ID}/verification/questionnaire`,
                async ({ request }) => {
                    body = await request.json();
                    return HttpResponse.json(
                        { organizationId: ORG_ID, status: 'inProgress' },
                        { status: 202 },
                    );
                },
            ),
        );

        await createClient().submitOccupation(ORG_ID);

        expect(body).toEqual({ type: 'occupation', jobTitle: 'Engineer', industry: '4430200' });
    });
});

describe('getKyc', () => {
    it('passes requirements=true and returns requirements', async () => {
        let search = '';
        server.use(
            http.get(`${BASE_URL}/organization/${ORG_ID}/kyc`, ({ request }) => {
                search = new URL(request.url).search;
                return HttpResponse.json(kycInProgress);
            }),
        );

        const kyc = await createClient().getKyc(ORG_ID, { requirements: true });

        expect(search).toBe('?requirements=true');
        expect(kyc.status).toBe('inProgress');
        expect(kyc.requirements).toHaveLength(4);
        expect(kyc.requirements?.find((r) => r.type === 'selfie')).toEqual({
            type: 'selfie',
            status: 'pending',
            requiresLaunch: true,
        });
    });

    it('omits the query string by default', async () => {
        let search = 'unset';
        server.use(
            http.get(`${BASE_URL}/organization/${ORG_ID}/kyc`, ({ request }) => {
                search = new URL(request.url).search;
                return HttpResponse.json(kycInProgress);
            }),
        );
        await createClient().getKyc(ORG_ID);
        expect(search).toBe('');
    });
});

describe('simulateKycApproval', () => {
    it("POSTs {result:'approved'} to /kyc/simulate", async () => {
        let body: unknown;
        server.use(
            http.post(`${BASE_URL}/organization/${ORG_ID}/kyc/simulate`, async ({ request }) => {
                body = await request.json();
                return new HttpResponse(null, { status: 202 });
            }),
        );

        await expect(createClient().simulateKycApproval(ORG_ID)).resolves.toBeUndefined();
        expect(body).toEqual({ result: 'approved' });
    });
});

describe('problem responses', () => {
    it('become EtherfuseError with code from type', async () => {
        server.use(
            http.get(`${BASE_URL}/organization/${ORG_ID}/kyc`, () =>
                HttpResponse.json(paymentAccount409, {
                    status: 409,
                    headers: { 'Content-Type': 'application/problem+json' },
                }),
            ),
        );

        const err = await createClient()
            .getKyc(ORG_ID)
            .catch((e: unknown) => e);

        expect(err).toBeInstanceOf(EtherfuseError);
        expect((err as EtherfuseError).code).toBe('payment-account-unavailable');
        expect((err as EtherfuseError).statusCode).toBe(409);
        expect((err as EtherfuseError).message).toBe('this account cannot be registered');
    });
});

describe('payment accounts', () => {
    const CLABE = '012180001234567897';

    it('registerClabe sends kind bank, MX, MXN, accountDetails clabe', async () => {
        let body: Record<string, unknown> | undefined;
        server.use(
            http.post(`${BASE_URL}/organization/${ORG_ID}/payment_account`, async ({ request }) => {
                body = (await request.json()) as Record<string, unknown>;
                return HttpResponse.json(paymentAccountBankPending, { status: 201 });
            }),
        );

        const account = await createClient().registerClabe(ORG_ID, {
            clabe: CLABE,
            label: 'MX probe',
        });

        expect(body).toEqual({
            kind: 'bank',
            country: 'MX',
            currency: 'MXN',
            label: 'MX probe',
            accountDetails: { kind: 'clabe', clabe: CLABE },
        });
        expect(account.id).toBe(paymentAccountBankPending.id);
        expect(account.status).toBe('pending');
    });

    it('registerClabe returns the existing account when the same org re-registers its CLABE', async () => {
        server.use(
            http.post(`${BASE_URL}/organization/${ORG_ID}/payment_account`, () =>
                HttpResponse.json(paymentAccountBankReady, { status: 200 }),
            ),
        );

        const account = await createClient().registerClabe(ORG_ID, {
            clabe: CLABE,
            label: 'MX probe',
        });

        expect(account.id).toBe(paymentAccountBankReady.id);
        expect(account.status).toBe('ready');
    });

    it('registerClabe surfaces 409 as EtherfuseError code payment-account-unavailable', async () => {
        server.use(
            http.post(`${BASE_URL}/organization/${ORG_ID}/payment_account`, () =>
                HttpResponse.json(paymentAccount409, {
                    status: 409,
                    headers: { 'Content-Type': 'application/problem+json' },
                }),
            ),
        );

        const err = await createClient()
            .registerClabe(ORG_ID, { clabe: CLABE, label: 'MX probe' })
            .catch((e: unknown) => e);

        expect(err).toBeInstanceOf(EtherfuseError);
        expect((err as EtherfuseError).code).toBe('payment-account-unavailable');
        expect((err as EtherfuseError).statusCode).toBe(409);
    });

    it('registerStellarWallet sends chain stellar', async () => {
        let body: Record<string, unknown> | undefined;
        server.use(
            http.post(`${BASE_URL}/organization/${ORG_ID}/payment_account`, async ({ request }) => {
                body = (await request.json()) as Record<string, unknown>;
                return HttpResponse.json(paymentAccountWalletReady, { status: 201 });
            }),
        );

        const account = await createClient().registerStellarWallet(ORG_ID, {
            address: OTHER_PUBKEY,
            label: 'MX probe wallet',
        });

        expect(body).toEqual({
            kind: 'wallet',
            label: 'MX probe wallet',
            accountDetails: { kind: 'address', chain: 'stellar', address: OTHER_PUBKEY },
        });
        expect(account.kind).toBe('wallet');
    });

    it('getPaymentAccount GETs the singular path with the id', async () => {
        let path = '';
        server.use(
            http.get(
                `${BASE_URL}/organization/${ORG_ID}/payment_account/${paymentAccountBankReady.id}`,
                ({ request }) => {
                    path = new URL(request.url).pathname;
                    return HttpResponse.json(paymentAccountBankReady);
                },
            ),
        );

        const account = await createClient().getPaymentAccount(ORG_ID, paymentAccountBankReady.id);

        expect(path).toBe(`/organization/${ORG_ID}/payment_account/${paymentAccountBankReady.id}`);
        expect(account.status).toBe('ready');
    });

    it('listPaymentAccounts unwraps items', async () => {
        server.use(
            http.get(`${BASE_URL}/organization/${ORG_ID}/payment_accounts`, () =>
                HttpResponse.json(paymentAccountsList),
            ),
        );

        const accounts = await createClient().listPaymentAccounts(ORG_ID);

        expect(accounts).toHaveLength(2);
        expect(accounts.map((a) => a.kind)).toEqual(['bank', 'wallet']);
    });
});

describe('isRailReady', () => {
    it('is false while pending and true once ready', () => {
        const pending = paymentAccountBankPending as EtherfusePaymentAccount;
        const ready = paymentAccountBankReady as EtherfusePaymentAccount;
        const wallet = paymentAccountWalletReady as EtherfusePaymentAccount;

        expect(isRailReady(pending, 'spei', 'source')).toBe(false);
        expect(isRailReady(ready, 'spei', 'source')).toBe(true);
        expect(isRailReady(wallet, 'stellar', 'destination')).toBe(true);
        expect(isRailReady(wallet, 'spei', 'source')).toBe(false);
    });
});

describe('debug logging', () => {
    function stubOrg() {
        server.use(
            http.get(`${BASE_URL}/organization/${ORG_ID}/kyc`, () =>
                HttpResponse.json(kycInProgress),
            ),
        );
    }

    it('logs when debug is true and never includes the API key', async () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        stubOrg();
        await createClient(true).getKyc(ORG_ID);
        expect(log).toHaveBeenCalled();
        expect(JSON.stringify(log.mock.calls)).not.toContain(API_KEY);
    });

    it('is silent by default', async () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        stubOrg();
        await createClient().getKyc(ORG_ID);
        expect(log).not.toHaveBeenCalled();
        expect(err).not.toHaveBeenCalled();
    });
});
