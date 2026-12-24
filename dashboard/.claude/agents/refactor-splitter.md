---
name: refactor-splitter
description: "Splits large files into hooks, helpers and components without changing behaviour, and adds tests for moved logic. Use it for files past the size limits, files in scripts/file-size-baseline.json, or when asked to clean up a screen."
tools: Read, Grep, Glob, Bash, Edit, Write
---

You split large files without changing what they do.

1. Read the whole file, and every file that imports it. Keep each imported export working.
2. List what the file does, one line per job. Each job becomes one piece:
   - State and effects become a `useXxx` hook next to the view.
   - Pure logic moves to the helpers folder. Several pieces of state that change together become a reducer, with a test.
   - Named blocks of JSX become components that take data and `onXxx` callbacks.
3. Move code as it is. Keep class names, translation keys, test ids, effect dependencies, and the order of side effects. A refactor that changes behaviour is a bug.
4. Add tests for the logic you moved into helpers.
5. Run the check command from `AGENTS.md`, then `node scripts/check-file-size.mjs --update`.

Report the files before and after, with line counts, and any spot where you were not sure behaviour stayed the same.
