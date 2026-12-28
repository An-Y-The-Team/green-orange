import type { Page } from "@playwright/test";

import { expect, isoDay, test } from "./fixtures";

/**
 * "Giao việc" on the boss's phone, end to end: what she taps has to come out as
 * real phân công rows and as the line for the Zalo group. The rows are checked through the API; the Mini App itself is not driven.
 *
 * Seeded crew 1 and 2 are the two "working" members.
 */
const BAO = "Trần Quốc Bảo";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const pickCrew = (page: Page, name: string) =>
  page
    .getByRole("group", { name: "Người đi" })
    .getByRole("button", { name: new RegExp(name) })
    .click();

test("two people to a known site: phân công, message, board, dashboard", async ({
  page,
  api,
}) => {
  const project = await api.createProject({ name: `Đồng Khởi ${Date.now()}` });

  // Chromium has no share sheet: record what would be handed to it.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        document.title = data.text ?? "";
      },
    });
  });

  await page.goto("/field");
  await page.getByRole("link", { name: "Giao việc" }).first().click();

  // No accents, words out of order: how people type on a phone.
  await page
    .getByRole("searchbox", { name: "Tìm nơi làm" })
    .fill(`khoi dong ${project.code}`);
  await page.getByRole("button", { name: /Đồng Khởi \d+/ }).click();
  await pickCrew(page, BAO);
  const second = page
    .getByRole("group", { name: "Người đi" })
    .getByRole("button")
    .filter({ hasNotText: BAO })
    .first();
  await second.click();
  await page.getByLabel(/Ghi thêm/).fill("tầng 5, chiều");
  await page.getByRole("button", { name: "Giao 2 người" }).click();

  await expect(
    page.getByRole("heading", { name: "Đã giao việc" })
  ).toBeVisible();
  const today = isoDay();
  expect(await api.assignments(project.id)).toEqual([
    expect.objectContaining({ from_date: today, to_date: today }),
    expect.objectContaining({ from_date: today, to_date: today }),
  ]);

  await page.getByRole("button", { name: "Gửi vào nhóm Zalo" }).click();
  await expect(page).toHaveTitle(/tầng 5, chiều\. Làm hôm nay \d\d\/\d\d\.$/);

  // The board: both there, nobody clocked in yet.
  await page.getByRole("link", { name: "Hôm nay", exact: true }).click();
  const row = page.locator("div.rounded-lg", { hasText: "Đồng Khởi" }).filter({
    has: page.locator(`a[href="/projects/${project.id}"]`),
  });
  await expect(row.first()).toContainText("Chưa chấm công");
});

test("undo removes only what that dispatch created", async ({ page, api }) => {
  const project = await api.createProject({ name: `Hủy lượt ${Date.now()}` });
  // The office already put crew 1 there; the boss then sends the same person.
  await api.createAssignment({
    projectId: project.id,
    crewMemberId: 1,
    fromDate: isoDay(-1),
  });

  await page.goto("/field/assign");
  await page.getByRole("searchbox", { name: "Tìm nơi làm" }).fill(project.code);
  await page.getByRole("button", { name: /Hủy lượt \d+/ }).click();
  await page
    .getByRole("group", { name: "Người đi" })
    .getByRole("button")
    .nth(0)
    .click();
  await page
    .getByRole("group", { name: "Người đi" })
    .getByRole("button")
    .nth(1)
    .click();
  await page.getByRole("button", { name: "Đến khi xong" }).click();
  await page.getByRole("button", { name: "Giao 2 người" }).click();
  await expect(
    page.getByRole("heading", { name: "Đã giao việc" })
  ).toBeVisible();
  expect(await api.assignments(project.id)).toHaveLength(2); // not 3: crew 1 was already there

  await page.getByRole("button", { name: /Giao nhầm/ }).click();
  await page.getByRole("button", { name: "Hủy lượt này", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "1. Làm ở đâu?" })
  ).toBeVisible();
  expect(await api.assignments(project.id)).toHaveLength(1);
});

test("a typed place waits for the office", async ({ page }) => {
  const place = `Quán cà phê ${Date.now()}`;

  await page.goto("/field/assign");
  await page.getByRole("searchbox", { name: "Tìm nơi làm" }).fill(place);
  await page.getByRole("button", { name: `Nơi mới: “${place}”` }).click();
  await pickCrew(page, BAO);
  await page.getByRole("button", { name: "Ngày mai" }).click();
  await page.getByRole("button", { name: "Giao 1 người" }).click();
  await expect(page.getByText(/Thợ chỉ thấy trên app sau khi/)).toBeVisible();

  await page.goto("/field");
  await expect(page.getByText(place)).toBeVisible();
});

test("iPhone home-screen icon opens the phone screen", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(await manifest.json()).toMatchObject({
    start_url: "/field",
    display: "standalone",
  });
  const icon = await request.get("/apple-icon");
  expect(icon.headers()["content-type"]).toContain("image/png");
});
