import { expect, test, Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

const password = process.env["RQ_TEST_PASSWORD"];
if (!password)
  throw new Error(
    "Set RQ_TEST_PASSWORD to the isolated development account password.",
  );

const responsiveWidths = [320, 390, 768, 1024, 1440];

async function checkResponsive(page: Page, route: string) {
  for (const width of responsiveWidths) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `${route} at ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
}

async function login(page: Page, role: string) {
  await page.goto("/workspace/sign-in");
  if (role === "admin") await capture(page, "sign-in");
  await page.getByLabel("Email address").fill(`${role}@rosterquill.test`);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/overview$/);
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
}

async function capture(page: Page, filename: string) {
  const directory = process.env["RQ_CAPTURE_DIR"];
  if (directory) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: join(directory, `${filename}.jpg`),
      type: "jpeg",
      quality: 86,
    });
  }
}

test("public landing page, mobile navigation and transcript verification", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Good education.Better organized.",
  );
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
    "href",
    "https://rosterquill.ahmershah.dev/",
  );
  await expect(page.locator(".hero-visual img")).toBeVisible();
  await expect(page.locator(".hero-visual img")).toHaveAttribute(
    "src",
    "/assets/campus-solo.webp",
  );
  await expect(
    page.getByRole("link", { name: "Explore the platform" }),
  ).toHaveCount(0);
  await expect(page.locator(".footer-grid > *")).toHaveCount(4);
  await capture(page, "landing");
  await page.setViewportSize({ width: 390, height: 844 });
  await capture(page, "landing-mobile");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.locator(".mobile-menu summary").click();
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("link", { name: "Platform", exact: true })
    .click();
  await expect(page).toHaveURL(/\/platform$/);
  await page
    .getByRole("navigation", { name: "Help and privacy links" })
    .getByRole("link", { name: "Verify transcript", exact: true })
    .click();
  await page.getByLabel("Transcript verification code").fill("invalid-code");
  await page.getByRole("button", { name: "Verify transcript" }).click();
  await expect(page.getByRole("status")).toContainText("invalid");
});

test("all twelve public pages have readable content, canonical URLs and a four-column footer", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const routes = [
    "/",
    "/platform",
    "/admissions",
    "/academics",
    "/attendance",
    "/assessments",
    "/finance",
    "/student-services",
    "/security",
    "/help",
    "/verify",
    "/privacy",
  ];
  for (const route of routes) {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://rosterquill.ahmershah.dev${route}`,
    );
    await expect(page.locator(".footer-grid > *")).toHaveCount(4);
    if (route !== "/")
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toBeVisible();
    expect(await page.locator("main").innerText()).not.toContain(
      "{{BREADCRUMBS}}",
    );
    await checkResponsive(page, route);
    expect(await page.locator(".footer-grid").evaluate(element => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(4);
  }
  await page.goto("/admissions");
  await capture(page, "admissions");
  const captureDirectory = process.env["RQ_CAPTURE_DIR"];
  if (captureDirectory) await page.locator(".site-footer").screenshot({ path: join(captureDirectory, "public-footer.jpg"), type: "jpeg", quality: 86 });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  expect(
    await page
      .locator(".footer-grid")
      .evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(" ").length,
      ),
  ).toBe(2);
  if (captureDirectory) await page.locator(".site-footer").screenshot({ path: join(captureDirectory, "public-footer-mobile.jpg"), type: "jpeg", quality: 86 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await capture(page, "admissions-mobile");
});

test("dark appearance is responsive on every public page and persists through workspace navigation", async ({ page }) => {
  test.setTimeout(300_000);
  const routes = ["/", "/platform", "/admissions", "/academics", "/attendance",
    "/assessments", "/finance", "/student-services", "/security", "/help", "/verify", "/privacy"];
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await checkResponsive(page, `Dark ${route}`);
    if (route === "/") {
      await capture(page, "landing-dark");
      await page.setViewportSize({ width: 390, height: 844 });
      await capture(page, "landing-mobile-dark");
    }
    if (route === "/admissions") await capture(page, "admissions-dark");
  }
  await page.goto("/workspace/sign-in");
  await checkResponsive(page, "Dark sign-in");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await capture(page, "sign-in-dark");
  await page.getByLabel("Email address").fill("admin@rosterquill.test");
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/overview$/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByText("Active students", { exact: true })).toBeVisible();
  await capture(page, "overview-dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await capture(page, "overview-mobile-dark");
  const workspaceRoutes = ["overview", "applicants", "students", "departments", "programs",
    "batches", "courses", "enrollments", "timetable", "attendance", "assessments", "grades",
    "fee-structures", "invoices", "receipts", "requests", "notices", "documents", "accounts",
    "audit", "transcripts", "settings"];
  for (const route of workspaceRoutes) {
    await page.goto(`/workspace/${route}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".loading-panel")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await checkResponsive(page, `Dark workspace/${route}`);
  }
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.getByRole("button", { name: "Light", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
  for (const route of workspaceRoutes) {
    await page.goto(`/workspace/${route}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".loading-panel")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await checkResponsive(page, `Light workspace/${route}`);
  }
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("password strength and visibility controls work on sign-in, settings and account forms", async ({
  page,
}) => {
  await page.goto("/workspace/sign-in");
  await checkResponsive(page, "Light sign-in");
  const passwordInput = page.getByLabel("Password", { exact: true });
  const show = page.getByRole("button", { name: "Show password", exact: true });
  const eyePath = await show.locator("path").getAttribute("d");
  await passwordInput.fill("password");
  await expect(
    page.getByRole("meter", { name: "Password strength" }),
  ).toHaveAttribute("aria-valuetext", "Very weak");
  await show.click();
  await expect(passwordInput).toHaveAttribute("type", "text");
  const hide = page.getByRole("button", { name: "Hide password", exact: true });
  await expect(hide).toHaveAttribute("aria-pressed", "true");
  expect(await hide.locator("path").getAttribute("d")).not.toBe(eyePath);
  await hide.click();
  await expect(passwordInput).toHaveAttribute("type", "password");
  await passwordInput.fill("Cedar!7-lantern~glass?48");
  await expect(
    page.getByRole("meter", { name: "Password strength" }),
  ).toHaveAttribute("aria-valuetext", "Strong");
  await capture(page, "password-strength");
  await page.getByLabel("Email address").fill("admin@rosterquill.test");
  await passwordInput.fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/overview$/);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByLabel("New password", { exact: true }).fill("short");
  await expect(
    page.getByRole("meter", { name: "Password strength" }),
  ).toHaveAttribute("aria-valuetext", "Too short");
  await page
    .getByRole("button", { name: "Show new password", exact: true })
    .click();
  await expect(
    page.getByLabel("New password", { exact: true }),
  ).toHaveAttribute("type", "text");
  await page
    .getByRole("button", { name: "Hide new password", exact: true })
    .click();
  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  await page.getByRole("button", { name: "Add account" }).click();
  await page.locator("#field-password").fill("Cedar!7-lantern~glass?48");
  await expect(
    page.getByRole("meter", { name: "Password strength" }),
  ).toHaveAttribute("aria-valuetext", "Strong");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("administrator can create, find, view, edit and remove a department", async ({
  page,
}) => {
  const code = "UI" + randomUUID().slice(0, 5);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      message.text().includes("Content Security Policy")
    )
      errors.push(message.text());
  });
  await login(page, "admin");
  await expect(
    page.getByText("Active students", { exact: true }),
  ).toBeVisible();
  await capture(page, "overview");
  await page.getByRole("link", { name: "Students", exact: true }).click();
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  await capture(page, "students");
  await page.getByRole("link", { name: "Departments", exact: true }).click();
  await page.getByRole("button", { name: "Add department" }).click();
  await page
    .getByLabel("Department name")
    .fill("Browser verification department");
  await page.getByLabel("Department code").fill(code);
  await page.getByLabel("Description").fill("Synthetic browser test.");
  await page.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByRole("status")).toContainText("Record saved");
  await page.getByRole("searchbox").fill(code);
  await expect(page.getByRole("row")).toHaveCount(2);
  await page
    .getByRole("button", {
      name: "View department Browser verification department",
    })
    .click();
  await page.getByRole("button", { name: "Edit record" }).click();
  await page.getByLabel("Department name").fill("Updated browser department");
  await page.getByRole("button", { name: "Save record" }).click();
  await expect(
    page.getByText("Updated browser department", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "View department Updated browser department" })
    .click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Remove record" }).click();
  await expect(page.getByText("No matching records")).toBeVisible();
  expect(errors).toEqual([]);
});

test("student portal is scoped and responsive", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "student");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(
    page.getByRole("link", { name: "Accounts", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Students", exact: true }).click();
  await expect(page.getByRole("row")).toHaveCount(2);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await capture(page, "student-mobile");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Transcripts", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Verification code" }),
  ).toBeVisible();
  await expect(page.getByLabel("Transcript verification code")).not.toHaveValue(
    "",
  );
});
