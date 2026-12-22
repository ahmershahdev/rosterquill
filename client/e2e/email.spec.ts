import { expect, test } from "@playwright/test";
import { readVerificationCode } from "../../tests/email-fixture.mjs";

test.skip(process.env["RQ_TEST_EMAIL"] !== "1", "Requires the isolated local email verification fixture.");

test("local email verification completes the first sign-in with a delivered code", async ({ page }) => {
  const email = "email-verification@rosterquill.test";
  await page.goto("/workspace/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(process.env["RQ_TEST_PASSWORD"]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Check your email." })).toBeVisible();
  await expect(page.getByText("Expires in", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Resend in/ })).toBeDisabled();
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await page.getByLabel("Verification code", { exact: true }).fill(await readVerificationCode(email));
  await page.getByRole("button", { name: "Verify email" }).click();
  await expect(page).toHaveURL(/\/workspace\/overview$/);
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
});
