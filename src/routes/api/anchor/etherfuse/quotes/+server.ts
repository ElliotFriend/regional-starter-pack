/**
 * Etherfuse Quote endpoint.
 * POST: quote between two stored payment accounts. The server resolves the
 * assets from `direction` (onramp: MXN to CETES, offramp: CETES to MXN).
 *   body: { organizationId, sourceAccountId, destinationAccountId, direction, sourceAmount }
 */

import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEtherfuse } from '#lib/server/etherfuseInstance.ts';
import { EtherfuseError } from '#lib/anchors/etherfuse/index.ts';

export const POST: RequestHandler = async ({ request }) => {
    try {
        const body = await request.json();
        if (
            !body.organizationId ||
            !body.sourceAccountId ||
            !body.destinationAccountId ||
            !body.direction ||
            !body.sourceAmount
        ) {
            throw error(
                400,
                'organizationId, sourceAccountId, destinationAccountId, direction, and sourceAmount are required',
            );
        }
        if (body.direction !== 'onramp' && body.direction !== 'offramp') {
            throw error(400, 'direction must be "onramp" or "offramp"');
        }
        const etherfuse = getEtherfuse();
        const cetes = await etherfuse.cetesAssetId();
        const [sourceAsset, destinationAsset] =
            body.direction === 'onramp' ? ['MXN', cetes] : [cetes, 'MXN'];
        const quote = await etherfuse.createQuote(body.organizationId, {
            sourceAccountId: body.sourceAccountId,
            destinationAccountId: body.destinationAccountId,
            sourceAsset,
            destinationAsset,
            sourceAmount: body.sourceAmount,
        });
        return Response.json(quote, { status: 201 });
    } catch (err) {
        if (err instanceof EtherfuseError) {
            throw error(err.statusCode, { message: err.message, code: err.code });
        }
        throw err;
    }
};
