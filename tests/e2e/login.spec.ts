import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "../support/e2e-setup";

async function signIn(page: Page, email: string, password = E2E_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png`, fullPage: true });

test("super admin signs in, gets a safe cookie, and sign out really ends access", async ({ page, context }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));

  await signIn(page, "super@example.invalid");
  await expect(page).toHaveURL("/super-admin");
  await expect(page.getByRole("cell", { name: "Hourglass desktop", exact: true })).toBeVisible();
  await shot(page, "super-admin");

  const cookie = (await context.cookies()).find((c) => c.name === "__Host-session");
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });

  await page.getByLabel("Your account").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await page.goBack();
  await expect(page.getByRole("cell", { name: "Hourglass desktop", exact: true })).toHaveCount(0);

  await context.addCookies([cookie!]);
  await page.goto("/super-admin");
  await expect(page).toHaveURL("/login");
  expect(problems).toEqual([]);
});

test("owner must replace the temporary password and cannot open super admin", async ({ page }) => {
  await signIn(page, `owner-${test.info().project.name}@example.invalid`);
  await expect(page).toHaveURL("/change-password");
  await shot(page, "change-password");
  await page.goto("/home");
  await expect(page).toHaveURL("/change-password");

  await page.getByLabel("Current password").fill(E2E_PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill("my own long password");
  await page.getByLabel("Repeat new password").fill("my own long password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL("/home");
  await shot(page, "home");

  await page.goto("/super-admin");
  await expect(page).toHaveURL("/home");
});

test("wrong password shows a general message", async ({ page }) => {
  await signIn(page, "nobody@example.invalid", "wrong");
  await expect(page.getByRole("alert").filter({ hasText: "not correct" })).toBeVisible();
  await shot(page, "login-error");
});

test("private pages need a login", async ({ page }) => {
  for (const path of ["/", "/home", "/super-admin", "/change-password"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
  }
});

test("security headers are sent", async ({ request }) => {
  const h = (await request.get("/login")).headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["content-security-policy"]).not.toContain("unsafe");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["cache-control"]).toContain("no-store");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("a form sent from another website is refused", async ({ page }) => {
  await page.goto("/login");
  const send = (origin: string) =>
    page.request.post("/login", { headers: { origin }, multipart: fields, maxRedirects: 0 });
  const fields = await page.locator("form").evaluate((form) => {
    const values: Record<string, string> = {};
    for (const [key, value] of new FormData(form as HTMLFormElement)) values[key] = String(value);
    return { ...values, email: "super@example.invalid", password: "browser test password" };
  });
  const forged = await send("https://evil.example");
  expect(forged.headers()["set-cookie"]).toBeUndefined();
  expect(forged.status()).toBeGreaterThanOrEqual(400);

  // The same request from our own site works, so the origin is what was refused.
  const genuine = await send("http://localhost:3217");
  expect(genuine.headers()["set-cookie"]).toContain("__Host-session=");
});
