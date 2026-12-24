---
name: add-endpoint
description: "Wires one backend endpoint into the frontend end to end (path, types, service, query key, data hook, error mapping, UI states, tests). Use it whenever a screen needs data from an API route the frontend does not call yet, or when an existing call changes shape."
---

# Add an endpoint

Each piece has one home, so the next person finds it where they expect it. The homes for this project are listed in `docs/ARCHITECTURE.md`, under "Data contracts" and "Folder map".

1. **Read the backend route**, in the backend code or its API docs: method, path, auth, body, response envelope, pagination and error codes. Do not guess a shape. If it is unclear, run the `api-contract-checker` agent.
2. **Path.** Add it to the project's endpoints file, if it has one. Otherwise put it next to the service.
3. **Types.** Add request and response types next to the service. Mark nullable fields as nullable.
4. **Service.** Add one function that calls the shared HTTP client. Put the unwrapping of the response envelope in a small exported `unwrapX` helper, so it can be tested.
5. **Query key.** Add it to the project's query-key file, under the feature's root key, so one invalidation clears the whole family.
6. **Hook.** Wrap the service in the data library's hook (for example `useQuery` and `useMutation`).
   - Reads use the project's cache and polling constants.
   - Writes invalidate, or update, every key they change.
   - Paged or filtered lists keep the previous data on screen while the next page loads.
7. **Errors.** Branch on the error code, not on the message text. Give each code the user can hit its own translated message.
8. **UI.** Components call the hook, never the service. Show loading, empty and error states, with a retry on error.
9. **Tests.**
   - Unit-test `unwrapX` with a real response, captured from the backend or taken from its schema.
   - Test any rule the UI applies to the data.
10. **Check.** Run the check command from `AGENTS.md`.
