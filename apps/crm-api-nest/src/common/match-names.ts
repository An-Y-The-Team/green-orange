import { normalizeSearch } from "./list-query";

// Which worker or which công trình a few typed words mean: no accents, typos
// ("Vincome"), nicknames ("anh Hiếu"). Only ever a suggestion. `certain` means
// the TEXT has one meaning among the people and jobs we were given: it cannot
// know that the real job, or a second Hiếu, is missing from the CRM.

export interface RosterMember {
  id: number;
  name: string;
}

export interface RunningJob {
  id: number;
  name: string;
  location_name: string;
  address: string;
}

export interface Match {
  /** The writer's own words. */
  text: string;
  /** Ids, best first. */
  options: number[];
  certain: boolean;
}

const HONORIFIC =
  /^(?:(?:anh|chi|em|chu|bac|co|cau|tho|ban|a|c|e)\.?\s+)+(?=\S)/;
// Say nothing about which job it is.
export const FILLER = new Set(
  "tai o cong trinh toa nha building tower cao oc khu lam viec xong a nha nhe em anh chi va ngay ca hom duong phuong quan so tp hcm".split(
    " "
  )
);
const FLOOR = /\b(?:tang|lau)\s*(\d{1,2}|tret|ham|thuong)\b/g;
const MAX_NAME_WORDS = 4;
const MIN_COVERAGE = 0.5;

export const words = (text: string): string[] =>
  normalizeSearch(text).match(/[a-z0-9]+/g) ?? [];

// Accents by letter group, not position: "Hoà" and "Hòa" are the same name,
// "Hiếu" and "Hiệu" are not.
const accents = (text: string): string =>
  (text.normalize("NFD").match(/[\u0300-\u036fđĐ]/g) ?? [])
    .map((mark) => mark.toLowerCase())
    .sort()
    .join("");

const endsWith = (whole: string[], tail: string[]): boolean =>
  tail.length > 0 &&
  tail.length <= whole.length &&
  tail.every((word, i) => word === whole[whole.length - tail.length + i]);

/** "Hiếu", "Văn Hiếu" or the full name. Null when nobody is called that. */
export const matchPerson = (
  text: string,
  roster: RosterMember[]
): Match | null => {
  const called = words(text);
  const sameLetters = roster.filter(({ name }) =>
    endsWith(words(name), called)
  );
  if (sameLetters.length === 0) return null;
  const typed = accents(text);
  const sameAccents = sameLetters.filter(
    ({ name }) =>
      accents(name.trim().split(/\s+/).slice(-called.length).join(" ")) ===
      typed
  );
  const found = sameAccents.length > 0 ? sameAccents : sameLetters;
  return {
    text: text.trim(),
    options: found.map(({ id }) => id),
    // Typed "Hiếu" with only a "Hiệu" on the roster may be somebody new.
    certain: found.length === 1 && (sameAccents.length > 0 || typed === ""),
  };
};

/**
 * Speech recognition mixes up tones ("Nam" comes back as "Năm"), so a name that
 * was heard, not typed, also means everybody who differs only by accents.
 */
export const asHeard = (person: Match, roster: RosterMember[]): Match => {
  const called = words(person.text);
  const alike = roster
    .filter(({ name }) => endsWith(words(name), called))
    .map(({ id }) => id)
    .filter((id) => !person.options.includes(id));
  return {
    ...person,
    options: [...person.options, ...alike],
    certain: person.certain && alike.length === 0,
  };
};

/** Edit distance is at most `limit`. */
const isNear = (a: string, b: string, limit: number): boolean => {
  if (Math.abs(a.length - b.length) > limit) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    row = next;
  }
  return row[b.length] <= limit;
};

// "Vincome" is Vincom, but "5" is not "6" and "Hoa" is not "Hoi".
const sameWord = (a: string, b: string): boolean =>
  a === b ||
  (!/\d/.test(a + b) &&
    Math.min(a.length, b.length) >= 5 &&
    isNear(a, b, Math.min(a.length, b.length) >= 8 ? 2 : 1));

export const floorsOf = (text: string): string[] =>
  [...normalizeSearch(text).matchAll(FLOOR)].map(([, floor]) => floor);

export const withoutFloors = (text: string): string =>
  normalizeSearch(text).replace(FLOOR, " ");

/** The words that say which building, without floors and filler. */
export const placeWords = (text: string): string[] =>
  words(withoutFloors(text)).filter((word) => !FILLER.has(word));

const hasPhrase = (title: string[], phrase: string[]): boolean =>
  title.some((_, at) =>
    phrase.every((word, i) => sameWord(word, title[at + i] ?? ""))
  );

export const matchPlace = (text: string, jobs: RunningJob[]): Match | null => {
  const floors = floorsOf(text);
  const phrase = placeWords(text);
  const said = [...new Set(phrase)];
  if (said.length === 0) return null;

  const known = jobs.map((job) => ({
    id: job.id,
    titles: [job.name, job.location_name].map(placeWords),
    all: words(`${job.name} ${job.location_name} ${job.address}`),
    floors: floorsOf(`${job.name} ${job.location_name} ${job.address}`),
  }));
  // A word on every job ("Vincom") says less than a word on one.
  const weights = said.map((word) => {
    const seen = known.filter(({ all }) =>
      all.some((other) => sameWord(word, other))
    ).length;
    return Math.log(1 + (known.length + 1) / (seen + 1));
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  const scored = known
    .map((job) => {
      const hits = said.map((word) =>
        job.all.some((other) => sameWord(word, other))
      );
      const sameFloor = floors.some((floor) => job.floors.includes(floor));
      return {
        id: job.id,
        coverage:
          weights.reduce((sum, w, i) => sum + (hits[i] ? w : 0), 0) / total,
        // Everything they said, in that order, is in the job's own name. A
        // street from the address ("Lê Duẩn") is shared by unknown buildings.
        named: job.titles.some((title) => hasPhrase(title, phrase)),
        sameFloor,
        otherFloor: floors.length > 0 && job.floors.length > 0 && !sameFloor,
      };
    })
    .filter(({ coverage }) => coverage >= MIN_COVERAGE)
    .sort(
      (a, b) =>
        b.coverage - a.coverage ||
        Number(b.sameFloor) - Number(a.sameFloor) ||
        Number(a.otherFloor) - Number(b.otherFloor)
    );
  if (scored.length === 0) return null;

  const named = scored.filter((job) => job.named && !job.otherFloor);
  const onFloor = named.filter(({ sameFloor }) => sameFloor);
  const best = onFloor.length > 0 ? onFloor : named;
  return {
    text: text.trim(),
    options: scored.map(({ id }) => id),
    certain: best.length === 1 && best[0].id === scored[0].id,
  };
};

/** Splits "Hiếu Vincom" into the name and the rest, longest name first. */
export const splitLeadingName = (
  part: string,
  roster: RosterMember[]
): { person: Match; rest: string } | null => {
  const tokens = part.trim().split(/\s+/);
  for (
    let size = Math.min(MAX_NAME_WORDS, tokens.length - 1);
    size > 0;
    size--
  ) {
    const person = matchPerson(tokens.slice(0, size).join(" "), roster);
    if (person) return { person, rest: tokens.slice(size).join(" ") };
  }
  return null;
};

export const withoutHonorific = (part: string): string => {
  const trimmed = part.trim().normalize("NFC");
  const match = HONORIFIC.exec(normalizeSearch(trimmed));
  return match ? trimmed.slice(match[0].length) : trimmed;
};
