import { expect, test } from "@playwright/test";
import { ALL_PERMISSIONS, ROLE_TEMPLATES } from "../../src/lib/permissions";
import { NAV } from "../../src/lib/nav";
import { E2E_PASSWORD } from "../support/e2e-setup";

test("super admin opens a demo and sees every page and every role", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const visitor = await browser.newContext();
  const demo = await visitor.newPage();
  await demo.goto("/demo");
  await demo.getByRole("button", { name: /Olivia/ }).click();
  await expect(demo).toHaveURL("/home");
  const name = (await demo.getByText(/^demo_\d+$/).first().innerText()).trim();

  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && !m.text().includes("404") && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/login");
  await page.getByLabel("Email").fill("super@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/super-admin");
  const shot = (n: string) => page.screenshot({ path: `test-results/screens/${test.info().project.name}-${n}.png`, fullPage: true });
  await shot("super-admin-open");
  for (const path of ["businesses", "accounts", "demos"]) {
    await page.goto(`/super-admin/${path}`);
    await expect(page.locator("h1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
    await shot(`super-${path}`);
  }
  await page.getByRole("button", { name: `Open ${name}`, exact: true }).click();
  await expect(page).toHaveURL("/home");
  await expect(page.getByText("View only")).toBeVisible();
  await shot("super-view-owner");

  const pages = NAV.flatMap((g) => g.items);
  for (const role of [{ name: "Owner", permissions: ALL_PERMISSIONS as readonly string[] }, ...ROLE_TEMPLATES]) {
    if (role.name !== "Owner") {
      await page.goto("/home");
      await page.getByLabel("Viewing as").selectOption({ label: role.name });
      await expect(page.getByText(/View only · What .+ sees/)).toBeVisible();
      await expect(page.locator("select option:checked").first()).toHaveText(role.name);
    }
    for (const item of pages) {
      const allowed = !item.needs.length || item.needs.some((p) => role.permissions.includes(p));
      expect((await page.goto(item.href))!.status(), `${role.name} ${item.href}`).toBe(allowed ? 200 : 404);
    }
    if (role.name === "Frontline officer") { await page.goto("/cases"); await shot("super-view-role"); }
  }
  await page.goto("/home");
  await page.getByRole("button", { name: "All businesses" }).click();
  await expect(page).toHaveURL("/super-admin");
  await page.goto("/home");
  await expect(page).toHaveURL("/super-admin");
  expect(problems).toEqual([]);
  await visitor.close();
});
