<script lang="ts">
    /**
     * KnownIssues
     *
     * Provider-agnostic panel of known issues: one bordered section with a
     * divided row per issue (title, kind badge, body text, optional link).
     * Rows are ordered by severity (blockers, workarounds, notes), keeping the
     * authored order within each kind. Renders nothing for an empty list.
     *
     * Kind → display: icon and badge colour, plus the badge's text label so
     * colour is never the only signal.
     *   blocker    OctagonX  red
     *   workaround Wrench    amber
     *   note       Info      gray
     */
    import OctagonX from '@lucide/svelte/icons/octagon-x';
    import Wrench from '@lucide/svelte/icons/wrench';
    import Info from '@lucide/svelte/icons/info';
    import type { KnownIssue, KnownIssueKind } from '#lib/config/anchors.ts';

    let { issues, class: className = '' }: { issues: KnownIssue[]; class?: string } = $props();
    const uid = $props.id();
    const headingId = `${uid}-known-issues`;

    const KIND_ORDER: KnownIssueKind[] = ['blocker', 'workaround', 'note'];

    const KIND_DISPLAY = {
        blocker: {
            icon: OctagonX,
            label: 'Blocker',
            iconClass: 'text-red-600',
            badgeClass: 'bg-red-50 text-red-700 ring-red-600/20',
        },
        workaround: {
            icon: Wrench,
            label: 'Workaround',
            iconClass: 'text-amber-600',
            badgeClass: 'bg-amber-50 text-amber-800 ring-amber-600/20',
        },
        note: {
            icon: Info,
            label: 'Note',
            iconClass: 'text-gray-400',
            badgeClass: 'bg-gray-50 text-gray-600 ring-gray-500/20',
        },
    } as const;

    const sorted = $derived(
        KIND_ORDER.flatMap((kind) => issues.filter((issue) => issue.kind === kind)),
    );

    const summary = $derived(
        KIND_ORDER.map((kind) => {
            const count = issues.filter((issue) => issue.kind === kind).length;
            const noun = KIND_DISPLAY[kind].label.toLowerCase();
            return count > 0 ? `${count} ${noun}${count === 1 ? '' : 's'}` : null;
        })
            .filter(Boolean)
            .join(' · '),
    );
</script>

{#if issues.length > 0}
    <section
        aria-labelledby={headingId}
        class="rounded-lg border border-gray-200 bg-white {className}"
    >
        <div class="px-6 pt-6 pb-4">
            <h2 id={headingId} class="text-lg font-semibold text-gray-900">Known Issues</h2>
            <p class="mt-1 text-sm text-gray-500">{summary}</p>
        </div>
        <ul class="divide-y divide-gray-100 border-t border-gray-100">
            {#each sorted as issue (issue.title)}
                {@const Kind = KIND_DISPLAY[issue.kind]}
                {@const Icon = Kind.icon}
                <li class="flex gap-3 px-6 py-4">
                    <Icon class="mt-0.5 flex-none {Kind.iconClass}" size={18} aria-hidden="true" />
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <h3 class="text-sm font-semibold text-gray-900">{issue.title}</h3>
                            <span
                                class="rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset {Kind.badgeClass}"
                            >
                                {Kind.label}
                            </span>
                        </div>
                        <p class="mt-1 text-sm text-gray-600">
                            {issue.text}
                            {#if issue.link}
                                <a
                                    href={issue.link}
                                    aria-label="More about {issue.title}"
                                    target="_blank"
                                    rel="noopener"
                                    class="text-indigo-600 hover:underline"
                                >
                                    More
                                </a>
                            {/if}
                        </p>
                    </div>
                </li>
            {/each}
        </ul>
    </section>
{/if}
