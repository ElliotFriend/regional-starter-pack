/**
 * Etherfuse organizations endpoint.
 * POST: create the organization for a Stellar public key, or fetch it if it exists.
 *   body: { stellarPublicKey, email, displayName }
 */

import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEtherfuse } from '#lib/server/etherfuseInstance.ts';
import { EtherfuseError } from '#lib/anchors/etherfuse/index.ts';

export const POST: RequestHandler = async ({ request }) => {
    try {
        const body = await request.json();
        if (!body.stellarPublicKey || !body.email || !body.displayName) {
            throw error(400, 'stellarPublicKey, email, and displayName are required');
        }
        const org = await getEtherfuse().ensureOrganization({
            stellarPublicKey: body.stellarPublicKey,
            email: body.email,
            displayName: body.displayName,
        });
        return Response.json(org);
    } catch (err) {
        if (err instanceof EtherfuseError) {
            throw error(err.statusCode, { message: err.message, code: err.code });
        }
        throw err;
    }
};
