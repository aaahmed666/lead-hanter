import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { Toaster } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createI18n } from "@/i18n";
import { makeLead } from "@/test/fixtures";
import { PipelineView } from "./pipeline/PipelineView";
import { ReportView } from "./report/ReportView";
import { AutomationCard } from "./search/AutomationCard";
import { TasksView } from "./tasks/TasksView";
import { QuickAddForm } from "./today/QuickAddForm";
import { TodayView } from "./today/TodayView";

const fetchMock = vi.fn<typeof fetch>();
const reply = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }));
const show = (ui: ReactNode) =>
  render(
    <I18nextProvider i18n={createI18n("en")}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {ui}
        <Toaster />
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
});

it("quick add says what is missing, sends once, then clears", async () => {
  fetchMock.mockImplementation(() =>
    reply({ result: "added", lead: makeLead({ service: "project", score: 9 }) }),
  );
  show(<QuickAddForm />);
  await userEvent.click(screen.getByText("Add a request you saw"));
  await userEvent.click(screen.getByRole("button", { name: "Add request" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Paste the post or its link.");
  const text = screen.getByLabelText("Text of the post");
  expect(text).toHaveFocus();
  await userEvent.type(text, "ابي احد");
  await userEvent.click(screen.getByLabelText("WhatsApp"));
  await userEvent.click(screen.getByRole("button", { name: "Add request" }));
  expect(await screen.findByText("Request added: Project, score 9 of 10")).toBeInTheDocument();
  expect(sent()).toEqual([["/api/leads", "POST", { text: "ابي احد", url: "", platform: "whatsapp" }]]);
  expect(text).toHaveValue("");
});

it("quick add keeps the text and explains a refusal", async () => {
  fetchMock.mockImplementation(() => reply({ code: "text_needed" }, 422));
  show(<QuickAddForm />);
  await userEvent.click(screen.getByText("Add a request you saw"));
  await userEvent.type(screen.getByLabelText(/Link to the post/), "https://t.me/a/1");
  expect(screen.queryByLabelText("WhatsApp")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Add request" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Only X posts can be read");
  expect(screen.getByLabelText(/Link to the post/)).toHaveValue("https://t.me/a/1");
});

it("today shows who waits for a reminder, and what to do when nothing is left", async () => {
  fetchMock.mockImplementation((url) =>
    url === "/api/today" ? reply({ items: [], due: 1 }) : reply({ code: "x" }, 500),
  );
  show(<TodayView />);
  expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  expect(await screen.findByText("One student has not answered for two days.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open follow-up" })).toHaveAttribute("href", "/pipeline");
  expect(screen.getByText("You have answered every important request")).toBeInTheDocument();
});

it("a reminder sends the same stage again", async () => {
  const due = [makeLead({ status: "replied", stage_at: "2026-12-01T00:00:00Z" })];
  fetchMock.mockImplementation((_, init) =>
    reply(
      init?.method ? {} : { waiting: [], due, stages: { replied: [], interested: [], agreed: [], done: [] } },
    ),
  );
  show(<PipelineView />);
  await userEvent.click(await screen.findByRole("button", { name: "Reminded now" }));
  await waitFor(() => expect(sent()).toEqual([["/api/leads/x-1", "PATCH", { status: "replied" }]]));
});

it("a student who wrote back is answered without changing their stage", async () => {
  const waiting = [makeLead({ status: "interested", stage_at: "2026-12-01T00:00:00Z" })];
  fetchMock.mockImplementation((_, init) =>
    reply(
      init?.method ? {} : { waiting, due: [], stages: { replied: [], interested: [], agreed: [], done: [] } },
    ),
  );
  show(<PipelineView />);
  expect(await screen.findByRole("heading", { name: /Waiting for your answer/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "I answered" }));
  await waitFor(() => expect(sent()).toEqual([["/api/leads/x-1", "PATCH", { status: "interested" }]]));
});

it("the pipeline explains itself while empty, and an error can be retried", async () => {
  fetchMock.mockImplementationOnce(() => reply({ code: "server_error" }, 500));
  fetchMock.mockImplementation(() =>
    reply({ waiting: [], due: [], stages: { replied: [], interested: [], agreed: [], done: [] } }),
  );
  show(<PipelineView />);
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText("You are not following up with anyone yet")).toBeInTheDocument();
});

it("the report names its rows and changes period", async () => {
  const row = (name: string) => ({ name, found: 4, contacted: 2, interested: 1, clients: 1 });
  fetchMock.mockImplementation(() =>
    reply({
      total: row("total"),
      platforms: [row("telegram")],
      groups: [],
      queries: [row("manual"), row("site:x.com ابي")],
    }),
  );
  show(<ReportView />);
  expect(await screen.findByRole("rowheader", { name: "Telegram" })).toBeInTheDocument();
  expect(screen.getByRole("rowheader", { name: "Added by you" })).toBeInTheDocument();
  expect(screen.getByText("Nothing in this period.")).toBeInTheDocument();
  await userEvent.click(screen.getByLabelText("Last 30 days"));
  await waitFor(() => expect(fetchMock.mock.lastCall?.[0]).toBe("/api/report?period=30"));
});

it("automation turns on, then offers the interval", async () => {
  const state = {
    auto_search: false,
    every_hours: 6,
    telegram_ready: false,
    youtube_ready: true,
    telegram_reader: "running",
  };
  fetchMock.mockImplementation((_, init) => reply(init?.method ? { ...state, auto_search: true } : state));
  show(<AutomationCard />);
  expect(await screen.findByText("Not linked, follow the steps below")).toBeInTheDocument();
  expect(screen.getByText("Running")).toBeInTheDocument();
  expect(screen.queryByLabelText("6 hours")).not.toBeInTheDocument();
  await userEvent.click(screen.getByLabelText("On"));
  expect(await screen.findByLabelText("6 hours")).toBeChecked();
  expect(sent()).toEqual([["/api/automation", "PUT", { auto_search: true, every_hours: 6 }]]);
});

it("links a Telegram bot: token, Start, then confirmation", async () => {
  const base = { auto_search: false, every_hours: 6, youtube_ready: false, telegram_reader: "signed_out" };
  let linked = false;
  let started = false;
  fetchMock.mockImplementation((url, init) => {
    if (url === "/api/automation") return reply({ ...base, telegram_ready: linked });
    const { step } = JSON.parse(String(init?.body));
    if (step === "token") return reply({ bot: "my_bot", code: "abc" });
    if (!started) return reply({ code: "telegram_start_missing" }, 422);
    linked = true;
    return reply({});
  });
  show(<AutomationCard />);
  await userEvent.type(await screen.findByLabelText("Bot token"), "123:abc{Enter}");
  expect(await screen.findByRole("link", { name: "Open the bot" })).toHaveAttribute(
    "href",
    "https://t.me/my_bot?start=abc",
  );
  await userEvent.click(screen.getByRole("button", { name: "Confirm link" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Start has not arrived yet");
  started = true;
  await userEvent.click(screen.getByRole("button", { name: "Confirm link" }));
  expect(await screen.findByRole("button", { name: "Send a test message" })).toBeInTheDocument();
});

it("tasks: ticking the last one closes the day, and the history shows what was left", async () => {
  const task = { id: "a", kind: "content", title: "Post", steps: ["Write it"], done_at: null, done_by: null };
  const past = { date: "2026-12-23", closed_at: null, tasks: [task] };
  const board = { today: { date: "2026-12-24", closed_at: null, tasks: [task] }, history: [past] };
  const at = "2026-12-24T12:00:00Z";
  const closed = { ...board.today, closed_at: at, tasks: [{ ...task, done_at: at, done_by: "owner" }] };
  fetchMock.mockImplementation((_, init) => reply(init?.method ? { ...board, today: closed } : board));
  show(<TasksView />);
  expect(await screen.findByText("Write it")).toBeInTheDocument();
  expect(screen.getAllByText("0 of 1 done")).toHaveLength(2);
  await userEvent.click(screen.getByRole("checkbox", { name: "Post" }));
  expect(await screen.findByText("All tasks done, the day is closed")).toBeInTheDocument();
  expect(sent()).toEqual([["/api/tasks", "PATCH", { id: "a", done: true }]]);
  expect(screen.getByText("Not done:")).toBeInTheDocument();
});
