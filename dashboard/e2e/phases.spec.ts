import { expect, test, type Page, type TestInfo } from "@playwright/test";

/** The seed has one lead of its own for each screen size. */
const screen = (info: TestInfo) => info.project.name.replace("flows-", "");
const open = async (page: Page, path: string) => {
  await page.context().addCookies([{ name: "lh-lang", value: "en", url: "http://127.0.0.1:3011" }]);
  await page.goto(path);
};

test("the day opens first, clear and recent requests only", async ({ page }) => {
  await open(page, "/");
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.locator("article", { hasText: "محتاج حد يساعدني في مشروع التخرج ضروري" })).toBeVisible();
  await expect(page.locator("article", { hasText: "مشروع تخرج رقم 3" })).toHaveCount(0);
});

test("filters by service, then by university and specialty", async ({ page }) => {
  await open(page, "/leads?view=all");
  await page.getByText("Master's and PhD", { exact: true }).first().click();
  await expect(page).toHaveURL(/service=thesis/);
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByText("Country, university and specialty").click();
  await page.getByRole("group", { name: "University" }).getByText("جامعة جدة").click();
  await page.getByRole("group", { name: "Specialty" }).getByText("Information systems").click();
  await expect(page).toHaveURL(/specialty=is/);
  await page.reload();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByRole("group", { name: "University" })).toBeVisible();
});

test("a pasted request goes through the real classifier and is saved once", async ({ page }, info) => {
  const text = `ابي احد يساعدني في مشروع تخرج نظم معلومات ${screen(info)} 0551234567`;
  const add = async () => {
    await page.getByLabel("Text of the post").fill(text);
    await page.getByRole("button", { name: "Add request" }).click();
  };
  await open(page, "/today");
  await page.getByText("Add a request you saw").click();
  await page.getByRole("button", { name: "Add request" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Paste the post" })).toBeVisible();
  await page.locator("label", { hasText: "WhatsApp" }).click();
  await add();
  await expect(page.getByText(/Request added: Project, score 10 of 10/)).toBeVisible({ timeout: 15_000 });
  const card = page.locator("article", { hasText: `نظم معلومات ${screen(info)}` });
  await expect(card.getByText("Information systems", { exact: true })).toBeVisible();
  await expect(card).not.toContainText("0551234567");
  await expect(card.getByRole("textbox", { name: "Suggested reply" })).toHaveValue(/نظم المعلومات/);
  await add();
  await expect(page.getByText("This request is already saved.")).toBeVisible({ timeout: 15_000 });
});

test("a student moves through the stages and shows in the report", async ({ page }, info) => {
  const text = `طلب للمراحل ${screen(info)}`;
  await open(page, `/leads?q=${encodeURIComponent(text)}`);
  await page.locator("article", { hasText: text }).getByRole("button", { name: "Agreed" }).click();
  await expect(page.locator("article", { hasText: text })).toHaveCount(0);
  await page.goto("/pipeline");
  const agreed = page.locator("section", { has: page.getByRole("heading", { name: /^Agreed/ }) });
  const row = agreed.locator("li", { hasText: text });
  await expect(row).toBeVisible();
  await page.goto("/report");
  const total = page.getByRole("table").first().locator("tbody td").last();
  await expect(total).not.toHaveText("0");
});

test("a reminder is due after two days, then waits again", async ({ page }, info) => {
  const text = `طالب ينتظر التذكير ${screen(info)}`;
  await open(page, "/today");
  await expect(page.getByRole("link", { name: "Open follow-up" })).toBeVisible();
  await page.goto("/pipeline");
  const section = (name: RegExp) => page.locator("section", { has: page.getByRole("heading", { name }) });
  await section(/^Remind them today/)
    .locator("li", { hasText: text })
    .getByRole("button", { name: "Reminded now" })
    .click();
  await expect(section(/^Replied/).locator("li", { hasText: text })).toBeVisible();
});

test("automatic search keeps its setting; no secret reaches the page", async ({ page }, info) => {
  test.skip(info.project.name === "flows-mobile", "one setting shared by both projects");
  await open(page, "/search");
  await page.getByRole("group", { name: "Status" }).getByText("On", { exact: true }).click();
  await page.getByText("Nonstop", { exact: true }).click();
  await expect(page.getByLabel("Nonstop")).toBeChecked();
  await page.getByText("12 hours", { exact: true }).click();
  await expect(page.getByLabel("12 hours")).toBeChecked();
  await page.reload();
  await expect(page.getByLabel("12 hours")).toBeChecked();
  expect(await (await page.request.get("/api/automation")).text()).not.toContain("e2e-only-token");
  await page.getByRole("group", { name: "Status" }).getByText("Off", { exact: true }).click();
  await expect(page.getByLabel("12 hours")).toHaveCount(0);
});

test("a token that is not one is refused before anything is sent", async ({ page }) => {
  await open(page, "/search");
  await page.getByLabel("Bot token").fill("not-a-token");
  await page.route("**/api/telegram", (route) =>
    route.fulfill({ status: 422, json: { code: "telegram_token_invalid" } }),
  );
  await page.getByRole("button", { name: "Save token" }).click();
  await expect(page.getByText(/The token is not correct/)).toBeVisible();
  await expect(page.getByLabel("Bot token")).toBeFocused();
});

// Chromium sends any *.localhost name to this machine, and the app sees a visitor from outside.
test("a second person works from outside with only their link", async ({ page, browser }, info) => {
  const outside = "http://team.localhost:3011";
  const name = `Sara ${screen(info)}`;
  const text = `طلب للفريق ${screen(info)}`;
  const helper = await (await browser.newContext()).newPage();
  await helper.context().addCookies([{ name: "lh-lang", value: "en", url: outside }]);
  await helper.goto(`${outside}/leads`);
  await expect(helper.getByText("Open the personal link the owner sent you.")).toBeVisible();
  expect((await helper.request.get(`${outside}/api/leads`)).status()).toBe(401);

  await open(page, "/search");
  await page.getByLabel("Name of the person").fill(name);
  await page.getByRole("button", { name: "Add person" }).click();
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row.getByRole("button", { name: "Copy link" })).toBeVisible();
  const { members } = await (await page.request.get("/api/team")).json();
  const { link } = members.find((member: { name: string }) => member.name === name);

  await helper.goto(link);
  await expect(helper).toHaveURL(/\/today$/);
  await expect(helper.getByRole("link", { name: "Search" })).toHaveCount(0);
  await helper.goto(`${outside}/leads?q=${encodeURIComponent(text)}`);
  await helper.getByRole("button", { name: "I will answer" }).click();
  await expect(helper.getByText("Answering: You")).toBeVisible();

  await page.goto(`/leads?q=${encodeURIComponent(text)}`);
  await expect(page.getByText(`Answering: ${name}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Agreed" })).toBeDisabled();

  await page.goto("/search");
  await row.getByRole("button", { name: "Stop" }).click();
  await row.getByRole("button", { name: "Confirm stop" }).click();
  await expect(row).toHaveCount(0);
  await helper.reload();
  await expect(helper.getByText("Open the personal link the owner sent you.")).toBeVisible();
});

test("an added task is ticked, stays after a reload, and is deleted", async ({ page }, info) => {
  const title = `task ${screen(info)}`;
  await open(page, "/tasks");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Write the task" })).toBeVisible();
  await page.getByLabel("Another task").fill(title);
  await page.getByRole("button", { name: "Add" }).click();
  await page.getByRole("checkbox", { name: title }).click();
  await expect(page.getByRole("checkbox", { name: title })).toBeChecked();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: title })).toBeChecked();
  await page.getByRole("button", { name: `Delete: ${title}` }).click();
  await expect(page.getByRole("checkbox", { name: title })).toHaveCount(0);
});

test("a provider is asked by hand, and the pasted answer becomes a price", async ({ page }, info) => {
  await open(page, "/prices");
  const row = page.locator("li", { hasText: `تصميم بوربوينت ${screen(info)}` }).first();
  await expect(row.getByRole("radio", { name: "PowerPoint deck" })).toBeChecked();
  await expect(row.getByRole("link", { name: "Copy and open the ad" })).toHaveAttribute("href", /x\.com/);
  await row.getByRole("button", { name: "I sent it" }).click();
  await row.getByRole("button", { name: "Save price" }).click();
  await expect(row.getByRole("alert")).toBeVisible();
  await row.getByLabel("The provider's answer").fill("السعر ٢٥٠ ريال خلال 3 ايام");
  await expect(row.getByLabel("Price in riyals")).toHaveValue("250");
  await expect(row.getByLabel("Days")).toHaveValue("3");
  await row.getByRole("button", { name: "Save price" }).click();
  // It leaves the waiting list and stays in the record of who we wrote to.
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Gave a price");
  await expect(row).toContainText("SAR 250");
  await expect(row.getByRole("list", { name: "Conversation" })).toContainText(
    "تصميم عرض بوربوينت من 15 شريحة",
  );
  await expect(page.getByRole("row", { name: /PowerPoint deck/ })).toContainText("SAR 250");
});
