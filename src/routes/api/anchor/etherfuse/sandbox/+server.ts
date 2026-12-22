/**
 * Etherfuse Sandbox endpoint.
 * POST: trigger sandbox-only operations.
 *   body: { action: 'approve-kyc', organizationId }
 *   body: { action: 'fiat-received', organizationId, orderId, amount }
 */

import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEtherfuse } from '#lib/server/etherfuseInstance.ts';
import { EtherfuseError } from '#lib/anchors/etherfuse/index.ts';

export const POST: RequestHandler = async ({ request }) => {
    try {
        const body = await request.json();
        const { action, organizationId, orderId, amount } = body;
        if (!action || !organizationId) {
            throw error(400, 'action and organizationId are required');
        }

        switch (action) {
            case 'approve-kyc': {
                // Submitted data is applied asynchronously; approval is rejected
                // with 409 until it lands. Retry briefly.
                for (let attempt = 0; ; attempt++) {
                    try {
                        await getEtherfuse().simulateKycApproval(organizationId);
                        break;
                    } catch (err) {
                        const pending = err instanceof EtherfuseError && err.statusCode === 409;
                        if (!pending || attempt >= 9) throw err;
                        await new Promise((resolve) => setTimeout(resolve, 1000));
                    }
                }
                return Response.json({ success: true });
            }
            case 'fiat-received': {
                if (!orderId || !amount) {
                    throw error(400, 'orderId and amount are required for fiat-received');
                }
                await getEtherfuse().simulateFiatReceived(organizationId, orderId, amount);
                return Response.json({ success: true });
            }
            default:
                throw error(400, `Unknown action: ${action}`);
        }
    } catch (err) {
        if (err instanceof EtherfuseError) {
            throw error(err.statusCode, { message: err.message, code: err.code });
        }
        throw err;
    }
};
