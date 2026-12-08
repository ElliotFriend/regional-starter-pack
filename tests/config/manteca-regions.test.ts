import { describe, it, expect } from 'vitest';
import { isValidCuit } from '#lib/utils/cuit.ts';
import {
    MANTECA_REGIONS,
    getMantecaFlowRegion,
    sandboxLegalId,
    CO_BANKS,
    CO_ACCOUNT_TYPES,
} from '#lib/config/manteca-regions.ts';

describe('MANTECA_REGIONS', () => {
    it('covers brazil, argentina, colombia with the right exchange + currency', () => {
        expect(Object.keys(MANTECA_REGIONS).sort()).toEqual(['argentina', 'brazil', 'colombia']);
        expect(MANTECA_REGIONS.brazil.exchange).toBe('BRAZIL');
        expect(MANTECA_REGIONS.brazil.currency).toBe('BRL');
        expect(MANTECA_REGIONS.argentina.exchange).toBe('ARGENTINA');
        expect(MANTECA_REGIONS.argentina.currency).toBe('ARS');
        expect(MANTECA_REGIONS.colombia.exchange).toBe('COLOMBIA');
        expect(MANTECA_REGIONS.colombia.currency).toBe('COP');
    });

    it('every region has the presentation fields the flow pages need', () => {
        for (const r of Object.values(MANTECA_REGIONS)) {
            expect(r.railLabel).toBeTruthy();
            expect(r.legalIdLabel).toBeTruthy();
            expect(r.currencySymbol).toBeTruthy();
            expect(r.destinationLabel).toBeTruthy();
        }
    });
});

describe('destination kind + Colombia bank list', () => {
    it('marks BR/AR as key destinations and CO as a bank destination', () => {
        expect(MANTECA_REGIONS.brazil.destinationKind).toBe('key');
        expect(MANTECA_REGIONS.argentina.destinationKind).toBe('key');
        expect(MANTECA_REGIONS.colombia.destinationKind).toBe('bank');
    });

    it('exposes the Colombian bank codes (incl. Bancolombia 1007) + account types', () => {
        const codes = CO_BANKS.map((b) => b.code);
        expect(codes).toContain('1007');
        expect(CO_BANKS.find((b) => b.code === '1007')?.name).toBe('Bancolombia');
        expect(CO_BANKS.length).toBe(16);
        // Names come from the live GET /crypto/v2/info/banks?exchange=COLOMBIA list.
        for (const bank of CO_BANKS) expect(bank.name, bank.code).toBeTruthy();
        expect(CO_BANKS.find((b) => b.code === '1809')?.name).toBe('Nu');
        expect(CO_ACCOUNT_TYPES).toEqual(['SAVINGS', 'CHECKING']);
    });
});

describe('sandbox deposit simulation', () => {
    it('only Argentina (static CVU) is funded via the sandbox create-deposit action', () => {
        // BR PIX and CO BRE-B are dynamic QRs the sandbox auto-detects instead.
        expect(MANTECA_REGIONS.argentina.sandboxDepositEntity).toBe('CRYPTO_ARG');
        expect(MANTECA_REGIONS.brazil.sandboxDepositEntity).toBeUndefined();
        expect(MANTECA_REGIONS.colombia.sandboxDepositEntity).toBeUndefined();
    });
});

describe('getMantecaFlowRegion', () => {
    it('defaults to brazil for null/unknown', () => {
        expect(getMantecaFlowRegion(null).id).toBe('brazil');
        expect(getMantecaFlowRegion('nope').id).toBe('brazil');
    });

    it('resolves argentina + colombia', () => {
        expect(getMantecaFlowRegion('argentina').id).toBe('argentina');
        expect(getMantecaFlowRegion('colombia').id).toBe('colombia');
    });
});

describe('sandboxLegalId', () => {
    it('uses the fixed sandbox CPF for brazil', () => {
        expect(sandboxLegalId(MANTECA_REGIONS.brazil)).toBe('12345678909');
    });

    it('generates a fresh checksum-valid CUIT for argentina', () => {
        // Any valid CUIT onboards in the AR sandbox (verified 2026-12-08); a fresh
        // one each time avoids the legalId dedupe on reuse.
        const a = sandboxLegalId(MANTECA_REGIONS.argentina);
        const b = sandboxLegalId(MANTECA_REGIONS.argentina);
        expect(isValidCuit(a)).toBe(true);
        expect(isValidCuit(b)).toBe(true);
        expect(a).not.toBe(b);
    });

    it('generates a fresh 8-10 digit cédula for colombia', () => {
        const id = sandboxLegalId(MANTECA_REGIONS.colombia);
        expect(id).toMatch(/^[1-9]\d{7,9}$/);
    });
});
