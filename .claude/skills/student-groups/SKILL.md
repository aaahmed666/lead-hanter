---
name: student-groups
description: Finding, joining or reading Saudi student groups on Telegram, Facebook and X communities, and picking the time of year to reach students. Use for "جروبات", "قروبات", joining groups, or university term and exam dates.
---

# Saudi student groups

Joining and reading are done in the user's Chrome, when they ask or in the daily run below. The lead-hunter tool joins only public Telegram groups, and never messages or comments. Claude never posts in a group.

## Rules
- Do not agree to a rule that is untrue for us. The KSU community on X accepts only KSU students, so it was not joined. X communities can be read without joining.
- Skip women-only groups, groups of service sellers, and "جامعة الملك سلمان الدولية" (it is in Sinai, Egypt).
- On Telegram, "members" is a group and "subscribers" is a channel. Many channels named after a university are ads.
- Telegram stopped accepting joins after 5 in a row on 24 Dec 2026. Join about 5 a day; if JOIN does nothing, stop until the next day.
- Never save names, accounts or phone numbers of group members.

## Telegram joins by itself
`src/groups.py` runs inside the reader (`main.py --listen`), so it works whenever the dashboard is on, with no one signed in to Claude. The user asked for it on 28 Dec 2026.
- Five a day, 90 minutes apart, 10:00 to 20:00 Saudi time. Settings: `group_joiner` in `config.yaml`; `per_day: 0` turns it off. If Telegram refuses, it stops until the next day. Do not raise the number.
- It takes public groups named after a Saudi university, with 300 members or more and a message in the last week. It never writes, asks an admin, or answers a verification bot.
- What it joined, and what it left and why, is in the `groups` table of `data/leads.db`. The evening summary names the new ones.
- Telegram groups joined by hand must be added to that table, so the day's count stays right.

## Daily run in Chrome: Facebook and X
These have no official way to join from code, so Claude does it in the user's Chrome.
1. Read `lead-hunter/data/groups.md`. If today's run is already recorded, stop.
2. Facebook 3 (as the company page) and X communities 2 (company account).
3. Take only groups that are Saudi, for students, and active this month. Read the rules first.
4. The user agreed on 28 Dec 2026 that Claude accepts the rules of the groups it joins on Facebook, Telegram and X. This covers a group's own rules only. Leave the group when the rules say something untrue about us (students of that university only), ask for personal data or money, or need a CAPTCHA. Answer a group's questions only when the true answer is known; never say we are students.
5. If a platform refuses or warns, stop on it for the day and say so.
6. Switch Facebook back to the personal profile and close the tabs you opened.
7. Record the result with the date in `data/groups.md`, with any rule against adverts.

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
