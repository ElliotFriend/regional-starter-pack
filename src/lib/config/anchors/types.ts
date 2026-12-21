/**
 * Types for anchor profiles, honorable mentions, and the two-lens scorecard.
 */

export interface AnchorCapability {
    onRamp: boolean;
    offRamp: boolean;
    paymentRails: string[]; // IDs of supported payment rails
    tokens: string[]; // Symbols of supported tokens
    kycRequired: boolean;
    minAmount?: string;
    maxAmount?: string;
    comingSoon?: boolean;
}

export interface DevOnboardingStep {
    text: string;
    link?: string;
}

export interface IntegrationStep {
    title: string;
    description: string;
}

export interface IntegrationFlow {
    onRamp: IntegrationStep[];
    offRamp: IntegrationStep[];
}

/**
 * How a known issue affects someone building against the anchor:
 *   blocker    — a flow or feature doesn't work and there's no way around it yet
 *   workaround — broken or surprising, but the app or a documented step routes around it
 *   note       — a caveat or limitation worth knowing; nothing is broken
 */
export type KnownIssueKind = 'blocker' | 'workaround' | 'note';

export interface KnownIssue {
    kind: KnownIssueKind;
    /** Short, scannable summary (a few words). */
    title: string;
    text: string;
    link?: string;
}

export interface AnchorProfile {
    id: string;
    name: string;
    description: string;
    links: Record<string, string>;
    logo?: string;
    knownIssues?: KnownIssue[];
    regions: Record<string, AnchorCapability>; // keyed by region ID
    devOnboarding?: DevOnboardingStep[];
    integrationFlow?: IntegrationFlow;
    /** Two-lens criteria scores. Omitted for anchors not yet scored. */
    scorecard?: ScoredCriterion[];
    /**
     * Reference/test anchor (no-value testnet) — exempt from the commercial
     * gate when computing {@link curationStatus}.
     */
    referenceAnchor?: boolean;
    /**
     * The integration behind this entry is a stand-in — a mock built by a third
     * party to model an anchor that has not shipped — rather than a real
     * provider. Renders a "Sandbox stand-in" badge. Distinct from
     * {@link referenceAnchor}, which only means "not a production provider".
     */
    mock?: boolean;
}

/** Four-state score for a single criterion (✅ 🟡 ❌ ❔). */
export type CriterionStatus = 'met' | 'partial' | 'failed' | 'unverified';

/** Which lens a criterion belongs to. */
export type Lens = 'commercial' | 'developer';

/** A lens-tagged criterion definition. */
export interface CriterionDef {
    id: string;
    /** Full label — used in the detailed scorecard on an anchor's own page. */
    label: string;
    /** Brief label — used in the compact scorecard on listing / region pages. */
    shortLabel: string;
    lens: Lens;
}

/** A criterion scored for a specific anchor. */
export interface ScoredCriterion extends CriterionDef {
    status: CriterionStatus;
    note?: string;
}

export interface HonorableMention {
    id: string;
    name: string;
    description: string;
    website: string;
    tokens: string[];
    rails: string[];
    regions: string[];
    scorecard: ScoredCriterion[];
    /**
     * `true` for a branch/candidate anchor we are still actively evaluating —
     * its scorecard is hand-authored from preliminary investigation notes, not
     * a verified live integration. Consumers should label these "under
     * evaluation".
     */
    vetting?: boolean;
}
