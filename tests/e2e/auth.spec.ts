import { expect, test } from "@playwright/test";
import { login, logout, register, uniqueEmail } from "./helpers";

test.describe("authentication", () => {
  test("a new user registers, logs out and logs back in", async ({ page }) => {
    const { email, password } = await register(page);
    await logout(page);
    await login(page, email, password);
    await expect(page.getByRole("navigation")).toContainText(email);
  });

  test("shows a field error for a short password and keeps the typed email", async ({ page }) => {
    const email = uniqueEmail();
    await page.goto("/register");
    await page.getByLabel("Name").fill("Short");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("123");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByText("at least 8 characters")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue(email);
  });

  test("shows one generic message for wrong credentials", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody@example.com");
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("alert")).toHaveText("Incorrect email or password");
  });

  test("redirects a logged-out visitor from protected pages to login", async ({ page }) => {
    await page.goto("/bookings");
    await expect(page).toHaveURL(/\/login/);
  });
});
