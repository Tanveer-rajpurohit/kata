import { expect, test } from "@playwright/test";
import { login, logout, nav, PASSWORD, register, uniqueEmail } from "./helpers";

test.describe("accounts", () => {
  test("a visitor signs up, is signed in, survives a reload, and logs out", async ({ page }) => {
    const { name } = await register(page);
    await page.reload();
    await expect(nav(page).getByRole("link", { name: "Profile" })).toBeVisible();
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await logout(page);
    await page.goto("/bookings");
    await expect(page).toHaveURL(/\/login\?next=%2Fbookings/);
  });

  test("register shows field errors before calling the server", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Add your name.")).toBeVisible();
    await expect(page.getByText("That doesn't look like an email address.")).toBeVisible();
    await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  });

  test("a taken email is refused with a clear message", async ({ page }) => {
    const { email } = await register(page);
    await logout(page);
    await register(page, email).catch(() => undefined);
    await expect(page.getByText("There's already an account with that email")).toBeVisible();
  });

  test("a wrong password does not say which half was wrong", async ({ page }) => {
    await login(page, uniqueEmail(), PASSWORD);
    await expect(page.getByText("That email and password don't match")).toBeVisible();
  });

  test("login sends you back to the page you were trying to open", async ({ page }) => {
    const { email } = await register(page);
    await logout(page);
    await page.goto("/profile");
    await expect(page).toHaveURL(/next=%2Fprofile/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/profile$/);
  });

  test("a member using the Admin switch is told they have no admin access", async ({ page }) => {
    const { email } = await register(page);
    await logout(page);
    await login(page, email, PASSWORD, "Admin");
    await expect(page.getByText("This account doesn't have admin access")).toBeVisible();
  });

  test("forgot password confirms without revealing whether the account exists", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(uniqueEmail());
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText(/a reset link is on its way/)).toBeVisible();
  });
});
