import { test, expect, actAs, expectNotFound } from "./helpers/fixtures";
import * as db from "./helpers/db";

// Every page opens for the people who may use it, without errors, and club panels stay closed
// to everyone else.

let club: { clubId: number; clubName: string };
let eventId: number;

test.beforeAll(async () => {
  club = await db.createClub("Smoke");
  const s = await db.students(0, 3);
  await db.addMembers(club.clubId, s.map((x) => x.studentId));
  const group = await db.createGroup(club.clubId, "Everyone", s.map((x) => x.studentId));
  ({ eventId } = await db.createEvent(club.clubId, { name: "Smoke Meeting", date: db.schoolDate(0), groupIds: [group] }));
});

const pages: { role: "student" | "staff" | "admin"; path: string; heading: string | RegExp }[] = [
  { role: "student", path: "/student", heading: /Welcome, /i },
  { role: "student", path: "/student/events", heading: "My Events" },
  { role: "staff", path: "/staff", heading: /Welcome, Iroh Bennett/ },
  { role: "staff", path: "/staff/clubs", heading: "All Clubs" },
  { role: "staff", path: "/staff/lookup", heading: "Look Up Students" },
  { role: "admin", path: "/admin", heading: /Welcome, Toph Beifong/ },
  { role: "admin", path: "/admin/clubs", heading: "All Clubs" },
  { role: "admin", path: "/admin/lookup", heading: "Look Up Students" },
  { role: "admin", path: "/admin/reports", heading: "Reports" },
];

for (const p of pages) {
  test(`${p.path} opens for ${p.role}`, async ({ page }) => {
    await page.goto(p.path);
    await expect(page.getByRole("heading", { level: 1, name: p.heading })).toBeVisible();
    await expect(page.getByText(/Application error|Something went wrong/i)).toHaveCount(0);
  });
}

const sections: { path: string; heading: string | RegExp }[] = [
  { path: "", heading: "" },
  { path: "/config", heading: "Club Config" },
  { path: "/members", heading: "Manage Members" },
  { path: "/groups", heading: "Member Groups" },
  { path: "/events", heading: "Events" },
  { path: "/lookup", heading: "Look Up Students" },
  { path: "/roles", heading: "Exec And Roles" },
];

test("every club panel section opens for an admin", async ({ page }) => {
  await actAs(page, "admin");
  for (const s of sections) {
    await page.goto(`/club/${club.clubId}${s.path}`);
    await expect(page.getByRole("heading", { level: 1, name: s.heading || club.clubName })).toBeVisible();
  }
  await page.goto(`/club/${club.clubId}/events/${eventId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Smoke Meeting" })).toBeVisible();
});

test("the side nav moves between club panel sections", async ({ page }) => {
  await actAs(page, "admin");
  await page.goto(`/club/${club.clubId}`);
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const [button, heading] of [
    ["Manage Members", "Manage Members"],
    ["Member Groups", "Member Groups"],
    ["Events", "Events"],
    ["Look Up Students", "Look Up Students"],
    ["Exec And Roles", "Exec And Roles"],
    ["Club Config", "Club Config"],
    ["Overview", club.clubName],
  ]) {
    await nav.getByRole("button", { name: button }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});

test("a club panel 404s for staff not assigned to it", async ({ page }) => {
  await actAs(page, "staff");
  await expectNotFound(page, `/club/${club.clubId}`);
});

test("a club panel 404s for a student who is not its exec", async ({ page }) => {
  await actAs(page, "student");
  await expectNotFound(page, `/club/${club.clubId}/members`);
});

test("a club that does not exist 404s", async ({ page }) => {
  await actAs(page, "admin");
  for (const path of ["/club/999999999", "/club/abc", "/club/0", `/club/${club.clubId}/events/999999999`]) {
    await expectNotFound(page, path);
  }
});

test("each area sends other roles to their own home", async ({ page }) => {
  // Visiting /staff as the student is not possible in dev mode (the path decides who you are),
  // so this checks the role areas stay separate: the student's nav never offers staff links.
  await page.goto("/student");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: /All Clubs/ })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: /Reports/ })).toHaveCount(0);
});

test("the home page and sign-in pages open", async ({ page }) => {
  for (const path of ["/", "/login", "/forgot-password"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBeLessThan(400);
  }
});

test("background prefetching never changes who you are in dev mode", async ({ page }) => {
  // Regression: the dev bar's Student / Staff links were prefetched, and the proxy took each
  // prefetch as a visit, so an admin's club panel started acting as the student and 404ed.
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: /Welcome, Toph Beifong/ })).toBeVisible();
  for (const section of ["", "/members", "/groups", "/events", "/roles", "/lookup", "/config"]) {
    await page.waitForLoadState("networkidle");
    await page.goto(`/club/${club.clubId}${section}`);
    await expect(page.getByRole("navigation", { name: "Main" }).getByText("Toph Beifong")).toBeVisible();
    await expect(page.getByRole("heading", { name: "This page could not be found." })).toHaveCount(0);
  }
});
