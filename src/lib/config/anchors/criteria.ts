import type { CriterionDef, CriterionStatus, ScoredCriterion } from '#lib/config/anchors/types.ts';

/**
 * Commercial lens — the curation / end-user-value bar. Fee + liquidity are
 * vetted elsewhere and are typically `unverified` in our data.
 */
export const COMMERCIAL_CRITERIA: readonly CriterionDef[] = [
    {
        id: 'local-asset',
        label: 'Locally denominated asset (stablecoin or stablebond) on Stellar',
        shortLabel: 'Locally denominated asset',
        lens: 'commercial',
    },
    {
        id: 'local-rails',
        label: 'Support for local payment rails connected to Stellar',
        shortLabel: 'Local payment rails',
        lens: 'commercial',
    },
    {
        id: 'competitive-rates',
        label: 'Competitive rates (wholesale <25 bps conversion)',
        shortLabel: 'Competitive rates',
        lens: 'commercial',
    },
    {
        id: 'deep-liquidity',
        label: 'Deep liquidity for low slippage (local ↔ global assets)',
        shortLabel: 'Deep liquidity',
        lens: 'commercial',
    },
] as const;

/**
 * Developer lens — buildability. Distilled from the developer-friction rubric;
 * supplements (does not replace) the commercial bar.
 */
export const DEVELOPER_CRITERIA: readonly CriterionDef[] = [
    {
        id: 'open-access',
        label: 'Open self-service access (credentials + sandbox, no human in the loop)',
        shortLabel: 'Open self-service access',
        lens: 'developer',
    },
    {
        id: 'accurate-docs',
        label: 'Accurate, well-documented API (docs match the wire)',
        shortLabel: 'Accurate docs',
        lens: 'developer',
    },
    {
        id: 'high-fidelity-sandbox',
        label: 'High-fidelity sandbox (a completed test ramp lands real on-chain testnet tokens)',
        shortLabel: 'High-fidelity sandbox',
        lens: 'developer',
    },
    {
        id: 'agent-buildable',
        label: 'Agent-buildable (machine-readable docs/spec, diagnosable failures)',
        shortLabel: 'Agent-buildable',
        lens: 'developer',
    },
    {
        id: 'fee-discoverability',
        label: 'Fee/rate discoverability (costs findable via pricing docs or a quote/fee API)',
        shortLabel: 'Fee discoverability',
        lens: 'developer',
    },
] as const;

/** The full criteria set, commercial lens first. */
export const QUALITY_CRITERIA: readonly CriterionDef[] = [
    ...COMMERCIAL_CRITERIA,
    ...DEVELOPER_CRITERIA,
];

/**
 * Compute the advisory curation flag for a scorecard.
 *
 * - Commercial lens passes unless **two or more** criteria are `failed` (a
 *   single failure — typically the missing local asset — is tolerated).
 * - Developer lens passes unless **any** criterion is `failed`.
 * - `partial` / `unverified` never count against either lens.
 * - Reference anchors (`exempt`) are always curated.
 *
 * Advisory only — it does not move anchors between {@link ANCHORS} and
 * {@link HONORABLE_MENTIONS}; placement stays a manual editorial decision.
 */
export function curationStatus(
    scorecard: ScoredCriterion[],
    opts: { exempt?: boolean } = {},
): { status: 'curated' | 'flagged'; flags: ScoredCriterion[] } {
    if (opts.exempt) return { status: 'curated', flags: [] };
    const failed = scorecard.filter((c) => c.status === 'failed');
    const commercialFails = failed.filter((c) => c.lens === 'commercial').length;
    const developerFails = failed.filter((c) => c.lens === 'developer').length;
    const status = commercialFails >= 2 || developerFails >= 1 ? 'flagged' : 'curated';
    return { status, flags: failed };
}

/**
 * Build a full two-lens scorecard. Unspecified criteria default to
 * `unverified` (honest absence of data, rather than an implied failure).
 */
export function makeCriteria(
    overrides: Partial<Record<string, { status: CriterionStatus; note?: string }>> = {},
): ScoredCriterion[] {
    return QUALITY_CRITERIA.map((c) => ({
        ...c,
        status: overrides[c.id]?.status ?? 'unverified',
        note: overrides[c.id]?.note,
    }));
}
