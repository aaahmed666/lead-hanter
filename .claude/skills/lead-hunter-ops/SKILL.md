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
- `src/telegram_reader.py` reads every joined group whose title matches `telegram_reader.group_words` in `config.yaml`, and alerts at once. It reads no private chat except with the people we wrote to by the send button, and its client refuses any request that is not a read, except joining a public group and `send_private` (one person, after a press on the send button). Keep it that way.
- `src/groups.py`, in the same process, joins five public student groups a day by itself. See the `student-groups` skill.
- The user signs in alone, in a terminal: `.venv/bin/python main.py --telegram-login`. Never ask for or type the code, `api_hash` or password.
- The dashboard server starts it, restarts it after a minute, and shows its state on the search page. `data/telegram.session` opens the user's account: never read, copy or push it.

## Telegram bot
- Every platform has its own icon in the card title (`LOOKS` in `src/cards.py`); provider cards have 💰. A new platform needs its line there.
- `src/bot.py` (`main.py --bot`, kept running by the dashboard) takes the buttons under each request, notes written as a reply to a card, and messages students send to the bot. It alerts the group and never answers by itself: a person presses the send button.
- Send button (user, 29 Dec 2026): «📨 ابعت» sends exactly the text shown in the card, once, to one person. For a Telegram group request or advertiser, `src/outbox.py` in the reader sends it from the account signed in on this machine (the owner's personal one); who wrote to the bot is answered by the bot. X opens its reply box with the text ready; other platforms are copy only. Limits: `telegram_sender` in `config.yaml`; do not raise them. The first message to anyone always needs a press.
- Follow-up (user, 29 Dec 2026): when a student we wrote to with the button answers in private, `src/talks.py` answers from three ready texts in `replyDrafts.json` (services, questions about the need, details received), each once. Price, any other question, files, phone numbers or "who are you" wait for the team, and the group gets the conversation. A message written by hand stops the automatic answers; «⏹ وقف المتابعة» ends it. Words are under `followup` in `config.yaml`; what matches nothing must wait, never guess.
- Answering a card with «رد: text» or «عرض: 200 ريال خلال 3 أيام» changes the suggested text without sending. No price is ever invented.
- Telegram allows one listener per bot: never run a second `--bot` or call `getUpdates` while the dashboard runs.
- Daily summary at 21:00 Saudi time, or from the button on the search page.
- Provider cards at 10:00 Saudi time, or from the button on the search page: a ready price question per advertiser, to the team's group only. After sending it by hand, press «بعتله»; paste the answer as a reply to the card. The card then shows the whole conversation (`src/provider_talk.py`): the ad, its link, what we wrote and what they answered. A reply that starts with «رديت:» is recorded as ours.
- The question asks as any customer does, without the company's name, and goes only from the user's personal accounts, never a company one (user, 28 Dec 2026). Check the active account before every send. Its text is in `dashboard/src/lib/askTexts.json`, read by both sides.

## Staying on
- `autostart-mac.command` installs a login item that runs `run/keep-alive.mjs`: it checks the pages and the link every minute, starts again what stopped or froze (a freeze takes about three minutes), and sends the owner the new links. `autostart-mac.command off` removes it. Log: `logs/keep-alive.log`.
- With it on, do not start the dashboard by hand. To load new code: build, then `launchctl kickstart -k gui/$(id -u)/com.lead-hunter.keep-alive`.

## Prices
- `/prices`: advertisers found by the search, a ready message, and the price per task. «من راسلناهم» lists who was written to, when, and what they answered. The person sends. Never automate it: WhatsApp needs consent first, and Telegram limits accounts that write to strangers.

## Two machines
- One machine works at a time. The search page moves the work with a file (`src/handoff.py`, `dashboard/src/server/handoff.ts`); keys, team links and the Telegram session never go in it.
- `run/launch.mjs` starts everything on a Mac or Windows (`start-*`, `share-*` files).

## Checks, run together
`pytest -q`; in the dashboard: `npx vitest run`, `pnpm typecheck`, `pnpm lint`, `pnpm i18n:check`, `pnpm size:check`, `npx playwright test --workers=3` (more at once times out on this Mac). `node run/smoke.mjs` runs the real app from a clean clone, never in the folder with the real data.

## Pushing
The GitHub repo is public. Push only when the user asks. First search the diff for phone numbers, emails, tokens and student data; those stay in `.env` and `data/`, which git ignores.

## The tool never
Sends a message without a press on the button, comments, writes in a group, signs in to a platform, solves a CAPTCHA, joins groups, or collects phones, emails or accounts.
