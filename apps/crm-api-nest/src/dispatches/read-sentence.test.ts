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
    groups: [
      {
        place: { text: "Vincom Đồng Khởi", options: [10], certain: true },
        people: [
          { text: "Hiếu", options: [1], certain: true },
          { text: "Nam", options: [2], certain: true },
        ],
        length: null,
        floor: "tầng 5",
      },
    ],
    start: { text: "chiều nay", date: TODAY },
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

// "Hiếu qua Vincom, Tú qua Bitexco": one entry per site, which the one-site
// form does not use. `1?` is a person who is asked about.
describe("several sites", () => {
  const SITES = [
    job(20, "Vệ sinh", "Vincom", "72 Lê Thánh Tôn"),
    job(21, "Vệ sinh", "Bitexco", "2 Hải Triều"),
    job(22, "Vệ sinh", "Lotte", "54 Liễu Giai"),
  ];
  const groups = (text: string, spoken = false, roster = ROSTER) =>
    readSentence({ text, today: TODAY, roster, jobs: SITES, spoken }).groups;
  const plan = (text: string, spoken = false, roster = ROSTER) =>
    groups(text, spoken, roster).map(({ place, people }) =>
      `${place?.options.join("/") ?? "-"}: ${people
        .map(({ options, certain }) => options.join("/") + (certain ? "" : "?"))
        .join(" ")}`.trim()
    );

  test.each([
    ["Hiếu qua Vincom, Tú qua Bitexco, Khoa ở lại Lotte"],
    ["Vincom: Hiếu. Bitexco: Tú. Lotte: Khoa"],
    ["Hiếu Vincom, Tú Bitexco, Khoa Lotte"],
    ["hiếu qua vincom tú qua bitexco khoa ở lại lotte"],
    ["HIẾU QUA VINCOM TÚ QUA BITEXCO KHOA Ở LẠI LOTTE"],
  ])("each worker to their own site: %s", (text) => {
    expect(plan(text)).toEqual(["20: 1", "21: 3", "22: 6"]);
  });

  test("a site named first and again later is one site", () => {
    const text =
      "mai làm Vincom với Bitexco, Hiếu Nam qua Vincom chừng ba ngày, Tú qua Bitexco";
    expect(plan(text)).toEqual(["20: 1 2", "21: 3"]);
    expect(plan(text.toLowerCase().replaceAll(",", ""))).toEqual([
      "20: 1 2",
      "21: 3",
    ]);
  });

  test("a site with nobody yet is kept, so she can be asked who goes", () => {
    expect(plan("mai làm Vincom với Bitexco")).toEqual(["20:", "21:"]);
    expect(plan("Hiếu với Nam")).toEqual(["-: 1 2"]);
    expect(plan("ok em")).toEqual([]);
  });

  test("asked about when the words fit two sites", () => {
    // Both at both, or one each?
    expect(plan("Hiếu Nam qua Vincom với Bitexco")).toEqual([
      "20: 1? 2?",
      "21: 1? 2?",
    ]);
    // Hiếu at Vincom and only Nam to Bitexco, or both to Bitexco?
    expect(plan("Vincom: Hiếu, Nam qua Bitexco")).toEqual(["20:", "21: 1? 2?"]);
    // Changed her mind, or two sites in one day?
    expect(plan("Hiếu qua Vincom, Hiếu qua Bitexco")).toEqual([
      "20: 1?",
      "21: 1?",
    ]);
    expect(plan("Hiếu qua Vincom, Nam qua Bitexco, Tú")).toEqual([
      "20: 1",
      "21: 2 3?",
    ]);
    expect(plan("Hiếu qua Vincom, Nam khỏi qua Bitexco")).toEqual([
      "20: 1?",
      "21: 2?",
    ]);
  });

  test("“với” after a site may belong to that site or start the next part", () => {
    expect(plan("Hiếu qua Vincom với Nam, Tú qua Bitexco")).toEqual([
      "20: 1 2?",
      "21: 3",
    ]);
    expect(plan("hiếu qua vincom với nam qua bitexco")).toEqual([
      "20: 1",
      "21: 2?",
    ]);
  });

  test("with no verb and no commas nobody is placed for sure", () => {
    expect(plan("vincom thì hiếu bitexco thì tú lotte thì khoa")).toEqual([
      "20:",
      "21: 1?",
      "22: 3? 6?",
    ]);
    // "mai" may be a worker, which must not shift everybody by one site.
    expect(
      plan("mai Vincom: Hiếu, Bitexco: Tú, Lotte: Khoa", false, [
        ...ROSTER,
        MAI,
      ])
    ).toEqual(["20: 8? 1?", "21: 3", "22: 6"]);
  });

  test.each([
    ["Vincom thì Hiếu, Bitexco thì Tú"],
    ["Hiếu qua Vincom còn Tú qua Bitexco"],
    ["Vincom 1 người Hiếu, Bitexco 1 người Tú"],
    ["Hiếu qua Vincom, Tú cũng qua Bitexco"],
  ])("small words do not lose anybody: %s", (text) => {
    expect(plan(text).map((line) => line.replace("?", ""))).toEqual([
      "20: 1",
      "21: 3",
    ]);
  });

  test("a name it could not place is handed back, not dropped", () => {
    // Two jobs at Bitexco in JOBS, one in SITES.
    const text = "Hiếu qua Bitexco lấy đồ giùm Khoa nha";
    expect(read(text).unknown).toEqual(["Bitexco lấy đồ giùm Khoa"]);
    expect(
      readSentence({ text, today: TODAY, roster: ROSTER, jobs: SITES }).unknown
    ).toEqual(["lấy đồ giùm Khoa"]);
  });

  test("two days in one sentence are asked about, also with a worker Mai", () => {
    const text = "mai Hiếu qua Vincom, mốt Tú qua Bitexco";
    const start = (roster: typeof ROSTER) =>
      readSentence({ text, today: TODAY, roster, jobs: SITES }).start?.date;
    expect(start(ROSTER)).toBeNull();
    expect(start([...ROSTER, MAI])).toBeNull();
  });

  test("a building that starts like a worker is still the building", () => {
    const jobs = [...SITES, job(23, "Vệ sinh", "An Phú Plaza")];
    const text = "an phú plaza hiếu nam vincom thì tú";
    const { groups } = readSentence({
      text,
      today: TODAY,
      roster: ROSTER,
      jobs,
    });
    expect(groups.map(({ place }) => place?.options)).toEqual([[23], [20]]);
    expect(
      groups
        .flatMap(({ people }) => people)
        .some(({ options }) => options[0] === 4)
    ).toBe(false);
  });

  test("a long list of names does not keep the server busy", () => {
    const jobs = Array.from({ length: 400 }, (_, i) =>
      job(100 + i, "Vệ sinh", `Vincom ${i}`, `${i} Nguyễn Huệ`)
    );
    const text = "hiếu nam tú khoa ".repeat(29);
    const began = performance.now();
    readSentence({ text, today: TODAY, roster: ROSTER, jobs });
    // About 30 ms. It was 40 s when every name was also tried as a site.
    expect(performance.now() - began).toBeLessThan(2000);
  });

  test("a floor stays with its own site", () => {
    const text = "Hiếu qua tầng 12 Bitexco, Nam qua tầng 15 Bitexco";
    const read = readSentence({
      text,
      today: TODAY,
      roster: ROSTER,
      jobs: JOBS,
    });
    expect(
      read.groups.map(({ place, floor, people }) => [
        place?.options[0],
        floor,
        people[0].options[0],
      ])
    ).toEqual([
      [11, "tầng 12", 1],
      [12, "tầng 15", 2],
    ]);
  });

  test("the one-site form still ticks nobody", () => {
    const text = "Hiếu qua Vincom, Tú qua Bitexco";
    const read = readSentence({
      text,
      today: TODAY,
      roster: ROSTER,
      jobs: SITES,
    });
    expect(read.many_places).toBe(true);
    expect(read.people.some(({ certain }) => certain)).toBe(false);
  });

  describe("how long", () => {
    const lengths = (text: string) => groups(text).map(({ length }) => length);

    test.each([
      ["Hiếu qua Vincom 3 ngày", 3],
      ["Hiếu qua Vincom chừng ba ngày", 3],
      ["ba ngày Hiếu qua Vincom", 3],
      ["Hiếu qua Vincom mười ngày", 10],
      ["Hiếu qua Vincom ba bốn ngày", null],
      ["Hiếu qua Vincom 3-4 ngày", null],
      ["Hiếu qua Vincom mười hai ngày", null],
      ["Hiếu qua Vincom hơn 3 ngày", null],
      ["Hiếu qua Vincom ba ngày nữa", null],
      ["Hiếu qua Vincom 0 ngày", null],
    ])("%s → %p", (text, days) => {
      expect(lengths(text)).toEqual([{ text: expect.any(String), days }]);
      expect(plan(text)).toEqual(["20: 1"]);
      // The form holds one day or "đến khi xong": it must keep asking.
      expect(read(text).day?.date).toBeNull();
    });

    test("each site has its own, and the first day is still read", () => {
      const text = "từ mai Hiếu qua Vincom 3 ngày, Tú qua Bitexco hai ngày";
      expect(lengths(text).map((length) => length?.days)).toEqual([3, 2]);
      expect(read(text).start?.date).toBe("2026-12-29");
      expect(lengths("Hiếu qua Vincom, Tú qua Bitexco 2 ngày")[0]).toBeNull();
    });

    test("“3 ngày mai”: three days, or the 3 of something else and tomorrow", () => {
      expect(read("Hiếu qua Vincom 3 ngày mai").day?.date).toBeNull();
      expect(
        read("hiếu qua vincom ba ngày mai tú qua bitexco").start?.date
      ).toBeNull();
      expect(read("Hiếu qua Vincom lầu 3 ngày mai").day?.date).toBe(
        "2026-12-29"
      );
    });

    test("a worker called Năm is not lost in “năm sáu ngày”", () => {
      const roster = [...ROSTER, { id: 9, name: "Lê Văn Năm" }];
      const text = "vincom hiếu năm sáu ngày";
      const said = readSentence({ text, today: TODAY, roster, jobs: SITES });
      expect(said.unknown).toEqual(["năm sáu ngày"]);
    });

    test("“ngày mai” right after a length", () => {
      expect(
        lengths("hiếu qua vincom làm 3 ngày mai tú qua bitexco").map(
          (length) => length?.days
        )
      ).toEqual([3, undefined]);
    });

    test("not a length", () => {
      for (const text of [
        "Hiếu qua Vincom thứ ba ngày 29/12",
        "Hiếu qua Vincom tầng 3 ngày mai",
        "Hiếu với Nam ngày mai qua Vincom",
      ]) {
        expect(lengths(text)).toEqual([null]);
        expect(read(text).day?.date).toBe("2026-12-29");
      }
      const roster = [...ROSTER, { id: 9, name: "Lê Văn Năm" }];
      expect(plan("Hiếu với Năm ba ngày ở Vincom", false, roster)).toEqual([
        "20: 1 9",
      ]);
      for (const text of [
        "Vincom: Hiếu, Năm 6 ngày",
        "Vincom: Hiếu, Năm sáu ngày",
      ]) {
        const [group] = groups(text, false, roster);
        expect(group.people.map(({ options }) => options[0])).toEqual([1, 9]);
        expect(group.length?.days).toBe(6);
      }
    });
  });

  describe("spoken: sites written as they sound", () => {
    const jobs = [
      ...SITES,
      job(23, "Vệ sinh", "Landmark 81"),
      job(24, "Vệ sinh", "Pearl Plaza"),
      job(25, "Vệ sinh", "Golden River"),
      job(26, "Vệ sinh", "Phú Mỹ Hưng"),
      job(27, "Vệ sinh", "Bến Thành"),
    ];
    const site = (text: string, spoken = true) =>
      readSentence({ text, today: TODAY, roster: ROSTER, jobs, spoken })
        .groups[0]?.place;

    test.each([
      ["hiếu qua vin com chiều nay", 20],
      ["hiếu qua vịnh com", 20],
      ["hiếu quà bi tếch cô", 21],
      ["HIẾU QUA LÓT TE", 22],
      ["hiếu qua lan mark ba ngày", 23],
      ["hiếu qua phủ mị hưng", 26],
    ])("the same sounds are that site: %s", (text, id) => {
      expect(site(text)).toMatchObject({ options: [id], certain: true });
    });

    test.each([
      ["hiếu qua vịnh công", 20],
      ["hiếu qua bi tết cô", 21],
      ["hiếu qua len mắt", 23],
      ["hiếu qua pơn plaza", 24],
      ["hiếu qua bến plaza", 24], // not Bến Thành
    ])("nearly the same is a question: %s", (text, id) => {
      const place = site(text);
      expect(place?.options[0]).toBe(id);
      expect(place?.certain).toBe(false);
    });

    test("another building is not guessed for sure", () => {
      expect(site("hiếu qua river size")?.certain).toBe(false);
      expect(site("hiếu về hưng")?.certain).toBe(false);
      expect(site("hiếu qua hòa bình")?.options).toEqual([]);
      expect(site("hiếu qua nhà chị lan")?.options).toEqual([]);
    });

    test("two jobs that sound the same are both offered", () => {
      const twins = [
        job(30, "Kính", "Minh Khan"),
        job(31, "Kính", "Minh Khang"),
      ];
      const [group] = readSentence({
        text: "hiếu qua minh khăng",
        today: TODAY,
        roster: ROSTER,
        jobs: twins,
        spoken: true,
      }).groups;
      expect(group.place?.options.toSorted()).toEqual([30, 31]);
      expect(group.place?.certain).toBe(false);
    });

    test("each worker to their own site, workers and floors as before", () => {
      const read = readSentence({
        text: "hiếu qua vin com tầng 5 ba ngày tú qua bi tếch cô khoa ở lại lót te",
        today: TODAY,
        roster: ROSTER,
        jobs,
        spoken: true,
      });
      expect(
        read.groups.map(({ place, people, length, floor }) => [
          place?.options[0],
          people.map(({ options }) => options[0]),
          length?.days ?? null,
          floor,
        ])
      ).toEqual([
        [20, [1], 3, "tầng 5"],
        [21, [3], null, ""],
        [22, [6], null, ""],
      ]);
    });

    test("“khoa” before a site may be a misheard “qua”", () => {
      const said = { today: TODAY, roster: ROSTER, jobs, spoken: true };
      const people = (text: string) =>
        readSentence({ text, ...said }).groups[0].people.map((one) => [
          one.options[0],
          one.certain,
        ]);
      expect(people("tú khoa bitexco")).toEqual([
        [3, true],
        [6, false],
      ]);
      expect(people("tú khoa qua bitexco")).toEqual([
        [3, true],
        [6, true],
      ]);
    });

    test("typed text is not guessed at", () => {
      expect(site("Hiếu qua vin com", false)?.options).toEqual([]);
    });
  });

  describe("spoken: tones are often misheard", () => {
    const roster = [...ROSTER, { id: 9, name: "Lê Văn Năm" }];

    test("names that sound alike are asked about, the heard one first", () => {
      const text = "hiếu với năm qua vincom";
      expect(plan(text, true, roster)).toEqual(["20: 1 9/2?"]);
      // Typed, the accent is what she meant.
      expect(plan(text, false, roster)).toEqual(["20: 1 9"]);
      expect(
        readSentence({ text, today: TODAY, roster, jobs: SITES, spoken: true })
          .people
      ).toEqual([
        { text: "hiếu", options: [1], certain: true },
        { text: "năm", options: [9, 2], certain: false },
      ]);
    });

    test("both said is two people to check", () => {
      expect(plan("nam với năm qua vincom", true, roster)).toEqual([
        "20: 2/9? 9/2?",
      ]);
    });
  });
});
