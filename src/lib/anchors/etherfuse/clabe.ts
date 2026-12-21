/** Bank code and plaza prefix for sandbox CLABEs (17-digit body plus a check digit). */
const TEST_PREFIX = '012180';
const WEIGHTS = [3, 7, 1];

/** Generate a syntactically valid 18-digit CLABE for the sandbox. */
export function generateTestClabe(random: () => number = Math.random): string {
    let body = TEST_PREFIX;
    while (body.length < 17) {
        body += Math.min(9, Math.floor(random() * 10));
    }
    const sum = body.split('').reduce((acc, d, i) => acc + Number(d) * WEIGHTS[i % 3], 0);
    const check = ((-sum % 10) + 10) % 10;
    return body + check;
}
