/**
 * Etherfuse payment accounts endpoint.
 *
 * GET: list payment accounts.
 *   query: ?organizationId=...
 *
 * POST: register a bank account (CLABE) or a Stellar wallet.
 *   body: { organizationId, kind: 'clabe' | 'wallet', clabe?, address? }
 */

import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEtherfuse } from '#lib/server/etherfuseInstance.ts';
import { EtherfuseError } from '#lib/anchors/etherfuse/index.ts';

export const GET: RequestHandler = async ({ url }) => {
    const organizationId = url.searchParams.get('organizationId');
    if (!organizationId) {
        throw error(400, 'organizationId query param is required');
    }
    try {
        const accounts = await getEtherfuse().listPaymentAccounts(organizationId);
        return Response.json(accounts);
    } catch (err) {
        if (err instanceof EtherfuseError) {
            throw error(err.statusCode, { message: err.message, code: err.code });
        }
        throw err;
    }
};

export const POST: RequestHandler = async ({ request }) => {
    try {
        const body = await request.json();
        if (!body.organizationId || !body.kind) {
            throw error(400, 'organizationId and kind are required');
        }
        const etherfuse = getEtherfuse();
        if (body.kind === 'clabe') {
            if (!body.clabe) throw error(400, 'clabe is required for kind "clabe"');
            const account = await etherfuse.registerClabe(body.organizationId, {
                clabe: body.clabe,
                label: 'Bank account (CLABE)',
            });
            return Response.json(account, { status: 201 });
        }
        if (body.kind === 'wallet') {
            if (!body.address) throw error(400, 'address is required for kind "wallet"');
            const account = await etherfuse.registerStellarWallet(body.organizationId, {
                address: body.address,
                label: 'Stellar wallet',
            });
            return Response.json(account, { status: 201 });
        }
        throw error(400, `Unknown kind: ${body.kind}`);
    } catch (err) {
        if (err instanceof EtherfuseError) {
            throw error(err.statusCode, { message: err.message, code: err.code });
        }
        throw err;
    }
};
