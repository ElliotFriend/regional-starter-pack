/**
 * Etherfuse KYC endpoints.
 *
 * GET: read KYC status with per-step requirements.
 *   query: ?organizationId=...
 *
 * POST: submit identity data (skipped if already on file) and the occupation questionnaire.
 *   body: { organizationId, verification }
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
        const kyc = await getEtherfuse().getKyc(organizationId, { requirements: true });
        return Response.json(kyc);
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
        if (!body.organizationId || !body.verification) {
            throw error(400, 'organizationId and verification are required');
        }
        const etherfuse = getEtherfuse();
        // A returning user may already have personal data on file; resubmitting
        // it is rejected, so only submit what is still missing.
        const kyc = await etherfuse.getKyc(body.organizationId, { requirements: true });
        const personalDataDone = kyc.requirements?.some(
            (r) => r.type === 'personalData' && r.status === 'satisfied',
        );
        if (!personalDataDone) {
            await etherfuse.submitVerification(body.organizationId, body.verification);
        }
        // The questionnaire is rejected with 409 until the verification is
        // processed, which happens asynchronously. Retry briefly.
        for (let attempt = 0; ; attempt++) {
            try {
                await etherfuse.submitOccupation(body.organizationId);
                break;
            } catch (err) {
                const pending = err instanceof EtherfuseError && err.statusCode === 409;
                if (!pending || attempt >= 9) throw err;
                await new Promise((resolve) => setTimeout(resolve, 1000));
            }
        }
        return Response.json({ success: true });
    } catch (err) {
        if (err instanceof EtherfuseError) {
            throw error(err.statusCode, { message: err.message, code: err.code });
        }
        throw err;
    }
};
