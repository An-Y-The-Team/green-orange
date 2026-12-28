import {
  type Match,
  type RunningJob,
  floorsOf,
  matchPlace,
  placeWords,
  withoutFloors,
  words,
} from "./match-names";

// Speech recognition writes a foreign building the way it sounds: "vin com",
// "bi tếch cô", "lan mark", "lót te". These rules bring what was heard and what
// the CRM has to one rough spelling, one letter per sound, and compare that.

const RULES: [RegExp, string][] = [
  [/^ch|tr/g, "C"],
  [/ch$/g, "k"], // "tếch"
  [/ph/g, "f"],
  [/igh/g, "i"],
  [/sh|^x/g, "s"],
  [/x/g, "ks"],
  [/([tkg])h/g, "$1"],
  [/c(?=[eiy])/g, "s"], // "city": Vietnamese never spells "k" like this
  [/[cq]/g, "k"],
  [/^gi(?=[aeou])|[zj]/g, "d"],
  [/n[gh]/g, "n"],
  [/w/g, "u"],
  [/y/g, "i"],
  // A Vietnamese syllable cannot end in these.
  [/r(?![aeiou])/g, ""],
  [/l(?![aeiou])/g, "n"],
];
const VOWEL = /[aeiou]/;
// Sounds that are taken for each other.
const ALIKE = ["ptkCs", "mn", "bpvf", "dtrsC", "ln", "lr", "gkd"];

/** One letter per sound, no spaces: "lan mark" and "Landmark" → "lanmak". */
export const soundOf = (said: string[]): string =>
  said
    .map((word) =>
      RULES.reduce((said, [from, to]) => said.replace(from, to), word)
        // "land" → "lan", "mark" → "mak": one consonant ends a syllable.
        .replace(/([^aeiou\d])[^aeiou\d]+$/, "$1")
    )
    .join("")
    // "bitekssko" → "biteko", "landmak" → "lanmak"
    .replace(/([^aeiou\d])[^aeiou\d]+([^aeiou\d])/g, "$1$2")
    .replace(/(.)\1+/g, "$1");

const swapCost = (a: string, b: string): number => {
  if (a === b) return 0;
  if (VOWEL.test(a) !== VOWEL.test(b) || /\d/.test(a + b)) return 1.5;
  if (VOWEL.test(a)) return 0.35;
  return ALIKE.some((group) => group.includes(a) && group.includes(b))
    ? 0.5
    : 1;
};
const dropCost = (a: string) => (VOWEL.test(a) ? 0.4 : 0.7);

/** 0 = the same sounds, 1 = nothing in common. */
const difference = (a: string, b: string): number => {
  let row = [0];
  for (const letter of b) row.push(row.at(-1)! + dropCost(letter));
  for (const from of a) {
    const next = [row[0] + dropCost(from)];
    [...b].forEach((to, j) =>
      next.push(
        Math.min(
          row[j + 1] + dropCost(from),
          next[j] + dropCost(to),
          row[j] + swapCost(from, to)
        )
      )
    );
    row = next;
  }
  return row.at(-1)! / Math.max(a.length, b.length);
};

const MIN_SOUNDS = 4;
const MIN_SOUNDS_NEAR = 5;
const MAX_TITLE_WORDS = 6;
const MAX_DIFFERENCE = 0.2;

export interface Heard extends Match {
  /** 0 when the sounds are the same. */
  difference: number;
}

/**
 * Finds the building a heard name sounds like, then lets `matchPlace` read it
 * as if it had been spelled right. Build once per roster of jobs.
 */
export const placesBySound = (jobs: RunningJob[]) => {
  // Sound → the CRM's spellings of it. "Minh Khan" and "Minh Khang" share one.
  const spellings = new Map<string, Set<string>>();
  const learn = (title: string[]) => {
    const sound = soundOf(title);
    if (sound.length < MIN_SOUNDS) return;
    const known = spellings.get(sound);
    if (known) known.add(title.join(" "));
    else spellings.set(sound, new Set([title.join(" ")]));
  };
  const guesses = new Set<string>();
  for (const job of jobs) {
    for (const title of [job.location_name, job.name].map(placeWords))
      for (let from = 0; from < title.length; from++)
        for (let size = 1; size <= MAX_TITLE_WORDS; size++)
          if (from + size <= title.length)
            learn(title.slice(from, from + size));
    // Only a building's name is guessed at, not "vệ sinh kính".
    const building = placeWords(job.location_name).slice(0, MAX_TITLE_WORDS);
    building.forEach((_, i) => {
      const sound = soundOf(building.slice(0, i + 1));
      if (sound.length >= MIN_SOUNDS_NEAR) guesses.add(sound);
    });
  }

  const read = (text: string, sounds: string[], off: number): Heard | null => {
    const floors = floorsOf(text).map((floor) => `tang ${floor}`);
    const found = sounds
      .flatMap((sound) => [...(spellings.get(sound) ?? [])])
      .flatMap((name) => matchPlace([name, ...floors].join(" "), jobs) ?? []);
    if (found.length === 0) return null;
    const options = [...new Set(found.flatMap((one) => one.options))];
    const certain = off === 0 && found.length === 1 && found[0].certain;
    return { text: text.trim(), options, certain, difference: off };
  };

  return (text: string): Heard | null => {
    // "vịnh công": here "công" is a sound, not the filler of "công trình".
    for (const said of [words(withoutFloors(text)), placeWords(text)]) {
      const sound = soundOf(said);
      if (sound.length < MIN_SOUNDS) continue;
      if (spellings.has(sound)) return read(text, [sound], 0);
      const near = [...guesses]
        .filter(({ length }) => Math.abs(length - sound.length) <= 3)
        .map((guess) => ({ guess, off: difference(sound, guess) }))
        .filter(({ off }) => off <= MAX_DIFFERENCE)
        .sort((a, b) => a.off - b.off);
      if (near.length > 0)
        return read(
          text,
          near.map(({ guess }) => guess),
          near[0].off
        );
    }
    return null;
  };
};
