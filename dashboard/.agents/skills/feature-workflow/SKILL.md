---
name: feature-workflow
description: "The end-to-end way to build a feature in this project: understand the architecture, place the feature, check the design system, plan and get approval, build components, connect APIs, test every state, review types and performance, and present the change for approval. Use it for any request to implement, build or add a feature, page, dashboard, form, flow or integration, such as 'implement a users management dashboard with filtering, pagination and API integration', even when the request does not mention a plan."
---

# Feature workflow

A feature that skips a step usually comes back: a component duplicated because nobody searched, a screen without an error state, an API shape guessed wrong. The nine steps below catch those before review. Keep each step short, and write down what you found, because step 9 reports it.

## 1. Understand the architecture

- Read `AGENTS.md` and `docs/ARCHITECTURE.md`. If the architecture document is missing or full of TODOs, run the `analyze-architecture` skill first.
- Read `docs/REVIEW_LESSONS.md`, and note every active lesson whose scope covers this feature. Lessons are rules the user taught in earlier reviews, and they bind as much as `AGENTS.md` does.
- Find the two or three features closest to this one, and read them end to end: route, view, sections, hooks, service, types, tests. Your feature should look like them.
- For a large or unfamiliar area, hand the analysis to the `architect` agent and work from its report.

## 2. Find where the feature belongs

Decide, and write down:

- the route or entry point;
- the view;
- the folder for its sections;
- where its hooks and service functions go;
- which helpers it can reuse.

Search for each piece before creating it, by its name and by its behaviour. Prefer extending an existing module to creating a parallel one.

## 3. Review the design system

- List the design-system components the screen needs: table, filters, pagination, dialog, form fields, empty state, skeleton, toast. Check each exists before building one.
- Note the tokens for colour, spacing and type, and the layout patterns the neighbouring screens use, such as the page header and the toolbar. A new screen should be indistinguishable in style from its neighbours.
- If the project has a Figma link or screenshots for the feature, follow them, and list any differences you have to make.

## 4. Plan, then stop for approval

Write a plan the user can approve in one read:

```
Feature: <one line>
Where: <route> → <view> → <sections>
Reuses: <components, hooks, helpers>
New files: <path — purpose>, one per line
Changed files: <path — what changes>
API: <method path — request → response, error codes>  (or "needs backend: ...")
States: loading / empty / error / no permission / partial data
Tests: <unit tests> + <browser tests>
Lessons that apply: <L-ids from docs/REVIEW_LESSONS.md, or "none">
Open questions: <only real ones>
```

Show it and wait. Continue without waiting only when the user said to go ahead in the same request ("just build it"). When an API the feature needs does not exist, say so here; do not invent one.

## 5. Build the components

- Work outside in: types, then service, then hooks, then sections, then the view, then the route.
- Sections take data and `onXxx` callbacks, and do not fetch. Pure logic (filtering, sorting, mapping, validation) goes in a helper with a test.
- Respect the size limits in `AGENTS.md`. Split as you go, not after.
- Responsive from the start: build for a phone and for a laptop. Tables turn into cards or scroll in their own container on narrow screens; the page itself never scrolls sideways.
- Accessibility: use real buttons and labels, keep focus in dialogs, follow a sensible keyboard order, and give icon buttons an `aria-label`.
- Every visible string goes through the project's translation function, in every locale file.

## 6. Connect the APIs

Check before you call. Confirm each path, field and error code in the backend contract document or in the backend code. Look up any library API you have not used in this repo in Context7, for the version in `package.json`. Never guess a shape. If the API is missing, stop and say so.

Follow the `add-endpoint` skill for each call:

- the path;
- the types;
- the service function and its unwrap helper;
- the query key and the hook;
- the error mapping.

Filtering and pagination belong in the query key and on the server, when the API supports it. Keep the previous page on screen while the next one loads, and reflect filters in the URL so a page can be shared. Use the `api-contract-checker` agent when the backend shape is unclear.

## 7. Test every state

- **Unit tests** cover the helpers, the unwrap functions and the rules.
- **Component tests** cover what a state shows: loading, empty, error, no permission, and a long or odd value.
- **Browser tests** (Playwright, `e2e/`) cover the flow and the layout, on desktop and phone, in every language.
- **Manually**, with the Playwright MCP, open the screen and take screenshots of each state at phone and laptop width, in light and dark mode and in every language. Look at them.

The `test-writer` agent can write the tests. Every test must fail when the behaviour it covers breaks.

## 8. Review types, performance and accessibility

- **Types.** Run the typecheck. Remove `any`, unneeded `as` casts and non-null assertions. API types must match the backend.
- **Performance.** Run the `performance-reviewer` agent on the change. Look for:
  - repeated requests and request waterfalls;
  - unstable query keys;
  - missing pagination;
  - large lists without virtualization;
  - heavy imports that should be dynamic;
  - work in render that belongs in `useMemo`, or in a helper.
- **Code.** Run the `code-reviewer` agent, and fix its real findings. It also checks security and the review lessons.
- **Checks.** Run the full check command from `AGENTS.md`, then `test:e2e`.

## 9. Present the change for approval

Do not commit or push unless asked. Report:

```
What was built: <2–3 lines, and why>
Files: <new / changed / deleted, with line counts>
API: <calls used; anything that needs the backend>
States covered: <list>
Lessons applied: <L-ids>
Tests: <added; counts; all passing?>
Commands run: <command → result, one per line>
Screenshots: <paths, if taken>
Risks: <what could break, what was not tested>
Not done / follow-ups: <honest list>
```

Then ask whether to commit, and on which branch. Changes go on a `feature/` or `fix/` branch and reach the main branch through a pull request.

When the user reviews the result and asks for changes, make them, then run the `learn-from-review` skill. The next feature then gets those points right without the same comment.
