/**
 * Anchor Profile Configuration
 *
 * Defines anchor provider profiles and their regional capabilities.
 * The `AnchorProfile` type is the config-side representation — distinct from
 * the runtime `Anchor` interface in `#lib/anchors/types.ts`.
 *
 * Runtime capability flags (`AnchorCapabilities`) and provider-intrinsic metadata
 * (display name, supported tokens, currencies, rails) live on the `Anchor`
 * interface and client classes in `#lib/anchors/`.
 *
 * Each curated anchor's profile lives in `./anchors/<id>.ts`; shared types and
 * the scorecard criteria live in `./anchors/types.ts` and `./anchors/criteria.ts`.
 */

export type * from '#lib/config/anchors/types.ts';
export {
    COMMERCIAL_CRITERIA,
    DEVELOPER_CRITERIA,
    QUALITY_CRITERIA,
    curationStatus,
} from '#lib/config/anchors/criteria.ts';

import type { AnchorProfile, HonorableMention } from '#lib/config/anchors/types.ts';
import { HONORABLE_MENTIONS } from '#lib/config/anchors/honorable-mentions.ts';
import { etherfuse } from '#lib/config/anchors/etherfuse.ts';
import { koywe } from '#lib/config/anchors/koywe.ts';
import { manteca } from '#lib/config/anchors/manteca.ts';
import { chipper } from '#lib/config/anchors/chipper.ts';
import { seevcash } from '#lib/config/anchors/seevcash.ts';
import { testanchor } from '#lib/config/anchors/testanchor.ts';
import { trmock } from '#lib/config/anchors/trmock.ts';

export { HONORABLE_MENTIONS };

// =============================================================================
// Curated Anchors
// =============================================================================

export const ANCHORS: Record<string, AnchorProfile> = {
    etherfuse,
    koywe,
    manteca,
    chipper,
    seevcash,
    testanchor,
    trmock,
};

export function getAnchor(id: string): AnchorProfile | undefined {
    return ANCHORS[id];
}

export function getAllAnchors(): AnchorProfile[] {
    return Object.values(ANCHORS);
}

// =============================================================================
// Honorable Mentions
// =============================================================================

export function getHonorableMentionsForRegion(regionId: string): HonorableMention[] {
    return Object.values(HONORABLE_MENTIONS).filter((hm) => hm.regions.includes(regionId));
}

export function getAllHonorableMentions(): HonorableMention[] {
    return Object.values(HONORABLE_MENTIONS);
}
