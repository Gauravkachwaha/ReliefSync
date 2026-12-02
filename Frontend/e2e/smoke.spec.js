import { expect, test } from "@playwright/test";

// Demo accounts come from Backend/scripts/createDemoData.js.
const NGO = { email: "ngo@reliefsync.local", password: "ngo12345" };

test("a citizen can report an emergency and then track it with the saved credentials", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Help arrives faster");

  await page.getByRole("link", { name: "Report an emergency" }).first().click();
  await page.getByLabel("What happened").fill(`E2E smoke ${Date.now()}: family stranded, flood water rising near the river, need a boat`);
  await page.getByRole("button", { name: "Send report" }).click();

  await expect(page.getByRole("heading", { name: "Your report is in" })).toBeVisible();
  const id = (await page.locator("code").nth(0).textContent()).trim();
  const token = (await page.locator("code").nth(1).textContent()).trim();
  expect(id).toMatch(/^RS-/);

  await page.getByRole("link", { name: "Go to tracking" }).click();
  await expect(page.getByRole("textbox", { name: "Complaint ID" })).toHaveValue(id);
  await page.getByLabel("Private tracking token").fill(token);
  await page.getByRole("button", { name: "Check status" }).click();

  await expect(page.getByRole("heading", { name: "Progress" })).toBeVisible();
  await expect(page.getByRole("heading", { name: id })).toBeVisible();
});

test("a wrong tracking token shows a friendly error, not a crash", async ({ page }) => {
  await page.goto("/track?id=RS-000000000000");
  await page.getByLabel("Private tracking token").fill("not-the-token");
  await page.getByRole("button", { name: "Check status" }).click();

  await expect(page.getByRole("alert")).toContainText(/do not match/i);
});

test("an NGO user can log in, can open the offers queue", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(NGO.email);
  await page.getByLabel(/^Password/).fill(NGO.password);
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/ngo$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What needs you now");

  await page.goto("/ngo/case-offers");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cases waiting for your response");
});

test("anonymous visitors are sent to log in when they open an NGO page", async ({ page }) => {
  await page.goto("/ngo/case-offers");
  await expect(page).toHaveURL(/\/login$/);
});

test("navigation works from the keyboard and the menu opens on a phone", async ({ page, isMobile }) => {
  await page.goto("/ngos");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Verified NGOs");

  if (isMobile) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } else {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  }
});
