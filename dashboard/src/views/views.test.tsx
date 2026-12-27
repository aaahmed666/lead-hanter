import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { toast, Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryText } from "@/components/QueryText";
import { SearchNow } from "@/components/SearchNow";
import { createI18n } from "@/i18n";
import { makeLead } from "@/test/fixtures";
import type { Automation, SearchConfig } from "@/types";
import { LeadCard } from "./leads/LeadCard";
import { SearchView } from "./search/SearchView";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const fetchMock = vi.fn<typeof fetch>();
const reply = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }));
const show = (ui: ReactNode) =>
  render(
    <I18nextProvider i18n={createI18n("en")}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {ui}
      </QueryClientProvider>
    </I18nextProvider>,
  );
const sent = () =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method)
    .map(([url, init]) => [url, JSON.parse(String(init?.body))]);

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  toast.dismiss();
});

describe("LeadCard", () => {
  it("shows the original post from its platform, and drafts to send by hand", async () => {
    const url = "https://x.com/student/status/2130662825278231027";
    show(<LeadCard lead={makeLead({ url, intent: "idea" })} matcher={null} />);
    expect(screen.getByTitle("Original post on X")).toHaveAttribute(
      "src",
      expect.stringContaining("id=2130662825278231027"),
    );
    const draft = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Suggested reply" });
    const first = draft.value;
    await userEvent.click(screen.getByRole("button", { name: "Another suggestion" }));
    expect(draft.value).not.toBe(first);
    await userEvent.clear(draft);
    await userEvent.type(draft, "hi");
    expect(screen.getByRole("link", { name: "Copy and open reply" })).toHaveAttribute(
      "href",
      "https://x.com/intent/post?in_reply_to=2130662825278231027&text=hi",
    );
    await userEvent.click(screen.getByLabelText("Private message"));
    expect(screen.getByRole("link", { name: "Copy and open account" })).toHaveAttribute(
      "href",
      "https://x.com/student",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("says when a post was deleted", () => {
    show(<LeadCard lead={makeLead({ availability: "gone" })} matcher={null} />);
    expect(screen.getByText("Post deleted")).toBeInTheDocument();
    expect(screen.queryByText("Suggested reply")).not.toBeInTheDocument();
  });
  it("locks every button while a rating is saved", async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    show(<LeadCard lead={makeLead()} matcher={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Good match" }));
    for (const name of ["Good match", "Ad", "Not relevant", "Replied", "Agreed"])
      expect(screen.getByRole("button", { name })).toBeDisabled();
    expect(sent()).toEqual([["/api/leads/x-1", { feedback: "good", status: "reviewed" }]]);
  });
  it("clears a rating when it is pressed again, and leaves the stage alone", async () => {
    fetchMock.mockImplementation(() => reply({}));
    show(<LeadCard lead={makeLead({ feedback: "good", status: "replied" })} matcher={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Good match" }));
    expect(sent()[0]?.[1]).toEqual({ feedback: null });
  });
  it("moves a student through the stages, and undoes it", async () => {
    fetchMock.mockImplementation(() => reply({}));
    show(
      <>
        <LeadCard lead={makeLead()} matcher={null} />
        <Toaster />
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Interested" }));
    const [undo] = await screen.findAllByText("Undo");
    await userEvent.click(undo!);
    await waitFor(() =>
      expect(sent().map(([, body]) => body)).toEqual([{ status: "interested" }, { status: "new" }]),
    );
  });
  it("shows the contact a student left, and deletes it only on a second press", async () => {
    fetchMock.mockImplementation(() => reply({}));
    show(
      <LeadCard
        lead={makeLead({ platform: "website", url: "", query: "site", contact: "0550000000" })}
        matcher={null}
      />,
    );
    expect(screen.getByText("0550000000")).toBeInTheDocument();
    expect(screen.getByText("Sent through the site form")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(sent()).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(sent()).toEqual([["/api/leads/x-1/contact", {}]]);
  });
  it("has no link for an unsafe address, and says when the post date is unknown", () => {
    show(<LeadCard lead={makeLead({ url: "javascript:alert(1)", published_at: null })} matcher={null} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/post date unknown/)).toBeInTheDocument();
  });
});

it("QueryText keeps site: apart from the Arabic words, and loses nothing", () => {
  const query = 'site:facebook.com "مشروع تخرج" جامعة';
  const { container } = render(<QueryText query={query} />);
  expect(container).toHaveTextContent(query);
  expect([...container.querySelectorAll("bdi")].map((el) => el.dir)).toEqual(["ltr", "auto"]);
});

const automation: Automation = {
  auto_search: false,
  every_hours: 6,
  telegram_ready: false,
  telegram_reader: "signed_out",
  telegram_bot: "signed_out",
  youtube_ready: true,
};

/** What the two cards at the top of the page read. */
const forCards = (url: unknown) =>
  url === "/api/automation" ? automation : url === "/api/team" ? { members: [] } : undefined;

describe("SearchView", () => {
  const config: SearchConfig = {
    version: "v1",
    search_queries: ["one"],
    keywords: ["k"],
    exclude_keywords: [],
    signals: [],
    coverage_topics: [],
    club_keywords: [],
    universities: ["جامعة أ"],
    agents: [
      { platform: "x", every_hours: 1, phrases: 2, last_run_at: null, saved: 5, requests: 3 },
      { platform: "telegram", every_hours: 24, phrases: 0, last_run_at: null, saved: 0, requests: 0 },
    ],
    coverage: { total: 6, done: 1, per_run: 2, platforms: ["x.com"], found: { "جامعة أ": 3 } },
    stats: [
      {
        query: "one",
        last_run: { run_at: new Date().toISOString(), status: "blocked", found: 0, relevant: 0, ads: 0 },
        leads: 0,
        good: 0,
        rejected: 0,
      },
    ],
  };
  it("shows a skeleton, then what needs a change", async () => {
    fetchMock.mockImplementation((url) => reply(forCards(url) ?? config));
    show(<SearchView />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    expect(await screen.findByText("Stopped by a CAPTCHA.")).toBeInTheDocument();
    expect(screen.getByText(/One phrase needs a change/)).toBeInTheDocument();
    expect(screen.getAllByText("This list is empty.")).toHaveLength(3);
    expect(screen.getByText(/1 of 6 searches done.*At most 3 runs left/)).toBeInTheDocument();
    expect(screen.getByText("3 found")).toBeInTheDocument();
  });
  it("runs the agent of one platform, and offers no search where there are no phrases", async () => {
    const idle = { running: false, started_at: null, finished_at: null, ok: null, added: 0 };
    fetchMock.mockImplementation((url, init) =>
      reply(forCards(url) ?? (url === "/api/search-run" ? { ...idle, running: !!init?.method } : config)),
    );
    show(<SearchView />);
    await userEvent.click(await screen.findByRole("button", { name: "Search X only" }));
    expect(sent()).toEqual([["/api/search-run", { agent: "x" }]]);
    expect(screen.getByText("3 requests")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Search Telegram only" })).not.toBeInTheDocument();
  });
  it("saves a new phrase with the version it read", async () => {
    fetchMock.mockImplementation((url, init) =>
      reply(
        forCards(url) ?? (init?.method ? { ...config, version: "v2", exclude_keywords: ["ad"] } : config),
      ),
    );
    show(<SearchView />);
    await userEvent.type(await screen.findByLabelText("New ad phrase"), " ad {Enter}");
    expect(await screen.findByRole("button", { name: "Remove ad" })).toBeInTheDocument();
    expect(sent()).toEqual([
      ["/api/search-config", { version: "v1", list: "exclude_keywords", phrases: ["ad"] }],
    ]);
    await waitFor(() => expect(screen.getByLabelText("New ad phrase")).toHaveValue(""));
  });
  it("refuses a phrase that is already there", async () => {
    fetchMock.mockImplementation((url) => reply(forCards(url) ?? config));
    show(<SearchView />);
    await userEvent.type(await screen.findByLabelText("New word"), "K{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("already in the list");
    expect(sent()).toEqual([]);
  });
  it("reads the file again after a conflict", async () => {
    fetchMock.mockImplementation((url, init) =>
      init?.method ? reply({ code: "config_changed" }, 409) : reply(forCards(url) ?? config),
    );
    show(<SearchView />);
    await userEvent.type(await screen.findByLabelText("New ad phrase"), "ad{Enter}");
    const reads = () =>
      fetchMock.mock.calls.filter(([url, init]) => url === "/api/search-config" && !init?.method);
    await waitFor(() => expect(reads()).toHaveLength(2));
  });
});

describe("SearchNow", () => {
  const idle = { running: false, started_at: null, finished_at: null, ok: null, added: 0 };
  it("starts the search and says it is running", async () => {
    fetchMock.mockImplementation((_, init) => reply(init?.method ? { ...idle, running: true } : idle));
    show(<SearchNow />);
    await userEvent.click(await screen.findByRole("button", { name: "Fetch new results" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Searching."));
    expect(screen.getByRole("button", { name: "Fetch new results" })).toBeDisabled();
    expect(sent()).toEqual([["/api/search-run", {}]]);
  });
  it("says how many results the last search added", async () => {
    fetchMock.mockImplementation(() => reply({ ...idle, ok: true, added: 3 }));
    show(<SearchNow />);
    expect(await screen.findByText("Search finished. 3 new results.")).toBeInTheDocument();
  });
});
