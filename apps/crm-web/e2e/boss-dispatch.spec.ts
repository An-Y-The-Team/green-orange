import type { Page } from "@playwright/test";

import { ProjectStage } from "@/app/(dashboard)/projects/enums";

import { displayDay, expect, isoDay, test } from "./fixtures";

/**
 * "Giao việc" on the boss's phone, end to end: what she taps has to come out as
 * real phân công rows, on the office's dashboard, and as the line for the Zalo
 * group. The rows are checked through the API; the Mini App itself is not driven.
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

  await page.goto("/dashboard");
  await expect(page.getByText("Sếp vừa giao")).toBeVisible();
  await expect(
    page.locator(`a[href="/projects/${project.id}"]`, { hasText: BAO })
  ).toBeVisible();
});

test("one sentence fills the form, the site is still hers to tap", async ({
  page,
  api,
}) => {
  const stamp = Date.now();
  const project = await api.createProject({ name: `Lotte Cộng Hoà ${stamp}` });

  await page.goto("/field/assign");
  await page
    .getByRole("textbox", { name: "Nói hoặc gõ một câu" })
    .fill(`Mai cho Bảo với Tèo qua Lotte Cộng Hoà ${stamp} tầng 5 nha`);
  await page.getByRole("button", { name: "Điền vào bên dưới" }).click();

  // What it could not use is said, and nothing can be sent without the site.
  await expect(page.getByText("Chưa hiểu: “Tèo”.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Chọn nơi làm" })
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: /^Nơi mới: “Lotte Cộng Hoà/ })
  ).toBeVisible();
  await page
    .getByRole("button", { name: `Lotte Cộng Hoà ${stamp}` })
    .first()
    .click();

  await expect(
    page
      .getByRole("group", { name: "Người đi" })
      .getByRole("button", { name: new RegExp(BAO) })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel(/Ghi thêm/)).toHaveValue("tầng 5");
  await page.getByRole("button", { name: "Giao 1 người" }).click();
  await expect(
    page.getByRole("heading", { name: "Đã giao việc" })
  ).toBeVisible();
  expect(await api.assignments(project.id)).toEqual([
    expect.objectContaining({
      crew_member_id: 1,
      from_date: isoDay(1),
      to_date: isoDay(1),
    }),
  ]);
});

test("sent day by day to one site: one name, not a double booking", async ({
  page,
  api,
}) => {
  const project = await api.createProject({ stage: ProjectStage.EXECUTION });
  for (const day of [isoDay(-1), isoDay()])
    await api.createAssignment({
      projectId: project.id,
      crewMemberId: 1,
      fromDate: day,
      toDate: day,
    });

  await page.goto(`/projects/${project.id}`);
  await expect(page.getByText("Nhân sự (1)").first()).toBeVisible();
  await expect(page.getByText("Trùng lịch trong công trình")).toHaveCount(0);

  await page.goto(`/projects/${project.id}/print/worker-list`);
  const cell = (name: string) => page.getByRole("cell", { name, exact: true });
  await expect(cell(BAO)).toHaveCount(1);
  await expect(cell(displayDay(isoDay(-1)))).toBeVisible();
  await expect(cell(displayDay(isoDay()))).toBeVisible();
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

test("a typed place waits for the office, then becomes phân công", async ({
  page,
  api,
}) => {
  const project = await api.createProject({ name: `Quán mới ${Date.now()}` });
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

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const waiting = page.locator("div.rounded-lg.border", { hasText: place });
  await expect(waiting.getByText("Chờ bổ sung")).toBeVisible();
  // By label: before hydration the picker's arrow button is a combobox too, and
  // text typed that early is lost, hence the retry.
  const option = page.getByRole("option", { name: new RegExp(project.code) });
  await expect(async () => {
    await waiting.getByLabel("Đây là công trình nào?").fill(project.code);
    await expect(option).toBeVisible({ timeout: 2000 });
  }).toPass();
  await option.click();
  await waiting.getByRole("button", { name: "Gắn vào công trình" }).click();
  await expect(waiting).toHaveCount(0);

  expect(await api.assignments(project.id)).toEqual([
    expect.objectContaining({ from_date: isoDay(1), to_date: isoDay(1) }),
  ]);
  await expect(page.getByText(displayDay(isoDay(1))).first()).toBeVisible();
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
