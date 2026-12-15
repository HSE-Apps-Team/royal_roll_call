import { test, expect, actAs, toast, dialog } from "./helpers/fixtures";
import * as db from "./helpers/db";

// All Clubs (admin and HSE staff), Manage Staff, and Club Config.

const STAFF_EMAIL = "ibennett@hse.k12.in.us"; // the dev staff account, Iroh Bennett

const clubCard = (page: import("@playwright/test").Page, name: string) =>
  page.locator("section.club-card").filter({ has: page.getByRole("heading", { name, exact: true }) });

test.describe("admin", () => {
  test("creates a club, finds it, and deletes it", async ({ page }) => {
    const name = db.testName("Chess");
    await page.goto("/admin/clubs");
    await page.getByRole("button", { name: "Create Club" }).click();
    const create = dialog(page, "Create Club");
    await create.getByLabel("Club Name").fill(`  ${name}  `);
    await create.getByRole("button", { name: "Create Club" }).click();
    await expect(toast(page, `${name} was created.`)).toBeVisible();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();

    const [row] = await db.q<{ club_name: string }>(`select club_name from club_data where club_name = $1`, [name]);
    expect(row?.club_name, "the name is saved trimmed").toBe(name);

    // Search
    await page.getByPlaceholder("Search Clubs").fill(name.slice(3));
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await page.getByPlaceholder("Search Clubs").fill("zzzz no such club zzzz");
    await expect(page.getByText("No clubs match your search.")).toBeVisible();
    await page.getByPlaceholder("Search Clubs").fill(name);

    // Delete
    await clubCard(page, name).getByRole("button", { name: "Delete Club" }).click();
    await dialog(page).getByRole("button", { name: "Delete Club" }).click();
    await expect(toast(page, `${name} deleted.`)).toBeVisible();
    await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
    const [deleted] = await db.q<{ is_deleted: boolean }>(`select is_deleted from club_data where club_name = $1`, [name]);
    expect(deleted.is_deleted).toBe(true);
  });

  test("refuses a blank or duplicate club name", async ({ page }) => {
    const { clubName } = await db.createClub("Dup");
    await page.goto("/admin/clubs");
    await page.getByRole("button", { name: "Create Club" }).click();
    const create = dialog(page, "Create Club");
    const submit = create.getByRole("button", { name: "Create Club" });

    await create.getByLabel("Club Name").fill("   ");
    if (await submit.isEnabled()) {
      await submit.click();
      await expect(create.getByText(/required/i)).toBeVisible();
    }

    await create.getByLabel("Club Name").fill(clubName.toUpperCase());
    await submit.click();
    await expect(create.getByText(/already exists/i)).toBeVisible();
    const rows = await db.q(`select 1 from club_data where lower(club_name) = lower($1) and not is_deleted`, [clubName]);
    expect(rows).toHaveLength(1);
  });

  test("a deleted club's name can be used again", async ({ page }) => {
    const { clubId, clubName } = await db.createClub("Reuse");
    await db.q(`update club_data set is_deleted = true where club_id = $1`, [clubId]);
    await page.goto("/admin/clubs");
    await page.getByRole("button", { name: "Create Club" }).click();
    await dialog(page, "Create Club").getByLabel("Club Name").fill(clubName);
    await dialog(page, "Create Club").getByRole("button", { name: "Create Club" }).click();
    await expect(toast(page, `${clubName} was created.`)).toBeVisible();
  });

  test("assigns and removes staff, and invites outside staff", async ({ page }) => {
    const { clubId, clubName } = await db.createClub("Staffing");
    const invitee = `pw-coach-${Date.now()}@example.com`;
    await page.goto("/admin/clubs");
    await page.getByPlaceholder("Search Clubs").fill(clubName);
    await expect(clubCard(page, clubName).getByText("No Staff Assigned")).toBeVisible();
    await clubCard(page, clubName).getByRole("button", { name: "Manage Staff" }).click();

    const staff = dialog(page, `Staff · ${clubName}`);
    await expect(staff.getByText("No staff assigned yet.")).toBeVisible();

    // Assign an existing staff member
    await staff.getByLabel("Assign Existing Staff").selectOption({ label: "Iroh Bennett" });
    await staff.getByRole("button", { name: "Assign" }).click();
    await expect(staff.getByText(STAFF_EMAIL)).toBeVisible();

    // Outside staff: school addresses and bad emails are refused
    await staff.getByLabel("Add External Staff").fill("someone@hsestudents.org");
    await staff.getByRole("button", { name: "Add", exact: true }).click();
    await expect(staff.getByText(/HSE staff sign in with Microsoft/)).toBeVisible();
    await staff.getByLabel("Add External Staff").fill("not-an-email");
    await staff.getByRole("button", { name: "Add", exact: true }).click();
    // The browser's own email check stops it before anything is sent
    expect(await staff.getByLabel("Add External Staff").evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
    expect(await db.q(`select 1 from staff_invites where club_id = $1`, [clubId])).toHaveLength(0);

    await staff.getByLabel("Add External Staff").fill(invitee);
    await staff.getByRole("button", { name: "Add", exact: true }).click();
    await expect(toast(page, `Invite saved for ${invitee}`)).toBeVisible();
    await expect(staff.getByText(invitee)).toBeVisible();
    await expect(staff.getByText("Invite Sent")).toBeVisible();

    // Withdraw the invite
    await staff.getByRole("button", { name: `Withdraw invite to ${invitee}` }).click();
    await expect(staff.getByText(invitee)).toHaveCount(0);
    const [invite] = await db.q<{ revoked_at: Date | null }>(`select revoked_at from staff_invites where club_id = $1`, [clubId]);
    expect(invite.revoked_at).not.toBeNull();

    // Remove the staff member
    await staff.getByRole("button", { name: "Remove Iroh Bennett" }).click();
    await expect(staff.getByText("No staff assigned yet.")).toBeVisible();
    await staff.getByRole("button", { name: "Done" }).click();
    await expect(clubCard(page, clubName).getByText("No Staff Assigned")).toBeVisible();
  });

  test("renames a club in Club Config", async ({ page }) => {
    const { clubId, clubName } = await db.createClub("Rename");
    await actAs(page, "admin");
    await page.goto(`/club/${clubId}/config`);
    const nameInput = page.getByLabel("Club Name");
    await expect(nameInput).toHaveValue(clubName);

    // Blank is refused
    await nameInput.fill("");
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByText(/Club name is required/)).toBeVisible();

    const renamed = `${clubName} Renamed`;
    await nameInput.fill(renamed);
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(toast(page, "Club config saved.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Club Name")).toHaveValue(renamed);
    await expect(page.getByRole("status", { name: `Currently in ${renamed}’s Club Executive Panel` })).toBeVisible();
  });
});

test.describe("HSE staff", () => {
  test("joins a club, opens its panel, and leaves it", async ({ page }) => {
    const { clubId, clubName } = await db.createClub("Join");
    await page.goto("/staff/clubs");
    await page.getByPlaceholder("Search Clubs").fill(clubName);
    await clubCard(page, clubName).getByRole("button", { name: "Join As Staff" }).click();
    await expect(toast(page, `You're now staff for ${clubName}.`)).toBeVisible();
    await expect(clubCard(page, clubName).getByRole("button", { name: "Open Club Panel" })).toBeVisible();

    // It shows on Staff Home and the panel opens
    await page.goto("/staff");
    await expect(page.getByRole("heading", { name: clubName })).toBeVisible();
    await page.goto(`/club/${clubId}`);
    await expect(page.getByRole("heading", { level: 1, name: clubName })).toBeVisible();

    // Leave
    await page.goto("/staff/clubs");
    await page.getByPlaceholder("Search Clubs").fill(clubName);
    await clubCard(page, clubName).getByRole("button", { name: "Manage Staff" }).click();
    await dialog(page, `Staff · ${clubName}`).getByRole("button", { name: "Leave this club" }).click();
    await dialog(page, `Staff · ${clubName}`).getByRole("button", { name: "Done" }).click();
    await expect(clubCard(page, clubName).getByRole("button", { name: "Join As Staff" })).toBeVisible();
  });

  test("creates a club and is its staff", async ({ page }) => {
    const name = db.testName("Staff Made");
    await page.goto("/staff/clubs");
    await page.getByRole("button", { name: "Create Club" }).click();
    await dialog(page, "Create Club").getByLabel("Club Name").fill(name);
    await dialog(page, "Create Club").getByRole("button", { name: "Create Club" }).click();
    await expect(toast(page, `${name} was created.`)).toBeVisible();
    await page.getByPlaceholder("Search Clubs").fill(name);
    await expect(clubCard(page, name).getByText("Iroh Bennett")).toBeVisible();
    await expect(clubCard(page, name).getByRole("button", { name: "Open Club Panel" })).toBeVisible();
  });

  test("can't manage or delete a club it isn't on", async ({ page }) => {
    const { clubName } = await db.createClub("Not Mine");
    await page.goto("/staff/clubs");
    await page.getByPlaceholder("Search Clubs").fill(clubName);
    const card = clubCard(page, clubName);
    await expect(card.getByRole("button", { name: "Join As Staff" })).toBeVisible();
    await expect(card.getByRole("button", { name: "Delete Club" })).toHaveCount(0);
    await expect(card.getByRole("button", { name: "Manage Staff" })).toHaveCount(0);
  });

  test("sees the clubs it sponsors on Staff Home with member counts", async ({ page }) => {
    const { clubId, clubName } = await db.createClub("Home");
    await db.assignStaff(clubId, STAFF_EMAIL);
    const s = await db.students(40, 3);
    await db.addMembers(clubId, s.map((x) => x.studentId));
    await db.addMembers(clubId, [(await db.students(43, 1))[0].studentId], { active: false });
    await page.goto("/staff");
    const tile = clubCard(page, clubName);
    await expect(tile).toContainText("3 Members");
  });
});
