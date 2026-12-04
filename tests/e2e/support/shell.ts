import { expect, type Page } from "@playwright/test";

const tabBar = (page: Page) => page.getByRole("navigation", { name: "Navigation principale" });

export async function expectVisitorShell(page: Page): Promise<void> {
  await expect(tabBar(page)).toHaveCount(0);
  await expect(page.getByTestId("visitor-footer")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-shell", "visitor");
}

export async function expectMemberShell(page: Page): Promise<void> {
  await expect(tabBar(page)).toBeVisible();
  await expect(page.getByTestId("visitor-footer")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-shell", "member");
}
