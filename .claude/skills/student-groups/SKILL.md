---
name: student-groups
description: Finding, joining or reading Saudi student groups on Telegram, Facebook and X communities, and picking the time of year to reach students. Use for "جروبات", "قروبات", joining groups, or university term and exam dates.
---

# Saudi student groups

Joining and reading are done in the user's Chrome, when they ask or in the daily run below. The lead-hunter tool itself never joins, messages or comments, and Claude never posts in a group.

## Rules
- Do not agree to a rule that is untrue for us. The KSU community on X accepts only KSU students, so it was not joined. X communities can be read without joining, and each one asks to agree to its rules, so the user must say yes first.
- Skip women-only groups, groups of service sellers, and "جامعة الملك سلمان الدولية" (it is in Sinai, Egypt).
- On Telegram, "members" is a group and "subscribers" is a channel. Many channels named after a university are ads.
- Telegram stopped accepting joins after 5 in a row on 24 Dec 2026. Join about 5 a day; if JOIN does nothing, stop until the next day.
- Never save names, accounts or phone numbers of group members.

## Daily run: 5 new groups
The user asked for this on 28 Dec 2026. Five in total, not per platform, because new accounts that join many groups get limited.
1. Read `lead-hunter/data/groups.md`. If five were already added today, stop.
2. Telegram 2, Facebook 2 (as the company page), and 1 from X, Reddit or Discord in turn. If a platform has nothing suitable, take it from another, but never more than 5 on Telegram. LinkedIn is search only. TikTok, Snapchat, Instagram, Threads and YouTube have no groups to join.
3. Take only groups that are Saudi, for students, and active this month. Read the rules first.
4. Join only where one press is enough. When a page asks to agree to rules, answer questions or solve a CAPTCHA, do not go on: add a task for the user with the group's name, link and rules in short (`POST localhost:3010/api/tasks {"title": "..."}`, 200 characters at most), and record it as waiting. Join it later only after their yes.
5. If a platform refuses or warns, stop on it for the day and say so.
6. Switch Facebook back to the personal profile and close the tabs you opened.
7. Record the result with the date in `data/groups.md`, then mark the card done: `PATCH localhost:3010/api/tasks {"id": "join-groups", "done": true}`. If fewer than five were joined, leave it open and say why.

## Joined and waiting
The list is in `lead-hunter/data/groups.md`, which git ignores. Update it after joining.

## Method
- Telegram Web: type the username in search, open the first result, press JOIN, check that the message box replaced the button.
- Facebook: `facebook.com/search/groups/?q=...`, join with the button whose label names the group, confirm it turned to "زيارة".
- Telegram Web's main search box searches the messages of every joined group at once; the Messages list comes after the group results. This found real requests that no search engine showed.
- Useful words: ابي احد، مشروع تخرج، استبيان، تحليل، رسالة.

## Term dates 1448 (2026-2027)
- Most universities: finals to about 7 Jan 2027, break to 16 Jan, term 2 on Sunday 17 Jan.
- KSU (official): finals 13 Dec to 2 Jan, break from 3 Jan, term 2 on 10 Jan.
- Prince Sultan University (official): already in term 2 since 13 Dec 2026.
Check the university's own calendar page; blogs gave conflicting dates.
