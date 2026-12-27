import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Page } from "@playwright/test";

const outside = "http://team.localhost:3011";
const inEnglish = (page: Page, url: string) =>
  page.context().addCookies([{ name: "lh-lang", value: "en", url }]);
const TELEGRAM = "احد يعرف محلل احصائي ثقة";

test.describe.configure({ mode: "serial" });

// Added here, not in the seed, so the counts and pages that the other tests check stay as they are.
test.beforeAll(() => {
  // Playwright cannot load node:sqlite through an import.
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  const db = new DatabaseSync("e2e/.data/data/leads.db");
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO leads (id, platform, text, url, published_at, collected_at, score, intent, status, query, service)
     VALUES ('telegram', 'telegram', ?, 'https://t.me/student_group/55', ?, ?, 8, 'data', 'new', 'telegram', 'survey')`,
  ).run(`${TELEGRAM} من جروب الجامعة`, now, now);
  db.close();
});

test("from a phone, with only the personal link, a Telegram student is one tap away", async ({
  page,
  browser,
}) => {
  await inEnglish(page, "http://127.0.0.1:3011");
  await page.goto("/search");
  await page.getByLabel("Name of the person").fill("My phone");
  await page.getByRole("button", { name: "Add person" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "My phone" })).toBeVisible();
  const { members } = await (await page.request.get("/api/team")).json();
  const { link } = members.find(({ name }: { name: string }) => name === "My phone");

  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const phone = await context.newPage();
  await phone.route("https://t.me/**", (route) => route.abort());
  await inEnglish(phone, outside);
  await phone.goto(link);
  await expect(phone).toHaveURL(/\/today$/);
  const card = phone.locator("article", { hasText: TELEGRAM });
  await expect(card).toBeVisible();
  await expect(card.getByRole("textbox", { name: "Suggested reply" })).not.toHaveValue("");
  // The app only opens the message in Telegram. The person writes and sends there.
  await expect(card.locator('a[href="https://t.me/student_group/55"]').first()).toBeVisible();
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect((await phone.request.get(`${outside}/api/handoff/file`)).status()).toBe(403);
  await context.close();
});

test("the work moves away and comes back from its file", async ({ page }, info) => {
  // Python starts three times here, which is slow on a busy machine.
  test.setTimeout(120_000);
  await inEnglish(page, "http://127.0.0.1:3011");
  await page.goto("/search");
  const card = page.locator("section", { has: page.getByRole("heading", { name: /^Move the work to/ }) });
  await card.getByRole("button", { name: "Move the work" }).click();
  await card.getByRole("button", { name: "Confirm: stop the search here" }).click();
  await expect(card.getByText(/searching and saving are stopped here/)).toBeVisible({ timeout: 30_000 });

  const download = page.waitForEvent("download");
  await card.getByRole("link", { name: "Download the file" }).click();
  const file = info.outputPath("work.zip");
  await (await download).saveAs(file);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.goto("/tasks");
  const refused = await page.request.post("/api/tasks", { data: { title: "x" } });
  expect((await refused.json()).code).toBe("handed_over");
  expect((await page.request.post("/api/search-run", { data: {} })).status()).toBe(409);

  await page.goto("/search");
  const input = card.getByLabel(/Take the work/);
  await input.setInputFiles({ name: "bad.zip", mimeType: "application/zip", buffer: Buffer.from("x") });
  await expect(page.getByText(/not a valid file/)).toBeVisible({ timeout: 30_000 });
  await input.setInputFiles(file);
  await expect(card.getByRole("button", { name: "Move the work" })).toBeVisible({ timeout: 30_000 });
  await input.setInputFiles(file);
  await expect(page.getByText(/This machine is working and has requests/)).toBeVisible({ timeout: 30_000 });
  await page.goto("/today");
  await expect(page.locator("article", { hasText: TELEGRAM })).toBeVisible();
});

test("pages carry the security policy", async ({ page }) => {
  const headers = (await page.request.get("/today")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["permissions-policy"]).toContain("camera=()");
});
