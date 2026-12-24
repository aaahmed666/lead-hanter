import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const TOKEN = { Authorization: "Bearer e2e-only-token-e2e-only-token-e2e" };
const PAGES = [
  "/",
  "/request",
  "/project-ideas",
  "/project-ideas/information-systems",
  "/sample-size",
  "/guides/spss-survey-analysis",
  "/guides/graduation-project-plan",
  "/privacy",
];

for (const path of PAGES)
  test(`${path}: fits, no errors, accessible, described for search`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await page.title()).toContain("درب التخرج");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /.{40,}/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`${path === "/" ? "3020" : path}/?$`),
    );
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    expect(errors).toEqual([]);
  });

test("the plan follows the weeks left", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("الأسابيع 12", { exact: false })).toHaveCount(0);
  await expect(page.getByText("الأسبوع 12", { exact: true }).or(page.getByText("إلى 12"))).toBeVisible();
  await page.getByText("4 أسابيع", { exact: true }).click();
  await expect(page.getByText(/أربعة أسابيع تكفي/)).toBeVisible();
});

test("the idea generator shows other ideas and carries the specialty to the form", async ({ page }) => {
  await page.goto("/project-ideas");
  await page.getByText("نظم المعلومات", { exact: true }).click();
  const first = page.locator("[aria-live] h3").first();
  await expect(first).toHaveText("نظام متابعة مشاريع التخرج في القسم");
  await page.getByRole("button", { name: "أفكار أخرى" }).click();
  await expect(first).not.toHaveText("نظام متابعة مشاريع التخرج في القسم");
  await page.getByRole("link", { name: "ناقش فكرة مع مدرب" }).click();
  await expect(page.getByLabel("نظم المعلومات", { exact: true })).toBeChecked();
  await expect(page.getByLabel("فكرة مشروع", { exact: true })).toBeChecked();
});

test("the calculator answers while typing, in either digits", async ({ page }) => {
  await page.goto("/sample-size");
  const result = page.getByRole("status");
  await expect(result).toContainText("385");
  await page.getByLabel(/عدد أفراد المجتمع/).fill("١٠٠٠");
  await expect(result).toContainText("278");
  await page.getByText("10%", { exact: true }).click();
  await expect(result).toContainText("88");
  await page.getByLabel(/عدد أفراد المجتمع/).fill("abc");
  await expect(page.getByText(/اكتب عددًا صحيحًا/)).toBeVisible();
});

async function fill(page: Page, details: string) {
  await page.getByText("مشروع تخرج", { exact: true }).click();
  await page.getByText("نظم المعلومات", { exact: true }).click();
  await page.getByLabel("الجامعة").fill("جامعة جدة");
  await page.getByText("أقل من شهر", { exact: true }).click();
  await page.getByLabel("ما المطلوب، وأين وصلت؟").fill(details);
  await page.getByLabel("كيف نرد عليك؟").fill("0550000000");
  await page.getByLabel(/أوافق على حفظ/).check();
}

test("a request is checked, sent, and reaches only the owner's inbox", async ({ page, request }, info) => {
  const details = `أحتاج خطة لمشروع نظام مخزون ${info.project.name}`;
  await page.goto("/request");
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByText("اختر نوع المساعدة.")).toBeVisible();
  await expect(page.locator('input[name="service"]').first()).toBeFocused();
  await fill(page, details);
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("heading", { name: "وصل الطلب" })).toBeVisible();

  expect((await request.get("/api/inbox")).status()).toBe(401);
  const { items } = await (await request.get("/api/inbox", { headers: TOKEN })).json();
  expect(items.filter((item: { text: string }) => item.text.includes(details))).toHaveLength(1);
});

test("a failed send keeps what was written", async ({ page }) => {
  await page.goto("/request");
  await fill(page, "أحتاج خطة لمشروع نظام مخزون");
  await page.route("**/api/requests", (route) => route.abort());
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "انقطع الاتصال" })).toBeVisible();
  await expect(page.getByLabel("الجامعة")).toHaveValue("جامعة جدة");
});

test("a local copy stays out of search engines, and unknown pages say so", async ({ page, request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/project-ideas/information-systems");
  const response = await page.goto("/project-ideas/nothing");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
});
