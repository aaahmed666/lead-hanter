---
name: ready-to-push
description: "The full gate before committing, pushing or opening a pull request (review, checks, build, browser tests, size limits, agent-file sync, commit rules). Use it when the user says commit, push, PR or ship, or asks whether the work is ready."
---

# Ready to push

Go through the list, and stop to fix at the first failure.

1. **Look first.** Run `git status`. Know which changes are yours. Leave anything you did not write (another session, the user) unstaged and untouched.
2. **Review.** Run the `code-reviewer` agent on the diff and fix its real findings. For a large UI change, also run `performance-reviewer`.
3. **Checks.** Run the check command from `AGENTS.md`. It includes the typecheck, lint, tests, the size check and the build.
4. **Browser.** Run `test:e2e`. The first time on a machine, run `npx playwright install chromium` first.
5. **Agent files.** If anything under `.claude/` changed, run `node scripts/sync-agents.mjs` and stage the regenerated `.agents/` and `.codex/agents/` files.
6. **Format.** Run `node scripts/format-changed.mjs`, if the project uses Prettier. If it fails, run it again with `--write`, and stage the files again.
7. **Size baseline.** If you shrank a file listed in `scripts/file-size-baseline.json`, run `node scripts/check-file-size.mjs --update`.
8. **Lessons.** If this change came from review comments, run the `learn-from-review` skill now, so the lesson ships in the same pull request.
9. **Branch and PR.**
   - Never push straight to the main branch. Work on a branch named `feature/<short-name>`, `fix/<short-name>` or `chore/<short-name>`, cut from the branch it will merge into.
   - Push the branch, and open a pull request (`gh pr create --base <target>`). Write what changed, why, and how it was tested. CI must pass before the merge.
   - Never force-push a shared branch, and never rewrite pushed commits.
10. **Git.**
   - Stage files by name. Do not use `git add -A` or `git add .` while the tree has work that is not yours. Stage only this change. Never stage `.env*`, build output, `playwright-report` or `test-results`.
   - The message says what changed and why, following the commit rules in `AGENTS.md`.
   - Ask before committing or pushing, and confirm the branch and the PR target.
   - Never use `--no-verify`.
11. **Report.** Say what ran and what passed, with the test counts, and say plainly if anything was skipped.
