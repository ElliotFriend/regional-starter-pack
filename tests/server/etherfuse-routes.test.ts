import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EtherfuseError } from '#lib/anchors/etherfuse/index.ts';

const etherfuse = vi.hoisted(() => ({
    getKyc: vi.fn(),
    submitVerification: vi.fn(),
    submitOccupation: vi.fn(),
    createOrder: vi.fn(),
}));
vi.mock('#lib/server/etherfuseInstance.ts', () => ({ getEtherfuse: () => etherfuse }));

import { POST as kycPOST } from '../../src/routes/api/anchor/etherfuse/kyc/+server';
import { POST as ordersPOST } from '../../src/routes/api/anchor/etherfuse/orders/+server';

const verification = { firstName: 'CARLOS' };

function post(handler: (event: never) => Response | Promise<Response>, body: unknown) {
    const request = new Request('http://localhost', {
        method: 'POST',
        body: JSON.stringify(body),
    });
    return handler({ request } as never);
}

beforeEach(() => {
    vi.clearAllMocks();
    etherfuse.submitVerification.mockResolvedValue(undefined);
    etherfuse.submitOccupation.mockResolvedValue(undefined);
});

describe('etherfuse kyc POST', () => {
    it('submits verification then occupation when personal data is not yet satisfied', async () => {
        etherfuse.getKyc.mockResolvedValue({
            status: 'notStarted',
            requirements: [{ type: 'personalData', status: 'pending', requiresLaunch: false }],
        });
        const res = await post(kycPOST, { organizationId: 'o1', verification });
        expect(res.status).toBe(200);
        expect(etherfuse.getKyc).toHaveBeenCalledWith('o1', { requirements: true });
        expect(etherfuse.submitVerification).toHaveBeenCalledWith('o1', verification);
        expect(etherfuse.submitOccupation).toHaveBeenCalledWith('o1');
    });

    it('skips verification and submits only the occupation when personal data is satisfied', async () => {
        etherfuse.getKyc.mockResolvedValue({
            status: 'inProgress',
            requirements: [
                { type: 'personalData', status: 'satisfied', requiresLaunch: false },
                { type: 'occupation', status: 'pending', requiresLaunch: false },
            ],
        });
        const res = await post(kycPOST, { organizationId: 'o1', verification });
        expect(res.status).toBe(200);
        expect(etherfuse.submitVerification).not.toHaveBeenCalled();
        expect(etherfuse.submitOccupation).toHaveBeenCalledWith('o1');
    });
});

describe('etherfuse routes error code', () => {
    it('returns the problem code alongside the message', async () => {
        etherfuse.createOrder.mockRejectedValue(
            new EtherfuseError('Quote expired', 'quote-expired', 409),
        );
        await expect(
            post(ordersPOST, { organizationId: 'o1', quoteId: 'q1' }),
        ).rejects.toMatchObject({
            status: 409,
            body: { message: 'Quote expired', code: 'quote-expired' },
        });
    });
});
