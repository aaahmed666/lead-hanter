# Lead Hunter Dashboard: rules for coding agents

This file is read by Codex, by Claude Code (through `CLAUDE.md`) and by most other coding agents. Keep it short and true: it is loaded into every session, and Codex stops reading after 32 KiB. Long material lives in `docs/ARCHITECTURE.md` and in the skills under `.claude/skills/`.

## Project

- **What it is:** a local dashboard, for its owner and the few people they add, over the `lead-hunter` Python tool. It shows collected student requests by post date, records the user's ratings and notes, edits what the tool searches for, runs the search on a schedule and follows each student through stages. It drafts replies for the user to copy; it never replies, messages or posts to a student or to a provider. Telegram messages go only to the team's group and to the owner.
- **Stack:** Next.js 15 App Router, React 19, TypeScript strict, Tailwind CSS v4, TanStack Query v5, i18next, `node:sqlite`, `yaml`, Vitest and Playwright.
- **Package manager:** pnpm. **Node:** see `.nvmrc`.
- **Architecture:** `docs/ARCHITECTURE.md`. Read it before a change that adds a folder, a route or a dependency.

## Commands

```bash
pnpm install
pnpm dev          # http://localhost:3010
pnpm typecheck && pnpm lint && pnpm i18n:check && pnpm rtl:check && pnpm test && pnpm build && node scripts/check-file-size.mjs
node scripts/format-changed.mjs  # Prettier on the files you touched (if the project uses Prettier)
pnpm test:e2e     # Playwright, on a build
```

A task is finished only when the check command passes, and it ends with the completion report described below. Say so plainly when something was skipped.

## How a feature is built

Every non-trivial feature follows the `feature-workflow` skill (Codex: `$feature-workflow`). In short:

1. Understand the architecture.
2. Find where the feature belongs.
3. Review the design system.
4. Plan, and **stop for approval**.
5. Build the components.
6. Connect the APIs.
7. Test every state.
8. Review types, performance and accessibility.
9. Present the change for approval. Do not commit unless asked.

After the user's review, apply the requested changes, then run `learn-from-review`.

## Rules

- **Reuse before you add.** Search for an existing function, hook or component before writing one. Two ways to do the same job is the most common review failure.
- **Layers.** Each folder has one job (see `docs/ARCHITECTURE.md`):
  - routes hold only a guard and a view;
  - views compose sections;
  - sections take data and `onXxx` callbacks;
  - data access lives in services and query hooks;
  - pure logic lives in helpers, with tests.
- **Size.**
  - Components: aim under 200 lines; split at 300.
  - Other modules: aim under 150; split at 250.
  - Functions: aim under 40; split at 60.

  `scripts/check-file-size.mjs` enforces the split points.

- **UI.** Use the design system first: this app's own pieces in `src/components/ui`. It is separate from `@rgeeb/ui` by the user's decision, so never import that package. Use the tokens in `src/app/globals.css`, never raw colours. Never add a UI library.
- **Server state.** TanStack Query only. Keys come from `src/lib/queryKeys.ts`, and mutations invalidate what they change.
- **Text.** every visible string through `t()`, with each key in both `ar.json` and `en.json`.
- **Direction.** logical CSS only (`ms/me/ps/pe/start/end`); numbers, codes and URLs inside `dir="ltr"`.
- **Types.** Use strict TypeScript, with no `any` and no `@ts-ignore` without a comment saying why. Types for API data live next to the service.
- **Tests.**
  - Unit tests: Vitest, next to the code.
  - Browser tests: Playwright in `e2e/`.
  - New logic gets a test that fails when the logic breaks.
- **Server or client.** Whoever sits at the machine is the owner and needs no sign-in. Others come through `pnpm share` with a personal link (`src/server/team.ts`). Views are client components that read `/api/*` through TanStack Query. Only `src/server` touches files. Every route goes through `handle` or, for settings, keys and deletion, `handleOwner` (`src/server/http.ts`).
- **Python owns the data.** `../src/db.py` creates and migrates the tables. This app writes only `status`, `stage_at`, `assignee`, `feedback` and `note` on a lead, the phrase lists in `../data/config.local.yaml` (never `../config.yaml`, which belongs to Git), one database copy a day in `../data/backups/`, `../data/settings.json`, `../data/tasks.json` and `../data/team.json`, everything after `collected_at` on a provider, and it deletes a contact when the user asks. The Telegram buttons (`../src/bot.py`) write the same lead columns as this app. A trigger in the database dates each stage in `lead_stages`, whoever writes it. New leads and the Telegram values in `../.env` go through `main.py` (`src/server/python.ts`).
- **Format.** Prettier. `node scripts/format-changed.mjs` checks only the files you touched, and `--write` fixes them. A legacy file you edit gets formatted whole. Leave files you did not touch alone.
- **Secrets.** Never commit `.env*`, tokens or credentials. Pass credentials through environment variables.
- **Git.** Ask before committing or pushing. Never skip hooks. Commit messages say what changed and why. No `Co-authored-by` trailer.

## Working safely

- **Branches and PRs.**
  - Never push straight to the main branch.
  - Each change gets its own branch, cut from the branch it will merge into: `feature/<short-name>`, `fix/<short-name>` or `chore/<short-name>`.
  - The branch reaches its target through a pull request that passes CI.
  - Never force-push a shared branch, and never rewrite pushed commits.
- **Protect work that is not yours.**
  - Run `git status` before you start and before you commit.
  - Uncommitted changes you did not make belong to the user or to another session. Never discard them: no `git checkout -- .`, `git restore`, `git reset --hard`, `git clean`, `git stash drop` or deleting files. Never stage them either. Stage your own files by name.
  - Ask before any command that deletes or rewrites something outside the task.
- **One agent per file.** When another agent or session works in this repo, split the work by file, and stay out of its files. If a file changed since you read it, read it again before you edit it, and never overwrite someone else's edit.
- **Check before you use.**
  - Before you write code with a library API, look the API up in Context7, for the version in `package.json`.
  - Before you call an endpoint, confirm its path, fields and error codes in the backend contract, or in the backend code.
  - Never guess a path or a shape. If it does not exist, say so.
- **Completion report.** End every task with one, however small. It covers:
  - what changed, and why;
  - the files, new, changed and deleted;
  - each command you ran, with its result;
  - the tests added, and the passing counts;
  - the risks, and what was not tested;
  - the follow-ups.

  If you skipped a check, say so.

- **Review lessons.** `docs/REVIEW_LESSONS.md` holds the rules the user taught in earlier reviews. Follow them like this file. Read them before planning a feature.
  - When the user reviews work and asks for changes, make the changes, then run the `learn-from-review` skill (Codex: `$learn-from-review`).
  - A lesson is saved only after the user confirms its wording.
- **Prompts.** The ready-made prompts for each workflow are in `docs/PROMPTS.md`.

## Where things are

- **Skills** for repeated jobs live in `.claude/skills/`; Codex reads a copy in `.agents/skills/`. They are `feature-workflow`, `analyze-architecture`, `add-endpoint`, `add-screen`, `ready-to-push` and `learn-from-review`.
- **Agents**, one role each, live in `.claude/agents/`; Codex reads a copy in `.codex/agents/`. They are `architect`, `code-reviewer`, `test-writer`, `performance-reviewer`, `i18n-rtl-auditor`, `refactor-splitter`, `api-contract-checker` and `review-learner`.
- **MCP servers** are set in `.mcp.json` for Claude Code and `.codex/config.toml` for Codex: Context7 for library docs, and Playwright for a real browser.

Edit skills and agents only in `.claude/`, then run `node scripts/sync-agents.mjs`. CI fails when the Codex copies are stale.
