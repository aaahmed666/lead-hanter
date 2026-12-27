import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const useLanguage = (page: Page, lang: "ar" | "en", theme = "light") =>
  page.context().addCookies([
    { name: "lh-lang", value: lang, url: "http://127.0.0.1:3011" },
    { name: "lh-theme", value: theme, url: "http://127.0.0.1:3011" },
  ]);

for (const path of ["/today", "/leads?view=all", "/pipeline", "/report", "/prices", "/search", "/tasks"])
  for (const lang of ["ar", "en"] as const)
    for (const theme of ["light", "dark"])
      test(`${path} ${lang} ${theme}: fits, no errors, accessible`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
        await useLanguage(page, lang, theme);
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
        await expect(page.locator("main").locator("li, td").first()).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
        expect(errors).toEqual([]);
      });

test("filters live in the address and highlight what matched", async ({ page }) => {
  await useLanguage(page, "en");
  await page.goto("/leads");
  await page.getByText("7 days", { exact: true }).click();
  await expect(page).toHaveURL(/age=7/);
  const items = page
    .getByRole("list")
    .filter({ has: page.locator("article") })
    .locator("> li");
  await expect(items).toHaveCount(1);
  await expect(items.locator("mark")).toHaveText(["محتاج حد", "مشروع التخرج", "ضروري"]);
  await expect(items.getByRole("link", { name: "Open post" })).toHaveAttribute("rel", "noopener noreferrer");
  await page.getByLabel("Search posts and notes").fill("nothing like this");
  await expect(page.getByText("No requests match these filters")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/leads\?kind=all&view=all$/);
  await expect(page.getByLabel("Search posts and notes")).toHaveValue("");
});

test("separates clubs from requests and sets deleted posts aside", async ({ page }) => {
  await useLanguage(page, "en");
  await page.goto("/leads?view=all");
  await expect(page.locator("article").first()).toBeVisible();
  await page.getByText("Student clubs", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article mark")).toHaveText("نادي طلابي");
  await page.goto("/leads?view=rejected&age=7");
  await expect(page.getByText("Post deleted")).toBeVisible();
});

test("each platform has a tab with its count, reachable by keyboard", async ({ page }) => {
  await useLanguage(page, "en");
  await page.goto("/leads?view=all&kind=all");
  await expect(page.locator("article").first()).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(12);
  await page.getByRole("tab", { name: "Instagram 1" }).click();
  await expect(page).toHaveURL(/platform=instagram/);
  await expect(page.locator("article")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "YouTube 0" })).toBeFocused();
  await expect(page.getByText(/needs YOUTUBE_API_KEY/)).toBeVisible();
});

test("pages through requests", async ({ page }) => {
  await useLanguage(page, "en");
  await page.goto("/leads?view=all&page=2");
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=3/);
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
});

test("rating sends one request, moves the lead, and can be undone", async ({ page }, info) => {
  await useLanguage(page, "en");
  await page.goto(`/leads?q=${info.project.name}`);
  const patches: string[] = [];
  page.on("request", (request) => request.method() === "PATCH" && patches.push(request.url()));
  const row = page.locator("article", { hasText: `للتقييم ${info.project.name}` });

  await row.getByRole("button", { name: "Add a note" }).click();
  await row.getByLabel("Your note").fill("needs an idea");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByText("needs an idea")).toBeVisible();

  await row.getByRole("button", { name: "Ad", exact: true }).click();
  await expect(row).toHaveCount(0);
  expect(patches).toHaveLength(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row.getByRole("button", { name: "Ad", exact: true })).toHaveAttribute("aria-pressed", "false");

  await row.getByRole("button", { name: "Good match" }).click();
  await page.getByText("Good match", { exact: true }).first().click();
  await expect(row.getByRole("button", { name: "Good match" })).toHaveAttribute("aria-pressed", "true");
});

test("edits search phrases", async ({ page }, info) => {
  const phrase = `remove ${info.project.name}`;
  await useLanguage(page, "en");
  await page.goto("/search");
  await expect(page.getByText("No results.")).toBeVisible();

  const field = page.getByLabel("New phrase");
  await page.getByRole("button", { name: "Add phrase", exact: true }).click();
  await expect(page.getByText("Write the phrase first.")).toBeVisible();
  await expect(field).toBeFocused();

  // The other browser project edits the same file, so a save may be told to try again.
  await expect(async () => {
    await page.reload();
    await page.getByRole("button", { name: `Edit ${phrase}` }).click();
    await page.getByLabel("Edit phrase").fill(`${phrase} edited`);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(`${phrase} edited`, { exact: true })).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
  await expect(async () => {
    await page.reload();
    await page.getByRole("button", { name: `Remove ${phrase} edited` }).click();
    await expect(page.getByText("Phrase removed")).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByText(`${phrase} edited`, { exact: true })).toHaveCount(0);
});

test("explains a failure and recovers", async ({ page }) => {
  await useLanguage(page, "en");
  await page.route("**/api/leads?*", (route) =>
    route.fulfill({ status: 500, json: { code: "server_error" } }),
  );
  await page.goto("/leads");
  await expect(page.getByRole("alert").filter({ hasText: "The data did not load" })).toBeVisible();
  await page.unroute("**/api/leads?*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("article").first()).toBeVisible();
});

test("switches language and theme, and remembers them", async ({ page }) => {
  await page.goto("/search");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What the tool looks for");
  await page.getByRole("button", { name: "Switch between light and dark" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
