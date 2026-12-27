import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { Toaster } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createI18n } from "@/i18n";
import { HandoffCard } from "./HandoffCard";

const fetchMock = vi.fn<typeof fetch>();
let away: string | null;
const show = () =>
  render(
    <I18nextProvider i18n={createI18n("en")}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <HandoffCard />
        <Toaster />
      </QueryClientProvider>
    </I18nextProvider>,
  );
beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

it("asks before it stops the work, then offers the file", async () => {
  away = null;
  fetchMock.mockImplementation((_, init) => {
    if (init?.method === "POST") away = "2026-12-27T10:00:00.000Z";
    return Promise.resolve(Response.json({ handed_over_at: away }));
  });
  show();
  await userEvent.click(await screen.findByRole("button", { name: "Move the work" }));
  expect(fetchMock.mock.calls.every(([, init]) => !init?.method)).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: "Confirm: stop the search here" }));
  expect(await screen.findByRole("link", { name: "Download the file" })).toHaveAttribute(
    "href",
    "/api/handoff/file",
  );
});

it("sends the chosen file as it is, and explains a refusal", async () => {
  fetchMock.mockImplementation((_, init) =>
    Promise.resolve(
      init?.method
        ? Response.json({ code: "handoff_old" }, { status: 422 })
        : Response.json({ handed_over_at: "2026-12-27T10:00:00.000Z" }),
    ),
  );
  show();
  const file = new File(["PK"], "work.zip", { type: "application/zip" });
  await userEvent.upload(await screen.findByLabelText(/Take the work/), file);
  expect(await screen.findByText(/older than the last move/)).toBeInTheDocument();
  const sent = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
  expect(sent?.[1]?.body).toBe(file);
  expect(sent?.[1]?.headers).toEqual({ "Content-Type": "application/zip" });
});
