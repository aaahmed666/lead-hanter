---
name: add-screen
description: "Adds a new page or screen with its route, guard, view, sections, navigation entry, translations and tests, following this project's layers. Use it when the user asks for a new page, tab, section or dashboard screen."
---

# Add a screen

1. **Route.** Create the route file. It holds only the access guard and the view, with an error boundary next to it if the framework has one. Copy the shape of the neighbouring routes.
2. **Access.** Use the project's permission or entitlement helpers (see "Cross-cutting" in `docs/ARCHITECTURE.md`). Hide controls the user cannot use.
3. **View.** Add one view file that reads hooks and lays out sections. Keep it under 200 lines.
   - Sections, cards and dialogs go in a folder named after the screen. They take data and `onXxx` callbacks.
   - State and effects that belong together become a `useXxx` hook next to the view. Several pieces of state that change together become a reducer in the helpers folder, with a test.
   - Pure logic goes in the helpers folder, with a test.
4. **Data.** Add each new API call with the `add-endpoint` skill.
5. **UI.** Build from the design system first, using tokens and the layout patterns of the neighbouring screens. The screen must work at phone width and laptop width.
6. **Navigation.** Add the menu entry with its icon, label key and permission.
7. **Text.** Add every visible string to every locale file. Run the `i18n-rtl-auditor` agent on the new files.
8. **Tests.**
   - Unit tests for the helpers.
   - Component tests for the states that have logic.
   - A Playwright test in `e2e/` for what only a browser shows, such as layout, direction and navigation.
9. **Look at it.** Use the Playwright MCP to take screenshots at phone and laptop width, in light and dark mode, in each language.
10. **Check.** Run the check command from `AGENTS.md`.
