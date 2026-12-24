---
name: learn-from-review
description: "Turns the user's review comments into lasting project rules in docs/REVIEW_LESSONS.md, so every later feature follows them without being told again. Use it after making the changes a review asked for, whenever the user corrects how something was built ('change this', 'this is wrong', 'why did you', 'غيّر', 'مش كده', 'ليه عملت'), and whenever they say 'always', 'never', 'from now on', 'remember this', 'learn this', 'كل مرة', 'دايماً' or 'متعملش كده تاني'. Also use it to list, edit, promote or retire a lesson."
---

# Learn from review

Each review comment is a rule the agent did not know. Written down once, it stops the next feature from needing the same comment. The job is to turn one correction into a general rule that can be checked against a diff, to store it where every agent reads it, and to keep that list short and true.

`docs/REVIEW_LESSONS.md` is read in step 1 of `feature-workflow` and checked by `code-reviewer` on every diff. A lesson saved there changes how every later feature is built, so a wrong lesson does more harm than a missing one.

## When to run it

- After you have made the changes a review asked for. Fix first, then learn, so the examples come from real code.
- When the user states a standing rule: "always", "never", "from now on", "remember", "كل مرة", "دايماً".

Skip it for:

- a one-off content choice, such as the wording of one label or the colour of one chart;
- anything the user calls a one-off;
- a bug that a new test now covers, because the test already is the lesson.

## Steps

1. **Collect the requests.** Quote each review request in the user's words. Split a message that asks for several things into one request each.

2. **Find the rule behind each request.** Ask: what would have made me get this right the first time, on a different screen? Write that down.
   - The request: "the save button on the users dialog should be disabled while saving".
   - The rule: "Every button that starts a mutation is disabled while `isPending` and shows a spinner, because a double click sends the request twice."

   The rule is one or two sentences, written as an instruction, and can be checked by reading a diff. If you cannot generalise it without guessing, keep it narrow and say that it is narrow.

3. **Check that it is new.** Search `docs/REVIEW_LESSONS.md`, `AGENTS.md`, the project skill under `.claude/skills/` and the ESLint config for the rule's keywords (`grep -rni "<keyword>" AGENTS.md docs .claude eslint.config.*`).
   - **The rule exists and was broken.** Add no lesson. Add today's date and the source to that lesson's `Seen` line, which counts as a repeat (see "Promote"), and tell the user the rule was already there.
   - **The rule conflicts with another.** Show the user both, and ask which one wins. Then update or retire the one that lost.

4. **Confirm with the user before saving.** For each lesson, show its rule in one line together with its scope, and ask whether to save it as written, narrow it, or skip it. Save nothing without a yes.

   If the user has already given the exact wording ("learn this: …"), that counts as the yes. When you run as a subagent and cannot ask, return the lessons marked **proposed**, and let the caller ask.

5. **Write the lesson** in `docs/REVIEW_LESSONS.md`, in the format below, with the next free id.
   - "Do" is the code after the fix.
   - "Don't" is the code before the fix.
   - Cut both down to the lines that matter.

6. **Promote it if it repeats** (see "Promote").

7. **Sync the copies.** If you changed anything under `.claude/`, run `pnpm agents:sync` so Codex gets the same rule.

8. **Report.** List the lessons you added, updated, promoted, retired and skipped, each with its id.

## Lesson format

````markdown
### L-007 — Mutation buttons lock while pending

- **Date:** 2026-12-17 · **Source:** users dialog review · **Status:** active
- **Scope:** every button or form submit that calls a `useMutation`
- **Rule:** Disable the button while `mutation.isPending` and show a spinner in it.
- **Why:** A double click sends the request twice, so the record is created twice.
- **Do:**
  ```tsx
  <Button disabled={save.isPending} onClick={() => save.mutate(form)}>
    {save.isPending && <Loader2 className="animate-spin" />} {t("common.save")}
  </Button>
  ```
- **Don't:**
  ```tsx
  <Button onClick={() => save.mutate(form)}>{t("common.save")}</Button>
  ```
- **Seen:** 2026-12-17 (users dialog)
````

- **Scope** names where the rule applies, so that a reviewer knows when to check it. Name a kind of code ("all forms", "services", "tables", "public pages"), not a single file.
- **Status** is one of:
  - `active`: follow it;
  - `promoted → <where>`: it now lives in a stronger place;
  - `retired (<date>, <why>)`: it no longer applies.

## Promote

A lesson stays in `docs/REVIEW_LESSONS.md` until one of these signals appears. Then propose a move, and wait for the user to agree.

| Signal                                                                        | Move it to                                                                                                    | Why                                        |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| A tool can detect it, such as a banned import, a class name or a code pattern | an ESLint rule (`no-restricted-imports`, `no-restricted-syntax`) or a check script in `scripts/` that CI runs | CI blocks it, so nobody has to remember it |
| It was seen twice or more, and applies across the project                     | one short line in `AGENTS.md`                                                                                 | `AGENTS.md` is loaded in every session     |
| It is a series of steps for one kind of task                                  | the project skill, or the skill for that task (`add-screen`, `add-endpoint`)                                  | the steps are read when that task runs     |

After a move:

- set the lesson's status to `promoted → <where>`;
- cut the entry down to its title, rule and status, so the history stays;
- if the user later reverses a lesson, set it to `retired`. Do not delete it.

## Keep the file useful

- Keep it under about 60 active lessons. Merge near duplicates, and promote the oldest.
- Use no secrets, customer data or personal names in the examples.
- A lesson about one product's backend (an error code, an endpoint) belongs to that repo only. A lesson about how to build UI may also apply to the team's other repos. Ask the user whether to copy it there.
