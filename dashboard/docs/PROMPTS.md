# Prompts

These short prompts start this project's workflows. The prompts can be in Arabic or English.

- **Skills.** In Claude Code, type `/name`, or just describe the job and Claude picks the matching skill. In Codex, type `$name`.
- **Agents.** In Claude Code, write "use the `code-reviewer` agent". In Codex, write "spawn `code-reviewer`".

| Job                        | Prompt                                                                                   | What runs                               |
| -------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------- |
| Learn the project          | `/analyze-architecture`: "Analyse the architecture and update docs/ARCHITECTURE.md."     | `analyze-architecture`, `architect`     |
| Plan only                  | "Plan <feature> with the architect agent. Don't write code."                             | `architect`                             |
| Build a feature            | "Implement <feature>. Follow feature-workflow, and stop after the plan for my approval." | `feature-workflow`                      |
| Add an API call            | `/add-endpoint`: "Wire GET /api/… into <screen>."                                        | `add-endpoint`, `api-contract-checker`  |
| Add a page                 | `/add-screen`: "Add a <name> page at /<path>."                                           | `add-screen`                            |
| Check the backend shapes   | "Check <service file> against the backend with api-contract-checker."                    | `api-contract-checker`                  |
| Review my changes          | "Review the current diff with code-reviewer, and with performance-reviewer for screens." | `code-reviewer`, `performance-reviewer` |
| After my review            | "Apply my comments below, then run /learn-from-review on them."                          | `learn-from-review`, `review-learner`   |
| Record a rule              | "/learn-from-review: from now on, <rule>."                                               | `learn-from-review`                     |
| Translations and direction | "Audit <folder> with i18n-rtl-auditor."                                                  | `i18n-rtl-auditor`                      |
| Tests                      | "Write tests for <file> with test-writer: every state."                                  | `test-writer`                           |
| Split a large file         | "Split <file> with refactor-splitter, with no change in behaviour."                      | `refactor-splitter`                     |
| Ready to commit            | `/ready-to-push`: "Then commit on feature/<name> and open a PR."                         | `ready-to-push`, `code-reviewer`        |

## Example, end to end

```text
1. Implement a users management dashboard with filtering, pagination and API integration.
   Follow feature-workflow and stop after the plan.
2. (read the plan) Approved. Reuse the existing table and filter components.
3. (review the result) The empty state needs a button to clear the filters, and the save button must
   lock while saving. Fix them, then /learn-from-review.
4. /ready-to-push, then commit on feature/users-dashboard and open a PR.
```

Every task ends with a completion report: what changed and why, the files, the commands that ran and their results, the tests, and the risks. If one is missing, ask for it.
