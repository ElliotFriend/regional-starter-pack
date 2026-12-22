import { describe, it, expect } from 'vitest';
import { getOrder, EtherfuseApiError } from '#lib/api/etherfuse.ts';

describe('Etherfuse API wrapper errors', () => {
    it('reads the problem code from the proxy error body', async () => {
        const fetchStub = (async () =>
            Response.json(
                { message: 'Quote expired', code: 'quote-expired' },
                { status: 409 },
            )) as typeof fetch;
        const err = await getOrder(fetchStub, 'o1', 'x').catch((e) => e);
        expect(err).toBeInstanceOf(EtherfuseApiError);
        expect(err).toMatchObject({ statusCode: 409, code: 'quote-expired' });
    });

    it('leaves code undefined when the body has none', async () => {
        const fetchStub = (async () =>
            Response.json({ message: 'nope' }, { status: 404 })) as typeof fetch;
        const err = await getOrder(fetchStub, 'o1', 'x').catch((e) => e);
        expect(err.code).toBeUndefined();
    });
});
