import { expect, it } from "vitest";

import { fold } from "./fold";

it("drops case, tone marks and đ", () => {
  expect(fold("Vincom Đồng Khởi")).toBe("vincom dong khoi");
});
