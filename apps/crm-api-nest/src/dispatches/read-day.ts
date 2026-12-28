import { normalizeSearch } from "../common/list-query";

// "mai", "chiều nay", "thứ 5 tuần sau", "29/12" → a date. A date is only given
// when the words have one meaning; everything else is handed back as text for
// her to decide, because a wrong day sends people to a site for nothing.

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS_AHEAD = 60; // "12/7 Nguyễn Huệ" is an address, not next July

/** A sentence that can have words cut out of it, folded copy kept in step. */
export class Sentence {
  source: string;
  folded: string;

  constructor(text: string) {
    let nfc = text.normalize("NFC");
    // In all caps "MAI" says nothing about being a name.
    if (nfc === nfc.toUpperCase()) nfc = nfc.toLowerCase();
    this.folded = normalizeSearch(nfc);
    // A stray combining mark breaks the index match; then keep the folded text.
    this.source = this.folded.length === nfc.length ? nfc : this.folded;
  }

  /** Cuts every match `keep` does not refuse; a cut leaves a line break. */
  take(pattern: RegExp, keep: (found: Found) => boolean = () => true): Found[] {
    const taken: Found[] = [];
    for (const groups of [...this.folded.matchAll(pattern)]) {
      const at = groups.index;
      const text = this.source.slice(at, at + groups[0].length);
      const found = {
        at,
        text,
        groups,
        before: this.source.slice(0, at),
        after: this.source.slice(at + text.length),
      };
      if (!keep(found)) continue;
      taken.push(found);
      this.folded = blank(this.folded, at, text.length);
      this.source = blank(this.source, at, text.length);
    }
    return taken;
  }
}

export interface Found {
  at: number;
  text: string;
  groups: RegExpMatchArray;
  before: string;
  after: string;
}

export interface DayReading {
  /** Her words. */
  text: string;
  /** Null when the words can mean more than one day. */
  date: string | null;
}

/** Is somebody, or part of some site, called this word? */
export interface Names {
  isPerson: (word: string) => boolean;
  isSite: (word: string) => boolean;
}

const blank = (text: string, at: number, length: number) =>
  text.slice(0, at) + "\n".repeat(length) + text.slice(at + length);

const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY_MS).toISOString().slice(0, 10);

/** Null for 31/2. */
const dateOf = (year: number, month: number, day: number): string | null => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
};

// Monday 1 … Sunday 7.
const WEEKDAYS: Record<string, number> = {
  "2": 1,
  hai: 1,
  "3": 2,
  ba: 2,
  "4": 3,
  tu: 3,
  "5": 4,
  nam: 4,
  "6": 5,
  sau: 5,
  "7": 6,
  bay: 6,
};
const WEEK = "(?:\\s+(tuan\\s+(?:nay|sau|toi)))?";
const WEEKDAY = new RegExp(
  `\\bthu\\s*([2-7]|hai|ba|tu|nam|sau|bay)\\b${WEEK}`,
  "g"
);
const SUNDAY = new RegExp(`\\bchu\\s*nhat\\b${WEEK}`, "g");
// "T5" is Thursday or the fifth floor, "CN" is Sunday or a branch.
const SHORT_WEEKDAY = /\b(?:t[2-7]|cn)\b/g;
const FULL_DATE =
  /(?:\bngay\s+)?(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/g;
const DAY_OF_MONTH =
  /\bngay\s+(\d{1,2})(?:\s+thang\s+(\d{1,2}))?(?![\d/])(?!\s*(?:ca|nguoi|buoi|lan|tieng)\b)/g;
const TODAY = /\b(?:(?:hom|bua|sang|trua|chieu|toi|dem)\s+)?nay\b/g;
const TOMORROW = /\b(hom|ngay|sang|trua|chieu|toi|dem)\s+mai\b/g;
const BARE_TOMORROW = /\bmai\b/g;
const DAY_AFTER = /\b(?:ngay\s+)?mot\b/g;
const VAGUE =
  /\bmai\s+mot\b|\bhom\s+qua\b|\bngay\s+kia\b|\b(?:dau|cuoi)\s+(?:tuan|thang)\b|\b(?:tuan|thang)\s+(?:sau|toi)\b|\b(?:\d{1,2}|hai|ba|may|vai)\s+ngay\b(?!\s*\d)/g;
// "từ mai", "tới thứ 6": more than one day, which the words alone do not settle.
const RANGE_BEFORE = /(?:^|\s)(?:từ|tới|đến|den|tu)\s+$/i;
const HONORIFIC_BEFORE = /(?:^|\s)(?:anh|chị|chi|em|cô|co|bé|be|bà|ba)\s+$/i;
const NOT_TODAY_BEFORE = /\b(?:tuan|thang|cho|ben|cai|trinh|toa)\s+$/;

const startsUpper = (text: string) => /^\s*\p{Lu}/u.test(text);

/**
 * Cuts the day out of the sentence. Null = no day in it.
 */
export const takeDay = (
  sentence: Sentence,
  today: string,
  { isPerson, isSite }: Names,
  untilDone: boolean
): DayReading | null => {
  const isName = (word: string) =>
    word !== "" && (isPerson(word) || isSite(word));
  const firm: { at: number; text: string; date: string | null }[] = [];
  const soft: typeof firm = [];
  const add = (found: Found, date: string | null) => {
    const start = RANGE_BEFORE.exec(found.before);
    // "từ mai tới khi xong" is the one range the form can hold.
    const range = start !== null && !(untilDone && /từ|tu/i.test(start[0]));
    firm.push({
      at: found.at,
      text: `${start?.[0].trim() ?? ""} ${found.text}`.trim(),
      date: range ? null : date,
    });
  };

  const current = new Date(today).getUTCDay() || 7;
  const weekday = (target: number, week: string | undefined): string | null => {
    const inWeek = target - current;
    if (week?.endsWith("nay"))
      return inWeek >= 0 ? plusDays(today, inWeek) : null;
    // On a Sunday "tuần sau" may start tomorrow or in eight days.
    if (week) return current === 7 ? null : plusDays(today, inWeek + 7);
    // "thứ 5" said on a Thursday: today or next week?
    return inWeek === 0 ? null : plusDays(today, (inWeek + 7) % 7);
  };
  for (const found of sentence.take(SUNDAY))
    add(found, weekday(7, found.groups[1]));
  for (const found of sentence.take(WEEKDAY)) {
    const [, day, week] = found.groups;
    // "thu nam" without accents is Thursday, or two workers.
    const sure = /\d/.test(day) || /^thứ/i.test(found.text);
    add(found, sure ? weekday(WEEKDAYS[day], week) : null);
  }

  for (const found of sentence.take(FULL_DATE, ({ text, groups, after }) => {
    const stated = /^ngày|^ngay/i.test(text);
    // "12/1 Lê Duẩn" is a house number unless she says "ngày".
    const next = firstWord(after);
    const street =
      /^\s+\p{L}/u.test(after) &&
      !/^(?:qua|sang)$/i.test(next) &&
      (!isPerson(next) || isSite(next));
    return stated || (!street && nearDate(groups, today) !== null);
  }))
    add(found, nearDate(found.groups, today));
  for (const found of sentence.take(DAY_OF_MONTH))
    add(found, dayOfMonth(found.groups, today));

  // "chiều nay" yes, "tuần này" and "chỗ này" no.
  for (const found of sentence.take(
    TODAY,
    ({ text, before }) =>
      /nay$/i.test(text) &&
      !NOT_TODAY_BEFORE.test(normalizeSearch(before)) &&
      !/^đem/i.test(text)
  ))
    add(found, today);
  for (const found of sentence.take(VAGUE, ({ text }) => !/một$/i.test(text)))
    add(found, null);

  const sureTomorrow = ({ text }: Found) =>
    / mai$/.test(text) || !isName("mai");
  for (const found of sentence.take(TOMORROW, sureTomorrow))
    add(found, plusDays(today, 1));
  for (const found of sentence.take(BARE_TOMORROW, (found) => {
    if (HONORIFIC_BEFORE.test(found.before)) return false; // chị Mai
    // A worker called Mai, or "Mai Chí Thọ": leave it in for the names.
    const atStart = found.before.trim() === "";
    const maybeName =
      isName("mai") ||
      (/^M/.test(found.text) &&
        (!atStart ||
          (startsUpper(found.after) && !isName(firstWord(found.after)))));
    if (maybeName)
      soft.push({ at: found.at, text: found.text.trim(), date: null });
    return !maybeName;
  }))
    add(found, plusDays(today, 1));
  // "mot" without accents is usually the number one.
  for (const found of sentence.take(DAY_AFTER, ({ text }) =>
    /mốt$|^ng/i.test(text)
  ))
    add(found, /một$/i.test(found.text) ? null : plusDays(today, 2));

  for (const [groups] of sentence.folded.matchAll(SHORT_WEEKDAY))
    soft.push({ at: sentence.folded.length, text: groups, date: null });

  const said = firm.length > 0 ? firm : soft;
  if (said.length === 0) return null;
  const dates = new Set(said.map(({ date }) => date));
  return {
    text: said
      .toSorted((a, b) => a.at - b.at)
      .map(({ text }) => text)
      .join(", "),
    date: dates.size === 1 ? said[0].date : null,
  };
};

const firstWord = (text: string) => /^[\s,:-]*(\p{L}+)/u.exec(text)?.[1] ?? "";

/** The coming 29/12, or null when it is past, far off or not a date. */
const nearDate = (groups: RegExpMatchArray, today: string): string | null => {
  const [, day, month, year] = groups;
  const thisYear = Number(today.slice(0, 4));
  const at = (y: number) => dateOf(y, Number(month), Number(day));
  let date = at(
    year ? Number(year.length === 2 ? `20${year}` : year) : thisYear
  );
  // "2/1" said in December is next year's.
  if (!year && date && date < today) date = at(thisYear + 1);
  return date && date >= today && date <= plusDays(today, MAX_DAYS_AHEAD)
    ? date
    : null;
};

/** "ngày 5": this month's, else next month's. */
const dayOfMonth = (groups: RegExpMatchArray, today: string): string | null => {
  const [, day, month] = groups;
  if (month) return nearDate(groups, today);
  const [year, now] = today.split("-").map(Number);
  const date = dateOf(year, now, Number(day));
  if (date && date >= today) return date;
  return now === 12
    ? dateOf(year + 1, 1, Number(day))
    : dateOf(year, now + 1, Number(day));
};
