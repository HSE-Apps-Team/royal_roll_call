import { test as base, expect, type Locator, type Page } from "@playwright/test";

// Shared test setup.
//  - Every page fails its test on an uncaught browser error or a failed server action (a 500),
//    so crashes are caught even when a test doesn't look for them.
//  - actAs() picks the dev account club panels act as (DEV_MODE: the last of /student, /staff,
//    /admin visited, kept in the dev-role cookie).

export type DevRole = "student" | "staff" | "admin";

type Fixtures = { pageErrors: string[] };

export const test = base.extend<Fixtures>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`Uncaught: ${e.message}`));
      page.on("response", (r) => {
        if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.request().method()} ${r.url()}`);
      });
      await use(errors);
      expect(errors, "browser errors during the test").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Club panels act as this dev account from now on. */
export async function actAs(page: Page, role: DevRole) {
  const base = test.info().project.use.baseURL!;
  await page.context().addCookies([{ name: "dev-role", value: role, url: base }]);
}

/** The newest toast with this text. */
export const toast = (page: Page, text: string | RegExp) => page.getByRole("status").filter({ hasText: text }).last();

export const dialog = (page: Page, name?: string | RegExp) =>
  name ? page.getByRole("dialog", { name }) : page.getByRole("dialog");

/** Waits for a page's main content (pages stream in behind Suspense). */
export async function gotoAndWait(page: Page, path: string, heading?: string | RegExp) {
  await page.goto(path);
  if (heading) await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}

/** The roster row for one student on an event's attendance page. */
export const rosterRow = (page: Page, name: string): Locator =>
  page.locator(".attendance-roster-row").filter({ has: page.getByRole("group", { name: `Attendance for ${name}` }) });

/** The status button for one student on an event's attendance page. */
export const statusButton = (page: Page, name: string, status: string) =>
  page.getByRole("group", { name: `Attendance for ${name}` }).getByRole("button", { name: status, exact: true });

export const fullName = (s: { fName: string; lName: string }) => `${s.fName} ${s.lName}`;

/**
 * Opens a page and checks it shows the 404 page. Pages stream, so the HTTP status is already
 * sent (200) by the time the page finds out it doesn't exist; the 404 page is what users see.
 */
export async function expectNotFound(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "This page could not be found." }), path).toBeVisible();
}

/**
 * Turns a custom checkbox or switch on or off the way a person does: by clicking its visible box
 * (the label around the hidden input), then checks it took.
 */
export async function setChecked(input: Locator, on: boolean) {
  if ((await input.isChecked()) !== on) await input.locator("xpath=ancestor::label[1]").click();
  await (on ? expect(input).toBeChecked() : expect(input).not.toBeChecked());
}
