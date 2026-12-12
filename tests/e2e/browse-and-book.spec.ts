import { expect, test } from "@playwright/test";
import { adminCreateEvent, bookFromCard, eventCard, findEvent, historyRow, loginAdmin, logout, nav, openBookDialog, register } from "./helpers";

test.describe("browse, book, hold and cancel", () => {
  let eventName: string;

  test.beforeEach(async ({ page }) => {
    await loginAdmin(page);
    eventName = await adminCreateEvent(page, { capacity: 20, price: "750" });
    await logout(page);
  });

  // Visitors see a teaser: the next 20 events, server-rendered. Signing in unlocks search.
  test("a visitor sees upcoming events and is sent to log in to book", async ({ page }) => {
    await page.goto("/events");
    const card = page.getByRole("article").first();
    await expect(card).toBeVisible();
    await expect(page.getByText(/Log in to search everything/)).toBeVisible();
    await expect(async () => {
      await card.getByRole("button", { name: "Book" }).click();
      await expect(page).toHaveURL(/\/login/, { timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
    await expect(page).toHaveURL(/\/login\?next=(%2F|\/)events(%2F|\/)/);
  });

  test("a member searches, books 2 tickets, opens the ticket and cancels", async ({ page }) => {
    await register(page);
    const card = await findEvent(page, eventName);
    await expect(card).toContainText("20 left");

    await bookFromCard(page, eventName, 2);
    await expect(page.getByText(`Booked 2 tickets for ${eventName}`)).toBeVisible();
    await expect(eventCard(page, eventName)).toContainText("18 left");

    await nav(page).getByRole("link", { name: "My tickets" }).click();
    const row = historyRow(page, eventName);
    await expect(row).toContainText("Confirmed");
    await expect(row).toContainText("₹1,500");

    await row.getByRole("link", { name: "Ticket" }).click();
    await expect(page.getByRole("img", { name: /Ticket QR code/ })).toBeVisible();
    await expect(page.getByText("E2E User")).toBeVisible();
    await expect(page.getByRole("button", { name: /Save|Download/ })).toBeVisible();

    await page.goBack();
    await historyRow(page, eventName).getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Yes, cancel" }).click();
    await expect(historyRow(page, eventName)).toContainText("Cancelled");
    await expect(historyRow(page, eventName).getByRole("button", { name: "Cancel" })).toHaveCount(0);
  });

  test("a hold shows a live countdown and can be confirmed", async ({ page }) => {
    await register(page);
    await bookFromCard(page, eventName, 3, "Hold for 5 minutes");
    await expect(page.getByText(/held for five minutes/).first()).toBeVisible();

    await page.goto("/bookings");
    const hold = page.getByRole("region", { name: eventName });
    await expect(hold).toContainText(/[0-4]:[0-5]\d/);
    await page.getByRole("button", { name: "Confirm 3 tickets" }).click();
    await expect(page.getByText(`Confirmed 3 tickets for ${eventName}`)).toBeVisible();
    await expect(historyRow(page, eventName)).toContainText("Confirmed");
  });

  test("a released hold puts the seats back on sale", async ({ page }) => {
    await register(page);
    await bookFromCard(page, eventName, 4, "Hold for 5 minutes");
    await page.goto("/bookings");
    await page.getByRole("button", { name: "Release" }).click();
    await expect(page.getByText("Hold released")).toBeVisible();
    await expect(historyRow(page, eventName)).toContainText("Released");
    await expect(await findEvent(page, eventName)).toContainText("20 left");
  });

  test("a second hold on the same event points to the first one", async ({ page }) => {
    await register(page);
    await bookFromCard(page, eventName, 1, "Hold for 5 minutes");
    const dialog = await openBookDialog(page, eventName);
    await dialog.getByRole("button", { name: "Hold for 5 minutes" }).click();
    await expect(dialog.getByText(/already have seats held/)).toBeVisible();
  });

  test("the ticket picker stops at the per-person cap", async ({ page }) => {
    await register(page);
    const tickets = (await openBookDialog(page, eventName)).getByLabel("Tickets");
    await expect(tickets).toHaveAttribute("max", "10");
  });

  test("bookings are not cancellable inside the last 5 hours", async ({ page }) => {
    await loginAdmin(page);
    const soon = await adminCreateEvent(page, { startsInHours: 4 });
    await logout(page);
    await register(page);
    await bookFromCard(page, soon, 1);
    await page.goto("/bookings");
    await expect(historyRow(page, soon)).toContainText("Confirmed");
    await expect(historyRow(page, soon).getByRole("button", { name: "Cancel" })).toHaveCount(0);
  });
});
