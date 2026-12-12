import { expect, test } from "@playwright/test";
import { ADMIN, adminCreateEvent, eventCard, login, logout, register } from "./helpers";

test.describe("browse, book and cancel", () => {
  let eventName: string;

  test.beforeEach(async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    eventName = await adminCreateEvent(page, { capacity: 20, price: "750" });
    await logout(page);
    await register(page);
  });

  test("a user searches, books 2 tickets, sees them in My tickets and cancels", async ({ page }) => {
    await page.goto("/events");
    await page.getByRole("searchbox", { name: "Search events" }).fill(eventName);
    const card = eventCard(page, eventName);
    await expect(card).toBeVisible();
    await expect(card).toContainText("20 left");

    await card.getByRole("button", { name: "Book" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Tickets").fill("2");
    await expect(dialog).toContainText("₹1,500");
    await dialog.getByRole("button", { name: "Confirm booking" }).click();
    await expect(page.getByRole("status")).toContainText("Booked 2 tickets");

    await page.getByRole("link", { name: "My tickets" }).first().click();
    const row = page.getByRole("row").filter({ hasText: eventName });
    await expect(row).toContainText("Confirmed");
    await expect(row).toContainText("₹1,500");

    await row.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Yes, cancel" }).click();
    await expect(row).toContainText("Cancelled");
    await expect(row.getByRole("button", { name: "Cancel" })).toHaveCount(0);
  });

  test("the ticket picker cannot go above the seats left or the per-user cap", async ({ page }) => {
    await page.goto("/events");
    await eventCard(page, eventName).getByRole("button", { name: "Book" }).click();
    const tickets = page.getByRole("dialog").getByLabel("Tickets");
    await expect(tickets).toHaveAttribute("min", "1");
    await expect(tickets).toHaveAttribute("max", "10");
  });

  test("the confirm button is disabled while the booking request is in flight", async ({ page }) => {
    await page.goto("/events");
    await eventCard(page, eventName).getByRole("button", { name: "Book" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Tickets").fill("1");
    await page.route("**/book", async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.continue();
    });
    const confirm = dialog.getByRole("button", { name: "Confirm booking" });
    await confirm.click();
    await expect(confirm).toBeDisabled();
  });

  test("filters by category", async ({ page }) => {
    await page.goto("/events");
    const categories = page.getByRole("group", { name: "Category" });
    await categories.getByRole("button", { name: /^Theatre/ }).click();
    await expect(eventCard(page, eventName)).toHaveCount(0);
    await categories.getByRole("button", { name: /^Concert/ }).click();
    await expect(eventCard(page, eventName)).toBeVisible();
  });
});

test.describe("unavailable events", () => {
  test("Book is disabled with a reason when an event is sold out", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    const name = await adminCreateEvent(page, { capacity: 1 });
    await logout(page);

    await register(page);
    await page.goto("/events");
    await eventCard(page, name).getByRole("button", { name: "Book" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirm booking" }).click();
    await logout(page);

    await register(page);
    await page.goto("/events");
    const card = eventCard(page, name);
    await expect(card.getByRole("button", { name: /sold out/i })).toBeDisabled();
  });
});
