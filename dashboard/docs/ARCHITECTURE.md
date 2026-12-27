# Architecture

```
browser -> src/app/(leads|search|today|pipeline|report)/page.tsx -> src/views -> src/services (TanStack Query) -> /api/*
/api/*  -> src/server -> ../data/leads.db (node:sqlite) and ../config.yaml (yaml, comments kept)
python main.py -> writes leads, contacts and query_runs, reads config.yaml and feedback
src/server/python.ts -> python main.py --add | --telegram | --alarm (JSON in, JSON out)
src/instrumentation.ts -> server/scheduler.ts, once a minute: starts a due search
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
| `POST /api/telegram`                             | `step`: `token`, `start` or `test`             | `bot`, `code`. Never the token                                                      | `telegram_*`                                                                          |
| `GET`, `POST`, `PATCH`, `DELETE /api/tasks`      | `title`, or `id` and `done`                    | today's tasks and the days before them                                              | 404 `task_not_found`, 422 `invalid_task`, `tasks_full`                                |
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
- `version` is a hash of `config.yaml`. A save against an older file is refused, so an edit made by hand is not lost.
- The scheduler lives in the server process: no search runs while the server or the machine is off. The time of the last one is in `../data/settings.json`, so a restart does not repeat it.
- `every_hours: 0` is nonstop: a search starts within a minute of the last one ending, and rests 30 minutes after one that failed. `main.py` exits with 1 when no search engine answered. A fixed phrase runs once an hour at most; university phrases take its place.
- The Telegram reader (`../src/telegram_reader.py`) reads the student groups the user joined, through Telegram's official API. The server keeps one alive once `../data/telegram.session` exists, and Python stops when the server does. Its client refuses every request that is not a read. Only requests for help are kept, without the writer's name.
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
