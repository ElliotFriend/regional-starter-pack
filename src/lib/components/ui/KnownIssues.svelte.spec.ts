import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { KnownIssue } from '#lib/config/anchors.ts';
import KnownIssues from './KnownIssues.svelte';

const issues: KnownIssue[] = [
    { kind: 'note', title: 'Deposits are simulated', text: 'Use the Simulate deposit button.' },
    {
        kind: 'workaround',
        title: 'Agreements API returns 406',
        text: 'Use the onboarding URL instead.',
        link: 'https://example.com/406',
    },
    { kind: 'blocker', title: 'Off-ramp payout stalls', text: 'The payout never completes.' },
];

describe('KnownIssues', () => {
    it('renders a Known Issues heading with a count summary', async () => {
        render(KnownIssues, { issues });
        await expect
            .element(page.getByRole('heading', { level: 2, name: 'Known Issues' }))
            .toBeInTheDocument();
        await expect
            .element(page.getByText('1 blocker · 1 workaround · 1 note'))
            .toBeInTheDocument();
    });

    it('renders each issue as a titled row with its kind and text', async () => {
        render(KnownIssues, { issues });
        await expect
            .element(page.getByRole('heading', { level: 3, name: 'Agreements API returns 406' }))
            .toBeInTheDocument();
        await expect
            .element(page.getByText(/Use the onboarding URL instead\./))
            .toBeInTheDocument();
        const items = page.getByRole('listitem');
        await expect
            .element(items.nth(0).getByText('Blocker', { exact: true }))
            .toBeInTheDocument();
        await expect
            .element(items.nth(1).getByText('Workaround', { exact: true }))
            .toBeInTheDocument();
        await expect.element(items.nth(2).getByText('Note', { exact: true })).toBeInTheDocument();
    });

    it('orders blockers, then workarounds, then notes', async () => {
        render(KnownIssues, { issues });
        const titles = page.getByRole('heading', { level: 3 });
        await expect.element(titles.nth(0)).toHaveTextContent('Off-ramp payout stalls');
        await expect.element(titles.nth(1)).toHaveTextContent('Agreements API returns 406');
        await expect.element(titles.nth(2)).toHaveTextContent('Deposits are simulated');
    });

    it('links to more detail when an issue has a link', async () => {
        render(KnownIssues, { issues });
        await expect
            .element(page.getByRole('link', { name: 'More about Agreements API returns 406' }))
            .toHaveAttribute('href', 'https://example.com/406');
    });

    it('pluralizes the summary', async () => {
        render(KnownIssues, {
            issues: [issues[0], { ...issues[0], title: 'Fees disagree across endpoints' }],
        });
        await expect.element(page.getByText('2 notes')).toBeInTheDocument();
    });

    it('renders nothing without issues', async () => {
        render(KnownIssues, { issues: [] });
        await expect
            .element(page.getByRole('heading', { name: 'Known Issues' }))
            .not.toBeInTheDocument();
    });
});
