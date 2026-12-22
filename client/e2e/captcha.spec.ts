import { expect, test, Page } from "@playwright/test";

test.skip(process.env["RQ_TEST_CAPTCHA"] !== "1", "Requires the isolated CAPTCHA verification fixture.");

async function mockGoogle(page: Page) {
  await page.route("https://www.google.com/recaptcha/api.js?**", async (route) => {
    await route.fulfill({
      contentType: "application/javascript",
      body: `(() => {
        const widgets = [];
        window.grecaptcha = {
          render(container, options) {
            const id = widgets.length;
            const widget = { options, token: "" };
            widgets.push(widget);
            if (options.sitekey === "rq-test-v2-site") {
              const button = document.createElement("button");
              button.type = "button";
              button.textContent = "Complete test security check";
              button.addEventListener("click", () => {
                widget.token = "v2:challenge:ok:" + crypto.randomUUID();
                button.textContent = "Security check completed";
              });
              container.append(button);
            }
            return id;
          },
          execute(id, options) {
            if (widgets[id].options.sitekey !== "rq-test-v3-site") throw new Error("Wrong v3 widget");
            return Promise.resolve("v3:" + options.action + ":low:" + crypto.randomUUID());
          },
          getResponse(id) { return widgets[id]?.token || ""; },
          reset(id) { if (widgets[id]) widgets[id].token = ""; }
        };
        window.__rqCaptchaLoaded();
      })();`,
    });
  });
}

test("configured CAPTCHA presents v2 fallback after a low v3 score", async ({ page }) => {
  await mockGoogle(page);
  await page.goto("/workspace/sign-in");
  await page.getByLabel("Email address").fill("admin@rosterquill.test");
  await page.getByLabel("Password", { exact: true }).fill(process.env["RQ_TEST_PASSWORD"]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Complete the security check");
  await page.getByRole("button", { name: "Complete test security check" }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/overview$/);
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await page.goto("/verify");
  await page.getByLabel("Transcript verification code").fill("invalid-test-code");
  await page.getByRole("button", { name: "Verify transcript" }).click();
  await expect(page.getByRole("status")).toContainText("Complete the security check");
  await page.getByRole("button", { name: "Complete test security check" }).click();
  await page.getByRole("button", { name: "Verify transcript" }).click();
  await expect(page.getByRole("status")).toContainText("invalid");
});
