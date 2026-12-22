import { describe, it, expect } from 'vitest';
import { generateTestClabe } from '#lib/anchors/etherfuse/index.ts';

describe('generateTestClabe', () => {
    it('produces 18 digits starting 012180 with a valid check digit', () => {
        const weights = [3, 7, 1];
        for (let i = 0; i < 100; i++) {
            const clabe = generateTestClabe();
            expect(clabe).toMatch(/^012180\d{12}$/);
            const digits = clabe.split('').map(Number);
            const sum = digits.slice(0, 17).reduce((acc, d, j) => acc + d * weights[j % 3], 0);
            expect(digits[17]).toBe(((-sum % 10) + 10) % 10);
        }
    });

    it('is deterministic for an injected random source', () => {
        expect(generateTestClabe(() => 0)).toBe(generateTestClabe(() => 0));
    });
});
