import { type APIRequestContext, expect, type Page } from "@playwright/test";

export const WEB_URL = process.env.E2E_WEB_URL ?? "http://localhost:3001";

export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@example.com",
  password: process.env.E2E_ADMIN_PASSWORD ?? "e2e-admin-password-123",
};
export const PASSWORD = "correct-horse-battery";

export const uniqueEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
export const uniqueCode = () => `E2E-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1e3)}`;

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024;

/** The signed-in nav: header links on desktop, bottom tab bar on phones. */
export const nav = (page: Page) => page.getByRole("navigation", { name: isMobile(page) ? "Tabs" : "Main" });

export async function register(page: Page, email = uniqueEmail(), name = "E2E User") {
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).not.toHaveURL(/\/register/);
  // Phones land on the splash home page (no tab bar), so check the signed-in nav on /events.
  await page.goto("/events");
  await expect(nav(page).getByRole("link", { name: "My tickets" })).toBeVisible();
  return { email, password: PASSWORD, name };
}

export async function login(page: Page, email: string, password: string, as: "Member" | "Admin" = "Member") {
  await page.goto("/login");
  // Dev pages hydrate after load; a click before that is lost, so retry until the switch took.
  if (as === "Admin") {
    await expect(async () => {
      await page.getByText("Admin", { exact: true }).click();
      await expect(page.getByRole("button", { name: "Log in as admin" })).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
  }
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: as === "Admin" ? "Log in as admin" : "Log in" }).click();
}

export async function loginAdmin(page: Page) {
  await login(page, ADMIN.email, ADMIN.password, "Admin");
  await expect(page).toHaveURL(/\/admin\/events$/);
}

export async function logout(page: Page) {
  if (!page.url().includes("/admin")) await page.goto("/profile");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
  // Let the client-side redirect finish before the next goto, or two pages briefly overlap.
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Creates an event through the admin UI (optionally with a photo) and returns its name. */
export async function adminCreateEvent(
  page: Page,
  opts: { name?: string; code?: string; capacity?: number; startsInHours?: number; price?: string; photo?: string } = {},
) {
  const name = opts.name ?? `E2E Show ${Date.now()}`;
  await page.goto("/admin/events/new");
  await page.getByLabel("Event code").fill(opts.code ?? uniqueCode());
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Venue").fill("E2E Arena, Mumbai");
  await page.getByLabel("Category").selectOption("concert");
  await page.getByLabel("Starts at").fill(toLocalInput(new Date(Date.now() + (opts.startsInHours ?? 24 * 7) * 3_600_000)));
  await page.getByLabel("Ticket price (₹)").fill(opts.price ?? "500");
  await page.getByLabel("Capacity").fill(String(opts.capacity ?? 50));
  if (opts.photo) await page.locator('input[type="file"]').setInputFiles(opts.photo);
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(page.getByText("Event created")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/events$/);
  return name;
}

export const eventCard = (page: Page, name: string) => page.getByRole("article").filter({ hasText: name });

/** Signed-in search on /events. */
export async function findEvent(page: Page, name: string) {
  await page.goto("/events");
  await page.getByRole("searchbox", { name: "Search events" }).fill(name);
  const card = eventCard(page, name);
  await expect(card).toBeVisible();
  return card;
}

/** Clicks a card's Book button until the dialog opens (the first click can beat hydration). */
export async function openBookDialog(page: Page, name: string) {
  const card = await findEvent(page, name);
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await card.getByRole("button", { name: "Book" }).click();
    await expect(dialog).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  return dialog;
}

export async function bookFromCard(page: Page, name: string, tickets: number, mode: "Confirm booking" | "Hold for 5 minutes" = "Confirm booking") {
  const dialog = await openBookDialog(page, name);
  await dialog.getByLabel("Tickets").fill(String(tickets));
  await dialog.getByRole("button", { name: mode }).click();
  await expect(dialog).toBeHidden();
}

/** A ticket's QR payload, read through the API as its owner (what the phone camera would see). */
export async function ticketCode(request: APIRequestContext, email: string, password: string, bookingId: string) {
  const session = await request.post("/api/auth/login", { data: { email, password }, headers: { Origin: WEB_URL } });
  const { token } = (await session.json()) as { token: string };
  const res = await request.get(`/api/bookings/${bookingId}/ticket`, { headers: { Authorization: `Bearer ${token}` } });
  return ((await res.json()) as { ticket: { code: string } }).ticket.code;
}

/** The admin dashboard row for an event, found through the admin search box. */
export async function adminRow(page: Page, name: string) {
  if (!/\/admin\/events$/.test(page.url())) await page.goto("/admin/events");
  await page.getByRole("searchbox", { name: "Search events" }).fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toBeVisible();
  return row;
}

export const historyRow = (page: Page, name: string) => page.getByRole("table", { name: "My tickets" }).getByRole("row").filter({ hasText: name });
