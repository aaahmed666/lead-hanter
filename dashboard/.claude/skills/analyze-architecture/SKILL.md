---
name: analyze-architecture
description: "Maps how this project is built and writes it to docs/ARCHITECTURE.md, then fills the TODO sections of AGENTS.md. Use it right after installing the agent kit, when docs/ARCHITECTURE.md is missing or stale, when the user asks to analyse, explain or document the architecture, or before a large change in an unfamiliar area."
---

# Analyze the architecture

The goal is a document a new engineer, or an agent, can read in five minutes and then put new code in the right place. Describe what the code does today, not what it should do. Every claim must come from a file you opened.

## Read

1. `package.json` (scripts and dependencies), the lockfile type, `.nvmrc`, `tsconfig*.json`, the lint config and the test configs.
2. The framework config, for example `next.config.*`, `vite.config.*`, routes and middleware. Note rewrites, proxies and env variables.
3. The source tree, two or three levels deep. For each top-level folder, open three typical files.
4. One complete feature, from route to test. Follow it through every layer.
5. The data layer: the HTTP client, auth, error handling, query keys, caching and real-time features.
6. UI: the design system or UI kit, theme tokens, layout shell, i18n setup and direction handling.
7. Tests and CI: what runs, where and how. Read `.github/workflows/`.
8. Measure file sizes (`find src -name '*.tsx' | xargs wc -l | sort -n | tail`), and note the largest files.

## Write `docs/ARCHITECTURE.md`

Use this outline, with real paths and names:

```
# Architecture
## Overview            — what the app does, who uses it, how it is deployed
## Stack               — framework, language, styling, data, i18n, tests, with versions
## Folder map          — tree with one line per folder: its job and what never goes there
## Request flow        — browser → route → view → hook → service → HTTP client → API (proxies, auth, errors)
## State               — server state, client state, URL state, storage
## UI                  — design system, tokens, shell, responsive rules, direction
## Data contracts      — where API types live, envelopes, error codes, pagination
## Cross-cutting       — auth, permissions, feature flags, real time, analytics
## Testing             — unit / component / browser, where each lives, how to run
## Build and deploy    — commands, env vars, Docker, CI
## Conventions         — naming, file size, imports, translations, commits
## Hot spots           — the largest or most tangled files, and known debt
## Adding a feature    — the exact folders and files a typical new screen touches
```

Keep it under about 300 lines. Link to code paths instead of pasting code.

## Update `AGENTS.md`

Replace each `TODO` in `AGENTS.md` with the real answer, in one or two lines, and delete rules that do not apply. Keep `AGENTS.md` short. Detail belongs in `docs/ARCHITECTURE.md`.

## Finish

Show the user the outline with one line per section, and the AGENTS.md lines you changed. List anything you could not determine as questions.
