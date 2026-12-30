# Architecture

```
browser -> src/app/(leads|search|today|pipeline|report)/page.tsx -> src/views -> src/services (TanStack Query) -> /api/*
/api/*  -> src/server -> ../data/leads.db (node:sqlite) and ../config.yaml with ../data/config.local.yaml on top
python main.py -> writes leads, contacts and query_runs, reads the same two settings files and feedback
src/server/python.ts -> python main.py --add | --telegram | --alarm (JSON in, JSON out)
src/instrumentation.ts -> server/scheduler.ts, once a minute: starts a due search, the daily jobs, and keeps
                          `main.py --listen` and `main.py --bot` running (server/worker.ts)
```

| Folder              | Job                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------- |
| `src/app`           | Routes, API routes, `globals.css` with the colour and type tokens                   |
| `src/views/*`       | One folder per screen: view, sections, skeleton                                     |
| `src/components/ui` | Shared pieces: `Button`, `ChoiceGroup`, `Skeleton`, `Message`, `ErrorMessage`       |
| `src/services`      | Query and mutation hooks                                                            |
| `src/lib`           | Pure helpers, tested. `arabic.ts` mirrors `../src/scoring.py`: change both together |
| `src/server`        | File access, input checks, who may do what (`team.ts`)                              |

## API

| Call                                             | Request                                        | Response                                                                            | Errors                                                                                |
| ------------------------------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /api/leads`                                 | `kind`, `platform`, `view`, `age`, `q`, `page` | `LeadsPage`                                                                         | `server_error`                                                                        |
| `PATCH /api/leads/:id`                           | `status`, `feedback`, `note` (any)             | `Lead`                                                                              | 404 `lead_not_found`, 422 `invalid_body`                                              |
| `GET /api/search-config`                         | none                                           | `SearchConfig` with stats per phrase                                                | 500 `config_invalid`                                                                  |
| `PUT /api/search-config`                         | `version`, `list`, `phrases`                   | `SearchConfig`                                                                      | 409 `config_changed`, 422 `list_empty`, `invalid_phrase`                              |
| `POST /api/leads`                                | a post's text, link and platform               | the added lead                                                                      | 422 `bad_link`, `text_needed`, `post_unavailable`; 500 `python_missing`, `add_failed` |
| `DELETE /api/leads/:id/contact`                  | none                                           | the lead without its contact                                                        | 404 `lead_not_found`                                                                  |
| `GET /api/today`, `/api/pipeline`, `/api/report` | none; the report takes a period                | ranked leads, stages with reminders, counts per platform, group and phrase          | `server_error`                                                                        |
| `GET`, `POST /api/search-run`                    | none                                           | the state of the search; `POST` starts one                                          | 409 `search_running`, 500 `python_missing`                                            |
| `GET`, `PUT /api/automation`                     | `auto_search`, `every_hours`                   | the settings, and which services are ready. Never a key                             | 422 `invalid_body`                                                                    |
| `POST /api/telegram`                             | `step`: `token`, `start`, `test`, `summary` or `asks`    | `bot`, `code`. Never the token                                                      | `telegram_*`                                                                          |
| `GET`, `POST`, `PATCH`, `DELETE /api/tasks`      | `title`, or `id` and `done`                    | today's tasks and the days before them                                              | 404 `task_not_found`, 422 `invalid_task`, `tasks_full`                                |
| `GET`, `PATCH /api/prices` | `id` and `action`: `asked`, `reminded`, `quoted`, `closed`, `reopened` | `PricesPage`: price per task, who to ask today, who has not answered | 404 `provider_not_found`, 409 `provider_taken`, 422 `invalid_price` |
| `POST /api/alarm`                                | none                                           | plays the CAPTCHA alarm for five seconds                                            | `alarm_failed`                                                                        |
| `GET`, `POST`, `DELETE /api/team`                | `name`                                         | the members with their links; `POST` adds one or changes the link                   | 422 `invalid_name`, `team_full`                                                       |
| `GET`, `POST`, `PUT`, `DELETE /api/handoff`      | none; `PUT` takes the zip as its body          | whether the work moved away; `POST` gives it, `PUT` takes it, `DELETE` resumes here | 422 `handoff_invalid`, `handoff_old`; 409 `handoff_active`, `search_running`          |
| `GET /api/handoff/file`                          | none                                           | the zip to carry to the other machine                                               | 404 `handoff_missing`                                                                 |
| `POST /api/session`                              | `key`, from a personal link                    | sets the session cookie                                                             | 401 `link_ended`, 429 `too_many_tries`                                                |

Every route also answers 401 `signed_out` to someone from outside without a session, and 403 `wrong_origin` to another site's page. `PUT` on settings and phrases, `/api/telegram`, `/api/alarm`, `/api/team` and deleting a contact answer 403 `owner_only` to a member. `PATCH /api/leads/:id` also takes `claim`, and answers 409 `lead_taken` when someone else has the student.

## Choices

- Filters live in the address, so Back and refresh keep them.
- A post is shown through its platform's official embed page in a sandboxed iframe (`lib/embed.ts`), so the browser contacts that platform. Facebook groups, profiles and Snapchat have no embed; the saved text is shown.
- Reply drafts (`lib/replies.ts`) are fixed Arabic texts per intent. The app copies them and opens the post; the user sends.
- `intent` is `mention` when `is_request` in `../src/scoring.py` finds no request for help. The page hides those by default.
- A post with no known date never counts as recent.
- `config.yaml` is the default and is never written, so `git pull` does not meet local edits. A saved list goes to `../data/config.local.yaml` as what was added and removed, so phrases of a later update still arrive. `server/localConfig.ts` and `../src/local_config.py` share the format. `python main.py --split-config` moves edits an older version wrote in `config.yaml`.
- `version` is a hash of both files. A save against an older one is refused, so an edit made by hand is not lost.
- `server/backup.ts` copies the database once a day to `../data/backups/` and keeps 14. They are on the same disk.
- A student who wrote back on Telegram is listed first on `/pipeline` until the team answers or records a stage (`isWaitingForUs`), and is not counted as silent.
- The report reads `lead_stages`, the first date of each stage, so a student who refused later still counts as contacted. Going back a stage is a correction and removes the later ones.
- A lead's id comes from its text and its writer (or the post, when the writer is unknown), so two students with the same words are two leads and one student in five groups is one.
- The scheduler lives in the server process: no search runs while the server or the machine is off. The time of the last one is in `../data/settings.json`, so a restart does not repeat it.
- `every_hours: 0` is nonstop: a search starts within a minute of the last one ending, and rests 30 minutes after one that failed. `main.py` exits with 1 when no search engine answered. A fixed phrase runs once an hour at most; university phrases take its place.
- The Telegram reader (`../src/telegram_reader.py`) reads the student groups the user joined, through Telegram's official API. The server keeps one alive once `../data/telegram.session` exists, and Python stops when the server does. Its client refuses every request that is not a read, except joining a group. Only requests for help are kept, without the writer's name.
- The same process joins public Saudi student groups by itself (`../src/groups.py`, settings `group_joiner`): five a day, apart, and none until the next day if Telegram refuses. `join_group` is the only request that changes anything; every other one that does not read is refused. The evening summary names the new groups.
- Telegram cards (`../src/cards.py`): each strong request is one message with a draft and three buttons. `../src/bot.py` records the press, takes a reply to a card as a note, and tells the group when a student writes to the bot. It never answers a student. Only the team's chat can press. The draft texts are in `lib/replyDrafts.json`, read by both sides.
- Notes from Telegram also go to `../data/lessons.md`, which the `saudi-lead-search` skill reads before changing phrases or scores.
- The daily summary (`lib/summary.ts`, 21:00 Saudi time) goes to the group with up to ten waiting requests that were never sent as cards.
- Providers are ads the search already finds, plus `provider_queries` once a day (`../src/providers.py`). One row per advertiser, without a number. `/prices` prepares the message; a person sends it. Ten a day at most, and one reminder. On Telegram only as many go as `telegram_sender.per_day` leaves; the rest wait for another day. `server/dailyJobs.ts` also puts the day's messages in the team's group at 10:00 Saudi time, with buttons for sent and unsuitable; a reply to that card is kept as the provider's note. Those written to stay listed on `/prices`.
- `../run/keep-alive.mjs` checks the pages and the outside link every minute from another process, and starts again what stopped or no longer answers.
- Each day of `/tasks` starts from the plan in `lib/dailyPlan.ts`, by Saudi time, and is kept in `../data/tasks.json`. The last task done closes it. Tasks people added and did not finish move to the next day.
- A contact exists only when a student gave it with consent. It is kept in its own table and can be deleted alone. Contacts are never collected from posts.
- The CAPTCHA alarm (`../src/alarm.py`) only calls the user. The user solves the CAPTCHA.
- The owner is whoever opens the dashboard at this machine: a local host name, without the headers Cloudflare adds. Everyone else needs a personal link.
- `pnpm share` opens a free Cloudflare tunnel and writes its address to `../data/share.json` while it runs. A link is that address, then `#` and the member's key: browsers send no part after `#`, so the key is in no log. It is traded for a cookie of 14 days, signed with the same key, so changing the link or removing the person ends every session of theirs.
- Refusals (401, 403, 429), entries and owner changes are noted in `../logs/security.log` (`server/audit.ts`): who, which call and the result. Never a key, an address or what was sent.
- The content security policy is in `next.config.mjs`. A new embed in `lib/embed.ts` needs its host in `FRAMES` there.
- Keys stay readable in `../data/team.json` (mode 600), because the address changes at each start and the links are copied again.
- A request belongs to one person at a time. The first to record a stage takes it, inside a write lock.
- Language and theme are cookies, so the first HTML is already right.
