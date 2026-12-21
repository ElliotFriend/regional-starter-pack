/**
 * Etherfuse orders endpoint.
 *
 * POST: create an order from a quote, or refresh funding instructions.
 *   body: { organizationId, quoteId }
 *   body: { action: 'refresh-funding', organizationId, orderId }
 *
 * GET: fetch an order.
 *   query: ?organizationId=...&orderId=...
 */

import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEtherfuse } from '#lib/server/etherfuseInstance.ts';
import { EtherfuseError } from '#lib/anchors/etherfuse/index.ts';

export const POST: RequestHandler = async ({ request }) => {
    try {
        const body = await request.json();
        if (body.action === 'refresh-funding') {
            if (!body.organizationId || !body.orderId) {
                throw error(400, 'organizationId and orderId are required');
            }
            const order = await getEtherfuse().refreshFundingInstructions(
                body.organizationId,
                body.orderId,
            );
            return Response.json(order);
        }
        if (body.action) {
            throw error(400, `Unknown action: ${body.action}`);
        }
        if (!body.organizationId || !body.quoteId) {
            throw error(400, 'organizationId and quoteId are required');
        }
        const order = await getEtherfuse().createOrder(body.organizationId, body.quoteId);
        return Response.json(order, { status: 201 });
    } catch (err) {
        if (err instanceof EtherfuseError) {
            throw error(err.statusCode, { message: err.message, code: err.code });
        }
        throw err;
    }
};

export const GET: RequestHandler = async ({ url }) => {
    const organizationId = url.searchParams.get('organizationId');
    const orderId = url.searchParams.get('orderId');
    if (!organizationId || !orderId) {
        throw error(400, 'organizationId and orderId query params are required');
    }
    try {
        const order = await getEtherfuse().getOrder(organizationId, orderId);
        if (!order) throw error(404, 'Order not found');
        return Response.json(order);
    } catch (err) {
        if (err instanceof EtherfuseError) {
            throw error(err.statusCode, { message: err.message, code: err.code });
        }
        throw err;
    }
};
