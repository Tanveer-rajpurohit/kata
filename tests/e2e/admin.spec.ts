import path from "node:path";
import { expect, test } from "@playwright/test";
import { adminCreateEvent, adminRow, bookFromCard, findEvent, historyRow, loginAdmin, logout, PASSWORD, register, ticketCode, uniqueCode } from "./helpers";

const PHOTO = path.resolve("apps/web/public/images/events/blue-cube.webp");

test.describe("admin", () => {
  test("creates an event with a photo, edits it, adds seats and deletes it", async ({ page }) => {
    await loginAdmin(page);
    const name = await adminCreateEvent(page, { capacity: 30, photo: PHOTO });

    // The photo is served from object storage (MinIO in dev).
    const img = (await findEvent(page, name)).locator("img").first();
    await expect(img).toHaveAttribute("src", /kata-media%2Fevents%2F|kata-media\/events\//);

    await (await adminRow(page, name)).getByRole("link", { name: "Edit" }).click();
    await page.getByLabel("Venue").fill("Renamed Arena, Pune");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Event updated")).toBeVisible();
    const row = await adminRow(page, name);
    await row.getByRole("button", { name: "Add seats" }).click();
    await page.getByRole("dialog").getByLabel("Seats to add").fill("20");
    await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
    await expect(row).toContainText("50");

    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete event" }).click();
    await expect(row).toHaveCount(0);
  });

  test("shows a duplicate event code under the field", async ({ page }) => {
    await loginAdmin(page);
    const code = uniqueCode();
    await adminCreateEvent(page, { code });
    await page.goto("/admin/events/new");
    await page.getByLabel("Event code").fill(code.toLowerCase());
    await page.getByLabel("Name", { exact: true }).fill("Dup");
    await page.getByLabel("Venue").fill("Somewhere");
    await page.getByLabel("Starts at").fill("2030-01-01T20:00");
    await page.getByLabel("Ticket price (₹)").fill("100");
    await page.getByLabel("Capacity").fill("10");
    await page.getByRole("button", { name: "Create event" }).click();
    await expect(page.getByText("Another event already uses that code.")).toBeVisible();
  });

  test("refuses a photo that isn't jpeg, png or webp before uploading", async ({ page }) => {
    await loginAdmin(page);
    await page.goto("/admin/events/new");
    await page.locator('input[type="file"]').setInputFiles({ name: "x.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
    await page.getByRole("button", { name: "Create event" }).click();
    await expect(page.getByText("Use a JPEG, PNG or WebP photo.")).toBeVisible();
  });

  test("a member cannot open admin pages", async ({ page }) => {
    await register(page);
    await page.goto("/admin/events");
    await expect(page).not.toHaveURL(/\/admin/);
  });

  test("door check-in admits, flags re-entry, rejects fakes, and blocks cancel after a scan", async ({ page, request }) => {
    await loginAdmin(page);
    const name = await adminCreateEvent(page, { capacity: 10 });
    await logout(page);

    const { email } = await register(page);
    await bookFromCard(page, name, 2);
    await page.goto("/bookings");
    const href = await historyRow(page, name).getByRole("link", { name: "Ticket" }).getAttribute("href");
    const code = await ticketCode(request, email, PASSWORD, href!.split("/").pop()!);
    await logout(page);

    await loginAdmin(page);
    await (await adminRow(page, name)).getByRole("link", { name: "Scan" }).click();
    const input = page.getByLabel("Or type the Ref from the ticket");
    await input.fill(code);
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByText("Let them in")).toBeVisible();
    await expect(page.getByText("E2E User · admits 2")).toBeVisible();

    // Second scan by the Ref printed under the QR, as door staff would type it.
    await input.fill(href!.split("/").pop()!.slice(-8).toUpperCase());
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByText("Re-entry")).toBeVisible();
    await expect(page.getByText(/Scanned before · scan 2/)).toBeVisible();

    await input.fill("KATA1.00000000-0000-4000-8000-000000000000.forgedforgedforgedforg");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByText("Not a Kata ticket").first()).toBeVisible();
    await logout(page);

    // The member still sees the ticket, but can no longer cancel it.
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto("/bookings");
    await expect(historyRow(page, name).getByRole("link", { name: "Ticket" })).toBeVisible();
    await expect(historyRow(page, name).getByRole("button", { name: "Cancel" })).toHaveCount(0);
  });
});
