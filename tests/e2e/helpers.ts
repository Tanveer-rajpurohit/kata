import { expect, type Page } from "@playwright/test";

export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? "admin@example.com",
  password: process.env.E2E_ADMIN_PASSWORD ?? "change-me-admin-password",
};

export const uniqueEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
export const uniqueCode = () => `E2E-${Date.now().toString(36).toUpperCase()}`;

export async function register(page: Page, email = uniqueEmail(), password = "correct-horse-battery") {
  await page.goto("/register");
  await page.getByLabel("Name").fill("E2E User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Upcoming events" })).toBeVisible();
  return { email, password };
}

export async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Upcoming events" })).toBeVisible();
}

// Shoppers log out from Profile; admin pages have Log out in their own bar.
export async function logout(page: Page) {
  if (!page.url().includes("/admin")) await page.goto("/profile");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

// Creates an event through the admin UI and returns its name.
export async function adminCreateEvent(
  page: Page,
  opts: { name?: string; code?: string; capacity?: number; daysAhead?: number; price?: string } = {},
) {
  const name = opts.name ?? `E2E Show ${Date.now()}`;
  const startsAt = new Date(Date.now() + (opts.daysAhead ?? 7) * 86_400_000);
  const local = new Date(startsAt.getTime() - startsAt.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

  await page.goto("/admin/events/new");
  await page.getByLabel("Event code").fill(opts.code ?? uniqueCode());
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Venue").fill("E2E Arena");
  await page.getByLabel("Category").selectOption("concert");
  await page.getByLabel("Starts at").fill(local);
  await page.getByLabel("Ticket price (₹)").fill(opts.price ?? "500");
  await page.getByLabel("Capacity").fill(String(opts.capacity ?? 50));
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(page.getByRole("status")).toContainText("Event created");
  return name;
}

export const eventCard = (page: Page, name: string) => page.getByRole("article").filter({ hasText: name });
