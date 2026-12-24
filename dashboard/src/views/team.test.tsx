import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createI18n } from "@/i18n";
import { ViewerProvider } from "@/providers/ViewerProvider";
import { makeLead } from "@/test/fixtures";
import type { Viewer } from "@/types";
import { JoinView } from "./join/JoinView";
import { LeadCard } from "./leads/LeadCard";
import { SearchView } from "./search/SearchView";
import { TeamCard } from "./search/TeamCard";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const SARA: Viewer = { name: "Sara", owner: false, team: true };
const OWNER: Viewer = { name: "owner", owner: true, team: true };
const fetchMock = vi.fn<typeof fetch>();
const reply = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }));
const show = (ui: ReactNode, viewer: Viewer = OWNER) =>
  render(
    <I18nextProvider i18n={createI18n("en")}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ViewerProvider viewer={viewer}>{ui}</ViewerProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
const sent = () =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method)
    .map(([url, init]) => [url, init?.method, JSON.parse(String(init?.body))]);

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  history.replaceState(null, "", "/");
});

it("takes a free request", async () => {
  fetchMock.mockImplementation(() => reply({}));
  show(<LeadCard lead={makeLead()} matcher={null} />, SARA);
  await userEvent.click(screen.getByRole("button", { name: "I will answer" }));
  expect(sent()).toEqual([["/api/leads/x-1", "PATCH", { claim: true }]]);
});

it("locks the stages of a request someone else took, and lets only the owner free it", () => {
  const lead = makeLead({ assignee: "owner", contact: "0550000000" });
  const { unmount } = show(<LeadCard lead={lead} matcher={null} />, SARA);
  expect(screen.getByText("Answering: The owner")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Replied" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Leave it to others" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  unmount();
  show(<LeadCard lead={makeLead({ assignee: "Sara" })} matcher={null} />);
  expect(screen.getByRole("button", { name: "Replied" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Leave it to others" })).toBeEnabled();
});

it("says nothing about people to someone who works alone", () => {
  show(<LeadCard lead={makeLead()} matcher={null} />, { ...OWNER, team: false });
  expect(screen.queryByRole("button", { name: "I will answer" })).not.toBeInTheDocument();
});

it("keeps the settings away from a member", () => {
  fetchMock.mockReturnValue(new Promise(() => {}));
  show(<SearchView />, SARA);
  expect(screen.getByText(/Only the owner can change/)).toBeInTheDocument();
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/search-run"]);
});

it("adds a person, copies their link, and asks twice before stopping them", async () => {
  const link = "https://a.trycloudflare.com/#key";
  fetchMock.mockImplementation((_, init) =>
    reply({ members: init?.method === "POST" ? [{ name: "Sara", link }] : [] }),
  );
  const user = userEvent.setup();
  show(<TeamCard />);
  await user.click(await screen.findByRole("button", { name: "Add person" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Use letters and numbers");
  await user.type(screen.getByLabelText("Name of the person"), "Sara{Enter}");
  await user.click(await screen.findByRole("button", { name: "Copy link" }));
  expect(await navigator.clipboard.readText()).toBe(link);
  await user.click(screen.getByRole("button", { name: "Stop" }));
  expect(sent()).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Confirm stop" }));
  await waitFor(() => expect(screen.queryByText("Sara")).not.toBeInTheDocument());
  expect(sent()).toEqual([
    ["/api/team", "POST", { name: "Sara" }],
    ["/api/team", "DELETE", { name: "Sara" }],
  ]);
});

it("opens with the key in the link, and takes it out of the address", async () => {
  fetchMock.mockImplementation(() => reply({ joined: true }));
  history.replaceState(null, "", "/today#secret");
  show(<JoinView />);
  await waitFor(() => expect(location.href).toMatch(/\/today$/));
  expect(sent()).toEqual([["/api/session", "POST", { key: "secret" }]]);
});

it("explains a missing link and one that ended", async () => {
  const { unmount } = show(<JoinView />);
  expect(screen.getByText("Open the personal link the owner sent you.")).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
  unmount();
  fetchMock.mockImplementation(() => reply({ code: "link_ended" }, 401));
  history.replaceState(null, "", "/#old");
  show(<JoinView />);
  expect(await screen.findByRole("alert")).toHaveTextContent("This link no longer works");
});
