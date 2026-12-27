---
name: lead-hunter-ops
description: Running, changing, testing or pushing the lead-hunter tool and its dashboard, including the search timer, the share link and Telegram alerts. Use before restarting the dashboard, editing its code, or pushing to GitHub.
---

# Running lead-hunter

- Dashboard code rules: `lead-hunter/dashboard/AGENTS.md`. Do not use `@rgeeb/ui`. No login: people get personal links.
- Node: `export PATH=~/.nvm/versions/node/v22.17.0/bin:$PATH`. Python: `lead-hunter/.venv`.
- Dashboard: `pnpm build && pnpm start` in `lead-hunter/dashboard`, port 3010. The share link is a tunnel to that port and survives a dashboard restart.
- Timer choices are `SEARCH_EVERY_HOURS` in `dashboard/src/lib/constants.ts`; 0 means nonstop. The chosen value is in `lead-hunter/data/settings.json`. `config.yaml` is read again on every search.
- Before a build or a phrase test, set the timer off and wait for the running `main.py` by its process id. `pgrep -f "main.py"` inside a waiting loop finds the loop itself and never ends.

## Telegram group reader
- `src/telegram_reader.py` reads every joined group whose title matches `telegram_reader.group_words` in `config.yaml`, and alerts at once. It never reads private chats and its client refuses any request that is not a read. Keep it that way.
- The user signs in alone, in a terminal: `.venv/bin/python main.py --telegram-login`. Never ask for or type the code, `api_hash` or password.
- The dashboard server starts it, restarts it after a minute, and shows its state on the search page. `data/telegram.session` opens the user's account: never read, copy or push it.

## Two machines
- One machine works at a time. The search page moves the work with a file (`src/handoff.py`, `dashboard/src/server/handoff.ts`); keys, team links and the Telegram session never go in it.
- `run/launch.mjs` starts everything on a Mac or Windows (`start-*`, `share-*` files).

## Checks, run together
`pytest -q`; in the dashboard: `npx vitest run`, `pnpm typecheck`, `pnpm lint`, `pnpm i18n:check`, `pnpm size:check`, `npx playwright test --workers=3` (more at once times out on this Mac). `node run/smoke.mjs` runs the real app from a clean clone, never in the folder with the real data.

## Pushing
The GitHub repo is public. Push only when the user asks. First search the diff for phone numbers, emails, tokens and student data; those stay in `.env` and `data/`, which git ignores.

## The tool never
Sends messages or comments, signs in to a platform, solves a CAPTCHA, joins groups, or collects phones, emails or accounts.
