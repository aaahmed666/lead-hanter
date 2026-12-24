# Review lessons

Rules learned from the user's code reviews in this project. Every agent follows them as if they were in `AGENTS.md`.

- `feature-workflow` reads this file in step 1, and lists the lessons that apply in the plan (step 4).
- `code-reviewer` checks each diff against the active lessons, and cites a broken lesson by its id.
- New lessons come from the `learn-from-review` skill (Codex: `$learn-from-review`), or from the `review-learner` agent, always after the user confirms the wording. If you edit this file by hand, keep the same format.

A lesson's status is one of:

- `active`: follow it;
- `promoted → <where>`: it now lives in `AGENTS.md`, a skill or a lint check;
- `retired`: it no longer applies.

The format is described in `.claude/skills/learn-from-review/SKILL.md`.

## Lessons

Carried over from earlier project reviews, with the same numbers. All are active.

- **L-001** Every read shows a skeleton shaped like its response.
- **L-002** Create, update and delete lock their button, with a spinner, while pending.
- **L-003** Derived data goes in `useMemo`, and callbacks passed down in `useCallback`.
- **L-004** One user action sends one request.
- **L-005** No native `type="date"` input. This app filters dates with fixed ranges (`ChoiceGroup`).
- **L-006** Forms keep submit enabled, say what is wrong under the field in both languages, and focus it.
- **L-007** No native `<select>`. Short fixed lists use `ChoiceGroup`.
- **L-008** Build each look once, in `src/components/ui`, and reuse it.
- **L-009** Tabs carry an icon. The bar is rounded, the icon grows on hover, and the active tab is a card in the accent colour (`components/ui/Tabs`).
- **L-010** Delays and page sizes come from `src/lib/constants.ts`.
- **L-011** Links from data go through `httpsUrl`; new tabs have `rel="noopener noreferrer"`.
- **L-012** Load heavy libraries on demand.
- **L-013** Every helper, API route and error code has a test.
- **L-016** Filters take the full width on mobile.
- **L-017** Numbers, dates and units go through `src/lib/format.ts`.

L-009's part about ported screens, L-014 (public SEO) and L-015 (`DetailList`) do not apply here.
