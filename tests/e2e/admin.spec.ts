import { expect, test } from "@playwright/test";
import { ADMIN, adminCreateEvent, eventCard, login, logout, register, uniqueCode } from "./helpers";

test.describe("admin", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
  });

  test("creates, edits, adds seats to and deletes an event", async ({ page }) => {
    const name = await adminCreateEvent(page, { capacity: 30 });

    await page.goto("/admin/events");
    const row = page.getByRole("row").filter({ hasText: name });
    await row.getByRole("link", { name: "Edit" }).click();
    await page.getByLabel("Venue").fill("Renamed Arena");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status")).toContainText("Event updated");

    await page.goto("/admin/events");
    await row.getByRole("button", { name: "Add seats" }).click();
    await page.getByRole("dialog").getByLabel("Seats to add").fill("20");
    await page.getByRole("dialog").getByRole("button", { name: "Add" }).click();
    await expect(row).toContainText("50");

    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete event" }).click();
    await expect(row).toHaveCount(0);
  });

  test("shows the duplicate event code error inline", async ({ page }) => {
    const code = uniqueCode();
    await adminCreateEvent(page, { code });
    await page.goto("/admin/events/new");
    await page.getByLabel("Event code").fill(code.toLowerCase());
    await page.getByRole("button", { name: "Create event" }).click();
    await expect(page.getByText("already used by another event")).toBeVisible();
  });

  test("a normal user cannot see or open admin pages", async ({ page }) => {
    await adminCreateEvent(page);
    await logout(page);
    await register(page);

    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
    await page.goto("/admin/events");
    await expect(page).not.toHaveURL(/\/admin/);
  });
});

test("events page is usable at 360px wide", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await register(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await expect(eventCard(page, "").first().or(page.getByText("No upcoming events"))).toBeVisible();
});
