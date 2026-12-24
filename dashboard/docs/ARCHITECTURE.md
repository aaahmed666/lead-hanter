# Architecture

```
browser -> src/app/(leads|search|today|pipeline|report)/page.tsx -> src/views -> src/services (TanStack Query) -> /api/*
/api/*  -> src/server -> ../data/leads.db (node:sqlite) and ../config.yaml (yaml, comments kept)
python main.py -> writes leads, contacts and query_runs, reads config.yaml and feedback
src/server/python.ts -> python main.py --add | --telegram | --alarm (JSON in, JSON out)
src/instrumentation.ts -> server/scheduler.ts, once a minute: starts a due search; every ten minutes: collects requests from ../site
```

| Folder              | Job                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------- |
| `src/app`           | Routes, API routes, `globals.css` with the colour and type tokens                   |
| `src/views/*`       | One folder per screen: view, sections, skeleton                                     |
| `src/components/ui` | Shared pieces: `Button`, `ChoiceGroup`, `Skeleton`, `Message`, `ErrorMessage`       |
| `src/services`      | Query and mutation hooks                                                            |
| `src/lib`           | Pure helpers, tested. `arabic.ts` mirrors `../src/scoring.py`: change both together |
| `src/server`        | File access, input checks, the localhost-only guard                                 |

## API

| Call                                             | Request                                        | Response                                                                   | Errors                                                                                |
| ------------------------------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /api/leads`                                 | `kind`, `platform`, `view`, `age`, `q`, `page` | `LeadsPage`                                                                | `server_error`                                                                        |
| `PATCH /api/leads/:id`                           | `status`, `feedback`, `note` (any)             | `Lead`                                                                     | 404 `lead_not_found`, 422 `invalid_body`                                              |
| `GET /api/search-config`                         | none                                           | `SearchConfig` with stats per phrase                                       | 500 `config_invalid`                                                                  |
| `PUT /api/search-config`                         | `version`, `list`, `phrases`                   | `SearchConfig`                                                             | 409 `config_changed`, 422 `list_empty`, `invalid_phrase`                              |
| `POST /api/leads`                                | a post's text, link and platform               | the added lead                                                             | 422 `bad_link`, `text_needed`, `post_unavailable`; 500 `python_missing`, `add_failed` |
| `DELETE /api/leads/:id/contact`                  | none                                           | the lead without its contact                                               | 404 `lead_not_found`                                                                  |
| `GET /api/today`, `/api/pipeline`, `/api/report` | none; the report takes a period                | ranked leads, stages with reminders, counts per platform, group and phrase | `server_error`                                                                        |
| `GET`, `POST /api/search-run`                    | none                                           | the state of the search; `POST` starts one                                 | 409 `search_running`, 500 `python_missing`                                            |
| `GET`, `PUT /api/automation`                     | `auto_search`, `every_hours`                   | the settings, and which services are ready. Never a key                    | 422 `invalid_body`                                                                    |
| `POST /api/telegram`                             | `step`: `token`, `start` or `test`             | `bot`, `code`. Never the token                                             | `telegram_*`                                                                          |
| `POST /api/alarm`                                | none                                           | plays the CAPTCHA alarm for five seconds                                   | `alarm_failed`                                                                        |
| `POST /api/site-requests`                        | none                                           | `added`                                                                    | 502 `site_unreachable`                                                                |

Every route also answers 403 `not_local` to another host or origin.

## Choices

- Filters live in the address, so Back and refresh keep them.
- A post is shown through its platform's official embed page in a sandboxed iframe (`lib/embed.ts`), so the browser contacts that platform. Facebook groups, profiles and Snapchat have no embed; the saved text is shown.
- Reply drafts (`lib/replies.ts`) are fixed Arabic texts per intent. The app copies them and opens the post; the user sends.
- `intent` is `mention` when `is_request` in `../src/scoring.py` finds no request for help. The page hides those by default.
- A post with no known date never counts as recent.
- `version` is a hash of `config.yaml`. A save against an older file is refused, so an edit made by hand is not lost.
- The scheduler lives in the server process: no search runs while the server or the machine is off. The time of the last one is in `../data/settings.json`, so a restart does not repeat it.
- A request from the public site is saved here first, then deleted there: a failure repeats it (Python drops the copy) and never loses it. `SITE_URL` must be https, or this machine.
- A contact exists only when a student wrote it in the site's form with consent. It is kept in its own table and can be deleted alone. Contacts are never collected from posts.
- The CAPTCHA alarm (`../src/alarm.py`) only calls the user. The user solves the CAPTCHA.
- Language and theme are cookies, so the first HTML is already right.
