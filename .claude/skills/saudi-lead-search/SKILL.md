---
name: saudi-lead-search
description: Adding, testing or removing the search phrases that find Saudi students who need project help, or explaining why few requests or alerts arrive. Use for config.yaml search_queries, coverage_topics, "كلمات البحث", "جمل البحث", "مفيش تنبيهات".
---

# Search phrases for Saudi student requests

Phrases live in `lead-hunter/config.yaml` under `search_queries`. Never add a phrase without testing it.

## Test
Put one phrase per line in a text file, make sure no search is running (`pgrep -fl "Python main.py"`), then:

    cd lead-hunter && .venv/bin/python .claude/skills/saudi-lead-search/scripts/audit_phrases.py phrases.txt

Output is `[found, relevant, requests] status phrase`. Keep a phrase with relevant > 0. `failed` means the page did not answer: retry it, it is not a zero. Test 14 to 16 phrases a minute, in the visible browser. Headless runs bring up a CAPTCHA; the user solves those, never Claude.

## What works (measured 24 Dec 2026, last-month filter)
- One quoted topic plus loose words: `site:x.com "مشروع التخرج" تكفون`.
- Two quoted parts return zero almost every time: `"مشروع تخرج" "ابي احد"`.
- Without quotes the engine matches only "ابي احد" and returns unrelated posts.
- `df=w` (week) is too narrow. `df=m` (month) is used for fixed phrases, `df=y` for university phrases.
- `site:t.me` returned zero for all 9 phrases tried with the month filter. Read Telegram inside the groups instead (skill `student-groups`).
- Reddit returns almost nothing for Saudi students. LinkedIn often fails on DuckDuckGo.

## What to expect
A returned result is not a request. 85 phrases gave no genuine new Saudi request that day. The strongest saved ones came from reading groups by hand. Say this plainly; do not promise that more phrases bring more requests.

## Alerts
Sent only when all hold: a real request (not `mention`), score 7 or more, Saudi or unknown country, status new, collected within 30 days.
