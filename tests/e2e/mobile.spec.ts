import { expect, test } from "@playwright/test";
import { register } from "./helpers";

// Phone layout: a native-style tab bar at the bottom, the desktop links hidden.
test.describe("phone layout", () => {
  test.skip(({ isMobile }) => !isMobile, "phone only");

  test("visitors and members get a bottom tab bar in thumb reach", async ({ page }) => {
    await page.goto("/events");
    const tabs = page.getByRole("navigation", { name: "Tabs" });
    await expect(tabs.getByRole("link")).toHaveText(["Home", "Events", "Log in"]);

    await register(page);
    await expect(tabs.getByRole("link")).toHaveText(["Home", "Events", "My tickets", "Profile"]);
    const box = await tabs.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box!.y + box!.height).toBeGreaterThanOrEqual(viewport.height - 2);

    await tabs.getByRole("link", { name: "My tickets" }).click();
    await expect(page).toHaveURL(/\/bookings/);
    await expect(tabs.getByRole("link", { name: "My tickets" })).toHaveAttribute("aria-current", "page");
  });
});
