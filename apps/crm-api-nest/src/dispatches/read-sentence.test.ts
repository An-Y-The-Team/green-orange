// What must not regress: nobody is ticked and no day is set unless the sentence
// has one meaning, and words the reader cannot use are shown, not dropped.
// Made-up names; the real messages never enter this repo (it is public).
import { describe, expect, test } from "bun:test";

import { readSentence } from "./read-sentence";

const TODAY = "2026-12-28"; // a Monday
const ROSTER = [
  { id: 1, name: "Nguyễn Văn Hiếu" },
  { id: 2, name: "Trần Văn Nam" },
  { id: 3, name: "Phạm Minh Tú" },
  { id: 4, name: "Đỗ Bình An" },
  { id: 5, name: "Lê Quốc Bảo" },
  { id: 6, name: "Võ Anh Khoa" },
];
const SECOND_NAM = { id: 7, name: "Lê Hoàng Nam" };
const MAI = { id: 8, name: "Trần Thị Mai" };
const job = (
  id: number,
  name: string,
  location_name: string,
  address: string
) => ({ id, name, location_name, address });
const JOBS = [
  job(10, "Vệ sinh văn phòng", "Vincom Đồng Khởi", "72 Lê Thánh Tôn, Quận 1"),
  job(11, "Cải tạo tầng 12", "Bitexco", "2 Hải Triều, Quận 1"),
  job(12, "Cải tạo tầng 15", "Bitexco", "2 Hải Triều, Quận 1"),
  job(13, "Thi công", "An Phú Plaza", "117 Nam Kỳ Khởi Nghĩa, Quận 3"),
  job(14, "Tháo dỡ", "Chợ Bến Thành", "Lê Lợi, Quận 1"),
];
const read = (text: string, roster = ROSTER, today = TODAY) =>
  readSentence({ text, today, roster, jobs: JOBS });
const ticked = (text: string, roster = ROSTER) =>
  read(text, roster)
    .people.filter(({ certain }) => certain)
    .flatMap(({ options }) => options);
const dateIn = (text: string, today = TODAY) =>
  read(text, ROSTER, today).day?.date;

test("the sentence from the plan fills everything", () => {
  expect(
    read("Hiếu với Nam qua Vincom Đồng Khởi tầng 5 chiều nay nhé")
  ).toEqual({
    people: [
      { text: "Hiếu", options: [1], certain: true },
      { text: "Nam", options: [2], certain: true },
    ],
    place: { text: "Vincom Đồng Khởi", options: [10] },
    many_places: false,
    day: { text: "chiều nay", date: TODAY },
    until_done: false,
    note: "tầng 5, chiều",
    unknown: [],
  });
});

test.each([
  ["hieu voi nam qua vincom dong khoi chieu nay"],
  ["Chiều nay Hiếu, Nam qua Vincome Đồng Khởi"],
  ["Vincom Đồng Khởi: Hiếu + Nam, chiều nay"],
  ["Cho anh Hiếu và thằng Nam sang Vincom Đồng Khởi chiều nay"],
  ["Hiếu Nam Vincom Đồng Khởi chiều nay"],
  ["Hiếu ơi, chiều nay với Nam qua bên chỗ Vincom Đồng Khởi giúp chị nha"],
])("same meaning: %s", (text) => {
  const reading = read(text);
  expect(ticked(text)).toEqual([1, 2]);
  expect(reading.place?.options[0]).toBe(10);
  expect(reading.day?.date).toBe(TODAY);
});

describe("which day", () => {
  test.each([
    ["Hiếu mai qua Bitexco", "2026-12-29"],
    ["tối mai Hiếu qua Bitexco", "2026-12-29"],
    ["Hiếu ngày mốt qua Bitexco", "2026-12-30"],
    ["thứ 5 Hiếu qua Bitexco", "2026-12-31"],
    ["thứ năm Hiếu qua Bitexco", "2026-12-31"],
    ["chủ nhật Hiếu qua Bitexco", "2027-01-03"],
    ["thứ 2 tuần sau Hiếu qua Bitexco", "2027-01-04"],
    ["thứ 5 tuần sau Hiếu qua Bitexco", "2027-01-07"],
    ["Hiếu qua Bitexco 2/1", "2027-01-02"],
    ["29/12 Hiếu qua Bitexco", "2026-12-29"],
    ["ngày 5 Hiếu qua Bitexco", "2027-01-05"],
    ["mai 29/12 Hiếu qua Bitexco", "2026-12-29"],
  ])("%s → %s", (text, date) => {
    expect(dateIn(text)).toBe(date);
    expect(ticked(text)).toEqual([1]);
  });

  test.each([
    ["thứ 2 Hiếu qua Bitexco"], // said on a Monday
    ["Hiếu qua Bitexco mai với mốt"],
    ["Hiếu qua Bitexco từ mai tới thứ 6"],
    ["mai mốt Hiếu qua Bitexco"],
    ["cuối tuần Hiếu qua Bitexco"],
    ["Hiếu qua Bitexco ngày 25/12"], // past
    ["Hiếu qua Bitexco ngày 31/2"],
    ["T5 Hiếu qua Bitexco"],
    ["thu nam Hiếu qua Bitexco"],
    ["hôm qua Hiếu qua Bitexco"],
    ["Hiếu qua Bitexco 3 ngày"],
    ["mai Hiếu qua Bitexco 2 tuần"],
    ["Hiếu qua Bitexco tuần này"],
    ["Hiếu qua Bitexco hết tuần"],
    ["Hiếu qua Bitexco tới mai"],
    ["Hiếu qua Bitexco trước thứ 6"],
    ["Hiếu qua Bitexco sau thứ 4"],
    ["Hiếu qua Bitexco đến hết thứ 6"],
    ["Hiếu qua Bitexco 29-30/12"],
    ["Hiếu qua Bitexco 29 và 30/12"],
    ["Hiếu qua Bitexco ngày 29-30"],
    ["Hiếu qua Bitexco 29/12 đến 31/12"],
    ["Hiếu qua Bitexco 29-12"],
    ["Hiếu qua Bitexco 29.12"],
    ["Hiếu qua Bitexco 25/12"],
    ["Hiếu qua Bitexco 5 tháng 1"],
    ["mùng 5 Hiếu qua Bitexco"],
  ])("not settled by the words: %s", (text) => {
    expect(dateIn(text)).toBeNull();
    expect(read(text).place?.text ?? "Bitexco").toBe("Bitexco");
  });

  test.each([
    ["29/12 cho Hiếu qua Bitexco"],
    ["Hiếu 29/12 ở Bitexco"],
    ["Hiếu qua Bitexco tầng 5, 29/12"],
    ["Hiếu qua Bitexco ngày 29, 2 người"],
  ])("a firm date stays firm: %s", (text) => {
    expect(dateIn(text)).toBe("2026-12-29");
  });

  test.each([
    ["Hiếu qua 9-11 Lê Lợi", "9-11 Lê Lợi"],
    ["Hiếu qua hẻm 12/7, quận 3", "hẻm 12/7, quận 3"],
  ])("a house number is not a day: %s", (text, place) => {
    expect(read(text)).toMatchObject({ day: null, place: { text: place } });
  });

  test("no day named, and things that only look like one", () => {
    expect(read("Hiếu qua Bitexco").day).toBeNull();
    expect(read("Hiếu qua 12/1 Lê Duẩn").day).toBeNull();
    expect(read("Hiếu qua 12/1 Lê Duẩn").place?.text).toBe("12/1 Lê Duẩn");
  });

  test("tuần sau on a Sunday is not settled", () => {
    expect(dateIn("thứ 2 tuần sau Hiếu qua Bitexco", "2027-01-03")).toBeNull();
  });

  test("a worker or a street called Mai is not tomorrow", () => {
    expect(read("chị Mai qua Bitexco", [...ROSTER, MAI])).toMatchObject({
      day: null,
      people: [{ options: [8], certain: true }],
    });
    expect(read("mai Hiếu qua Bitexco", [...ROSTER, MAI]).day?.date).toBeNull();
    expect(ticked("mai Hiếu qua Bitexco", [...ROSTER, MAI])).not.toContain(8);
    expect(dateIn("Hiếu qua Mai Chí Thọ")).toBeNull();
  });

  test("đến khi xong", () => {
    expect(read("Hiếu qua Bitexco từ mai tới khi xong")).toMatchObject({
      until_done: true,
      day: { date: "2026-12-29" },
    });
    expect(read("Hiếu qua Bitexco mai").until_done).toBe(false);
  });
});

describe("who", () => {
  test("a shared name is asked about, a fuller name is not", () => {
    const roster = [...ROSTER, SECOND_NAM];
    expect(read("Nam qua Bitexco", roster).people).toEqual([
      { text: "Nam", options: [2, 7], certain: false },
    ]);
    expect(ticked("Hoàng Nam qua Bitexco", roster)).toEqual([7]);
  });

  test("not ticked: negation, orders, names inside a site", () => {
    expect(ticked("thôi Nam khỏi qua Bitexco")).toEqual([]);
    expect(ticked("Hiếu qua Bitexco, Nam nghỉ")).toEqual([]);
    expect(ticked("bảo Hiếu qua Bitexco")).not.toContain(5);
    expect(ticked("Nam Kỳ Khởi Nghĩa: Hiếu")).toEqual([1]);
    expect(ticked("An Phú: Hiếu")).toEqual([1]);
    expect(ticked("An Khánh, Hiếu")).toEqual([1]);
  });

  test.each([
    ["Mai Hiếu qua Bitexco, Nam ở nhà", [1], "ở nhà"],
    ["Hiếu về, mai Nam qua Bitexco", [2], "về"],
    ["Hiếu về mai Nam qua Bitexco", [2], "về"],
    ["Hiếu về rồi Nam qua Bitexco", [2], "về"],
  ])("who stays behind is asked about: %s", (text, ids, word) => {
    expect(ticked(text)).toEqual(ids);
    expect(read(text).unknown).toEqual([word]);
  });

  test("a place word with the place further on is not a warning", () => {
    for (const text of [
      "Hiếu đi với Nam qua Bitexco",
      "Hiếu Nam đi làm ở tầng 5 Bitexco",
    ]) {
      expect(ticked(text)).toEqual([1, 2]);
      expect(read(text).unknown).toEqual([]);
    }
  });

  test("an order not to go is not a worker called Dũng or Huy", () => {
    const roster = [
      ...ROSTER,
      { id: 9, name: "Đỗ Tiến Dũng" },
      { id: 10, name: "Võ Quang Huy" },
    ];
    expect(ticked("Đừng cho Hiếu qua Bitexco mai", roster)).toEqual([]);
    expect(ticked("Hủy Hiếu qua Bitexco mai", roster)).toEqual([]);
    expect(ticked("dung cho hieu qua bitexco mai", roster)).toEqual([]);
    expect(ticked("Dũng với Huy qua Bitexco mai", roster)).toEqual([9, 10]);
  });

  test("an everyday word that is also a name is asked about", () => {
    const roster = [...ROSTER, { id: 9, name: "Lý Văn Sơn" }];
    expect(ticked("tu mai Hiếu qua Bitexco")).toEqual([1]);
    expect(ticked("Bao hieu qua bitexco mai")).toEqual([1]);
    expect(ticked("Hiếu sơn ở Bitexco mai", roster)).toEqual([1]);
    expect(ticked("Hiếu với Sơn qua Bitexco mai", roster)).toEqual([1, 9]);
  });

  test("a worker called Sang is not the verb sang", () => {
    const roster = [...ROSTER, { id: 9, name: "Bùi Thanh Sang" }];
    expect(ticked("Hiếu với Sang qua Bitexco", roster)).toEqual([1, 9]);
    expect(ticked("nhờ Sang qua Bitexco", roster)).toEqual([9]);
    expect(ticked("Hiếu sang Bitexco", roster)).toEqual([1]);
    expect(ticked("Sang Bitexco có Hiếu", roster)).toEqual([]);
  });

  test("names said straight after the site are asked about, not lost", () => {
    expect(read("mai qua Vincom Đồng Khởi Hiếu với Tú")).toMatchObject({
      place: { text: "Vincom Đồng Khởi", options: [10] },
      people: [
        { options: [1], certain: false },
        { options: [3], certain: true },
      ],
    });
  });

  test("all caps", () => {
    expect(ticked("HIẾU VỚI NAM QUA BITEXCO MAI")).toEqual([1, 2]);
    expect(dateIn("HIẾU VỚI NAM QUA BITEXCO MAI")).toBe("2026-12-29");
  });

  test("people nobody knows are handed back", () => {
    expect(read("Hiếu + 1 thợ mới qua Bitexco").unknown).toEqual(["1 thợ mới"]);
    expect(read("Tèo với Hiếu qua Bitexco").unknown).toEqual(["Tèo"]);
    expect(read("mai 2 đứa qua chỗ hôm bữa làm tiếp")).toMatchObject({
      people: [],
      place: null,
      day: { date: "2026-12-29" },
      unknown: ["2 đứa", "hôm bữa"],
    });
    expect(ticked("Hiếu qua phụ anh Tú ở Bitexco")).not.toContain(3);
  });
});

describe("where", () => {
  test("a site the CRM does not have keeps her words", () => {
    expect(read("Hiếu qua Landmark 81 tầng 3 mai")).toMatchObject({
      place: { text: "Landmark 81", options: [] },
      note: "tầng 3",
      people: [{ certain: true }],
    });
    expect(read("Hiếu qua 15 Lê Văn Sỹ, quận 3 mai").place?.text).toBe(
      "15 Lê Văn Sỹ, quận 3"
    );
  });

  test("words after the site do not hide it", () => {
    expect(read("Hiếu qua An Phú lấy đồ").place).toEqual({
      text: "An Phú lấy đồ",
      options: [13],
    });
  });

  test("the floor ranks two jobs in one building", () => {
    expect(read("Hiếu qua Bitexco tầng 15").place?.options).toEqual([12, 11]);
  });

  test("Bến Thành keeps its bến, with and without accents", () => {
    expect(read("Hiếu qua chợ Bến Thành").place?.options[0]).toBe(14);
    expect(read("hieu qua cho ben thanh").place?.options[0]).toBe(14);
  });

  test.each([
    ["Khoa ở Bitexco, Bảo qua Vincom Đồng Khởi"],
    ["Hiếu qua Bitexco, Nam qua Landmark 81"],
    ["Hiếu qua Bitexco rồi qua Vincom Đồng Khởi"],
  ])("two sites, nobody is ticked: %s", (text) => {
    expect(read(text).many_places).toBe(true);
    expect(ticked(text)).toEqual([]);
  });

  test("one site named in two halves is one site", () => {
    expect(read("Vincom, Đồng Khởi: Hiếu")).toMatchObject({
      many_places: false,
      place: { options: [10] },
    });
  });
});

test("clock times go to the note, and never eat a name", () => {
  expect(read("7h30 sáng mai Hiếu qua Bitexco").note).toBe("7h30, sáng");
  expect(read("Hiếu qua Bitexco tới 5h").note).toBe("tới 5h");
  expect(read("Hiếu, Tú mai 7h qua Bitexco").note).toBe("7h");
  expect(ticked("Hiếu, Tú mai 7h qua Bitexco")).toEqual([1, 3]);
});

test("nothing useful in it", () => {
  expect(read("ok em")).toMatchObject({ people: [], place: null, day: null });
  expect(read("!!!").people).toEqual([]);
});
