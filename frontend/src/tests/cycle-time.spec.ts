import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";

const SSO_TOKEN = process.env.IOSENSE_SSO_TOKEN;

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test("signed-out visitor is sent to the login page", async ({ page }) => {
  const errors = collectConsoleErrors(page);

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("SSO token")).toBeVisible();
  await page.screenshot({ path: "test-results/login.png", fullPage: true });

  expect(errors).toEqual([]);
});

test("rows API rejects requests without a session", async ({ request }) => {
  const res = await request.get(
    "/api/rows?start=2026-01-01T00:00:00Z&end=2026-01-02T00:00:00Z",
  );
  expect(res.status()).toBe(401);
});

test("invalid pasted SSO token shows the IOsense error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("SSO token").fill("not-a-real-sso-token");
  await page.getByRole("button", { name: "Sign in" }).click();

  // Scoped to the form: Next.js adds its own role="alert" route announcer.
  await expect(page.locator("form").getByRole("alert")).toContainText(
    /invalid or expired/i,
  );
  await page.screenshot({ path: "test-results/login-error.png" });
  await expect(page).toHaveURL(/\/login$/);
});

test("invalid SSO token in the link lands on login with an error", async ({
  page,
}) => {
  await page.goto("/?token=not-a-real-sso-token");

  await expect(page).toHaveURL(/\/login\?error=sso$/);
  await expect(page.locator("form").getByRole("alert")).toContainText(
    /invalid or has expired/i,
  );
});

test.describe("with a real SSO token", () => {
  test.skip(
    !SSO_TOKEN,
    "Set a fresh IOSENSE_SSO_TOKEN in .env.local to run this test.",
  );

  test("signed-in user sees real rows and can filter by machine", async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);

    // Same entry point the IOsense portal uses.
    await page.goto(`/?token=${encodeURIComponent(SSO_TOKEN!)}`);

    // Token is exchanged server-side and removed from the URL.
    await expect(page).toHaveURL(/\/$/);
    await page.getByTestId("range-mode").selectOption("7d");

    const bodyRows = page.locator("tbody tr");
    await expect(bodyRows.first()).toBeVisible({ timeout: 45_000 });
    await expect(
      page.getByRole("columnheader", { name: "Snap Shot Time" }),
    ).toBeVisible();
    await page.screenshot({ path: "test-results/table.png", fullPage: true });

    // Filter by the first machine: every visible row must be that machine.
    const filter = page.getByLabel("Filter Machine");
    const machine = await filter.locator("option").nth(1).textContent();
    expect(machine).toBeTruthy();
    await filter.selectOption(machine!);

    const machineCells = page.locator("tbody tr td:nth-child(3)");
    await expect(machineCells.first()).toHaveText(machine!);
    for (const text of await machineCells.allTextContents()) {
      expect(text).toBe(machine);
    }
    await page.screenshot({ path: "test-results/filtered.png", fullPage: true });

    expect(errors).toEqual([]);
  });
});
