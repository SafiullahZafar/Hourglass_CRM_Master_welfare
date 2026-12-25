import { expect, test, type Page } from "@playwright/test";

const ALL = ["/home", "/inbox", "/interactions/new", "/people", "/cases", "/referrals", "/tasks", "/reports", "/interactions", "/directory", "/training", "/agreements", "/invoices", "/activities", "/workload", "/admin/users", "/admin/forms", "/admin/connections", "/admin/audit", "/admin/governance"];
const CASEWORK = ["/home", "/interactions/new", "/people", "/cases", "/referrals", "/tasks", "/reports", "/interactions", "/directory"];
// Written by hand from the specification, not from the code, so a wrong permission shows up here.
const ROLES: [button: string, code: string, pages: string[]][] = [
  ["Open as Hana", "HELPLINE", [...CASEWORK, "/inbox"]],
  ["Open as Will", "FRONTLINE", CASEWORK],
  ["Open as Vera", "SPECIALIST", CASEWORK],
  ["Open as Leah", "LEAD", [...CASEWORK, "/inbox", "/activities", "/workload", "/admin/audit", "/admin/governance"]],
  ["Open as Morgan", "REPORTING", ["/home", "/reports"]],
  ["Open as Tara", "TRAINING", ["/home", "/reports", "/training", "/agreements", "/invoices", "/activities"]],
  ["Open as Amir", "ADMIN", ["/home", "/reports", "/admin/users", "/admin/forms", "/admin/connections", "/admin/audit", "/admin/governance"]],
  ["Open as Olivia", "OWNER", ALL],
];

const shot = async (page: Page, name: string) => {
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png`, fullPage: true });
};
const enter = async (page: Page, button: string) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: button }).click();
  // The first visit builds a whole workspace.
  await expect(page).toHaveURL("/home", { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: `Hello, ${button.split(" ").pop()}` })).toBeVisible();
};
const noSidewaysScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), page.url()).toBeLessThanOrEqual(0);

test("the login page leads to the demo, with no account", async ({ page }) => {
  await page.goto("/login");
  await shot(page, "login");
  await page.getByRole("link", { name: "Try demo" }).click();
  await expect(page).toHaveURL("/demo");
  await shot(page, "demo");
  await noSidewaysScroll(page);
});

test("every role opens exactly its own pages", async ({ page }) => {
  test.setTimeout(240_000);
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("404") && problems.push(`${page.url()} ${m.text()}`));
  for (const [button, code, allowed] of ROLES) {
    await enter(page, button);
    for (const path of ALL) {
      const response = await page.goto(path);
      const expected = allowed.includes(path);
      expect(response!.status(), `${code} ${path}`).toBe(expected ? 200 : 404);
      if (!expected) continue;
      await expect(page.locator("h1").first()).toBeVisible();
      await noSidewaysScroll(page);
      if (code === "OWNER" || path === "/home") await shot(page, `${code.toLowerCase()}${path.replaceAll("/", "-")}`);
    }
  }
  expect(problems).toEqual([]);
});

test("record pages show their data", async ({ page }) => {
  await enter(page, "Open as Olivia");
  await page.goto("/cases?stage=ACTIVE");
  await page.locator("tbody a").first().click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
  const url = page.url();
  for (const tab of ["overview", "people", "timeline", "safeguarding", "referrals", "tasks", "outcomes"]) {
    await page.goto(`${url}?tab=${tab}`);
    await noSidewaysScroll(page);
    await shot(page, `case-${tab}`);
  }
  await page.goto(`${url}/risk`);
  await shot(page, "case-risk");
  await page.goto("/people");
  await page.locator("tbody a").first().click();
  await expect(page).toHaveURL(/\/people\/[0-9a-f-]{36}$/);
  for (const tab of ["profile", "history", "relationships", "consent"]) {
    await page.goto(`${page.url().split("?")[0]}?tab=${tab}`);
    await noSidewaysScroll(page);
    await shot(page, `person-${tab}`);
  }
  await page.goto("/invoices");
  await page.locator("tbody a").first().click();
  await expect(page.getByRole("article")).toBeVisible();
  await shot(page, "invoice");
  await page.goto("/admin/users?tab=roles");
  await page.getByRole("button", { name: "Add role" }).click();
  await shot(page, "role-dialog");
});

test("a call becomes a case, is assessed, reviewed, assigned and stays after a refresh", async ({ page }) => {
  test.setTimeout(120_000);
  await enter(page, "Open as Hana");
  const workspace = (await page.getByText(/demo_\d+/).first().textContent())!;
  await page.goto("/inbox");
  await page.getByRole("link", { name: /Worried about a relative/ }).click();
  await expect(page.getByRole("heading", { name: /Worried about a relative/ })).toBeVisible();
  await page.getByRole("button", { name: "Claim this enquiry" }).click();
  await page.getByRole("main").getByRole("link", { name: "Log interaction" }).click();
  await expect(page.getByText("From the inbox")).toBeVisible();
  await page.getByLabel("Type of enquiry").selectOption("Abuse concern");
  await page.getByLabel("Is this domestic abuse?").selectOption("UNKNOWN");
  await page.getByText("Already known").click();
  await page.getByLabel("Find the person").fill("Alex Reed");
  await page.getByRole("button", { name: /Alex Reed/ }).click();
  await page.getByText("Create a case", { exact: true }).click();
  await page.getByText("Ask for casework").click();
  // A missing answer keeps everything already typed.
  await page.getByLabel("Main concern").selectOption("Financial abuse");
  await page.getByLabel("Priority").selectOption("RED");
  await shot(page, "log-interaction");
  await page.getByRole("button", { name: "Save interaction" }).click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}/);
  await expect(page.getByRole("status").getByText("New case created.")).toBeVisible();
  await expect(page.getByText("Earlier case")).toBeVisible();
  const url = page.url().split("?")[0];

  const switchTo = async (role: string) => {
    await page.getByLabel("Viewing as").selectOption(role);
    await expect(page.getByLabel("Viewing as")).toHaveValue(role);
    await expect(page.getByLabel("Viewing as")).toBeEnabled();
    await expect(page).toHaveURL("/home");
  };
  await switchTo("FRONTLINE");
  expect((await page.goto(url))!.status()).toBe(404);
  await page.goto("/home");
  await switchTo("LEAD");
  await page.goto(url);
  await page.getByRole("button", { name: "Choose an assessor" }).click();
  const names = page.getByLabel("Assessor", { exact: true });
  await names.selectOption({ index: await names.locator("option").allTextContents().then((o) => o.findIndex((t) => t.startsWith("Will"))) });
  await page.getByRole("button", { name: "Give assessment" }).click();
  await expect(page.getByText("Being assessed")).toBeVisible();

  await switchTo("FRONTLINE");
  await page.goto(`${url}/risk`);
  await page.getByText("Financial control").click();
  await page.getByLabel("Risk level").selectOption("HIGH");
  await page.getByLabel("Priority").selectOption("RED");
  await page.getByLabel("Why did you choose this level?").fill("Money is missing and the person is isolated.");
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("Waiting for review")).toBeVisible();

  await switchTo("LEAD");
  await page.goto(`${url}/risk`);
  await page.getByLabel("Decision").selectOption("APPROVED");
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await page.goto(url);
  await page.getByRole("button", { name: "Assign to a caseworker" }).click();
  const workers = page.getByLabel("Caseworker", { exact: true });
  const find = (name: string) => workers.locator("option").allTextContents().then((o) => o.findIndex((t) => t.startsWith(name)));
  await workers.selectOption({ index: await find("Vikram") });
  await page.getByRole("button", { name: "Assign case" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "18 of 18" })).toBeVisible();
  await shot(page, "capacity-full");
  await workers.selectOption({ index: await find("Vera") });
  await page.getByRole("button", { name: "Assign case" }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();

  await switchTo("FRONTLINE");
  expect((await page.goto(url))!.status(), "the assessor loses access").toBe(404);
  await page.goto("/home");
  await switchTo("SPECIALIST");
  await page.goto(url);
  await page.reload();
  await expect(page.getByText(workspace).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alex Reed" })).toBeVisible();
});

test("two browsers get separate workspaces", async ({ page, browser }) => {
  await enter(page, "Open as Olivia");
  await page.goto("/cases");
  const link = await page.locator("tbody a").first().getAttribute("href");
  const other = await browser.newContext();
  const stranger = await other.newPage();
  await stranger.goto("http://localhost:3217/demo");
  await stranger.getByRole("button", { name: "Open as Olivia" }).click();
  await expect(stranger).toHaveURL(/\/home$/);
  const name = (p: Page) => p.getByText(/demo_\d+/).first().textContent();
  expect(await name(stranger)).not.toBe(await name(page));
  expect((await stranger.goto(`http://localhost:3217${link}`))!.status()).toBe(404);
  expect((await page.goto(link!))!.status()).toBe(200);
  await stranger.goto("http://localhost:3217/super-admin");
  await expect(stranger).toHaveURL(/\/home$/);
  await other.close();
});

test("the reporting manager downloads totals and never sees names", async ({ page }) => {
  await enter(page, "Open as Morgan");
  await page.goto("/reports");
  await shot(page, "reporting-reports");
  const response = await page.request.get("/reports/export?set=casework&days=90");
  expect(response.status()).toBe(200);
  const csv = await response.text();
  expect(csv).toContain("Interactions by channel");
  expect(csv).not.toMatch(/HG-\d{4}|Reed|Hana/);
  expect((await page.request.get("/reports/export?set=training")).status()).toBe(404);
});
