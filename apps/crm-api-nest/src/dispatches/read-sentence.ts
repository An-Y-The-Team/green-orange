import { normalizeSearch } from "../common/list-query";
import {
  FILLER,
  type Match,
  type RosterMember,
  type RunningJob,
  floorsOf,
  matchPerson,
  matchPlace,
  splitLeadingName,
  withoutHonorific,
  words,
} from "../common/match-names";
import { type DayReading, Sentence, isAccented, takeDay } from "./read-day";

// "Hiếu với Nam qua Vincom Đồng Khởi chiều nay" → the fields of "Giao việc".
// It fills a form she then checks, so it may miss things but must never be
// quietly wrong: only `certain` people are ticked, the site is always hers to
// tap, and every word it could not use comes back in `unknown`.
// Rules only: nothing leaves this server.

export interface SentenceReading {
  people: Match[];
  /** Her words for the site, and the công trình they may mean, best first. */
  place: { text: string; options: number[] } | null;
  /** Two sites in one sentence. One lượt holds one site, so nobody is ticked. */
  many_places: boolean;
  /** Null when she named no day. */
  day: DayReading | null;
  until_done: boolean;
  /** Floor and time of day, for the Zalo message. */
  note: string;
  unknown: string[];
}

const MAX_SITES = 3;

const UNTIL_DONE =
  /\b(?:cho\s+)?(?:den|toi)\s+(?:(?:khi|luc)\s+)?(?:nao\s+)?(?:lam\s+)?xong\b/g;
const FLOOR = /\b(?:tang|lau)\s*(?:\d{1,2}|tret|ham|thuong)\b/g;
// Spaces only: a cut leaves a line break, and "Tú" must not be read as "từ 7h".
const CLOCK =
  /\b(?:(?:luc|den|toi) +)?\d{1,2} *(?:h|gio|g)(?:\d{2})?(?: *[-–] *\d{1,2} *(?:h|gio|g)(?:\d{2})?)?(?![a-z0-9])/g;
const PERIOD = /\b(?:buoi\s+)?(?:sang|trua|chieu|toi|dem)\b/g;
// Without accents "sang", "toi", "dem" are also a verb, "tới" and "đem".
const SURE_PERIOD =
  /^(?:(?:buổi|buoi)\s+\S+|sáng|trưa|trua|chiều|chieu|tối|đêm)$/i;

// Exact spellings, not folded: "Bến Thành" must not lose its "bến" to "bên".
const list = (text: string) => new Set(text.split(" "));
const TO_PLACE = list(
  "qua sang tới toi đến den ở tại tai về lên xuống ra vô vào bên chỗ đi di làm"
);
const JOINER = list("và va với voi cùng cung vs rồi");
const NEGATION = list(
  "khỏi đừng không khong nghỉ nghi hủy huỷ thôi thoi bỏ thay đổi trừ"
);
// Without accents "dung" is "đừng" or Dũng, "huy" is "hủy" or Huy.
const MAYBE_NEGATION = list("dung huy khoi khong nghi thoi bo tru thay doi");
// Names that are also everyday words: "từ", "bảo" (tell), "sơn" (paint).
const ALSO_A_WORD = list("mai bao tu sang toi den lam son cong hoan");
// "đi với Nam", "đi làm" say nothing about where; "về", "ở nhà" do.
const NO_PLACE_NEEDED = list("đi di làm");
const LEADING = list(
  "cho kêu keu nhờ nho gọi goi nhắn nhan để de thằng bé ông tụi nhóm em"
);
const TRAILING = list(
  "ơi oi nhé nhe nha nghen nghe giúp giup luôn luon tiếp tiep dùm dum giùm gium lại lai nữa nua ạ từ"
);
const HEADCOUNT =
  /^(?:\d+|hai|ba|bốn|mấy)\s+(?:đứa|dua|người|nguoi|thằng|anh em|thợ|tho|em)(?:\s+|$)/i;
// Says "the same site as before", which only she knows.
const SAME_AS_BEFORE =
  /(?:hôm|bữa|hom|bua)\s+(?:bữa|trước|nọ|kia|hổm|hôm|bua|truoc|no|hom)$|(?:^|\s)(?:cũ|đó)$/i;
const ADDRESS_PART = /^(?:q|quan|p|phuong|tp|duong|toa|block|khu|so)\b/;
// Punctuation that ends a phrase. "12/5" and "12-14" are house numbers.
const TOKEN = /\n|[,;:|+&()!?]|\.(?=\s|$)|(?<=\s)[-–—](?=\s)|[^\s,;:|+&()!?]+/g;

const bare = (token: string) => token.toLowerCase().replace(/\.$/, "");

const trimmed = (text: string): string => {
  const tokens = text.trim().split(/\s+/);
  while (tokens.length > 0 && LEADING.has(bare(tokens[0]))) tokens.shift();
  while (tokens.length > 0 && TRAILING.has(bare(tokens.at(-1)!))) tokens.pop();
  return tokens.join(" ");
};

const saysNothing = (text: string) =>
  words(text).every((word) => FILLER.has(word));

/** The sentence as phrases, each knowing whether "qua / ở / tới" leads to it. */
const phrasesOf = (source: string, isExactName: (word: string) => boolean) => {
  // `nowhere`: "về", "ở nhà". A place word with no place after it.
  const phrases: {
    text: string;
    toPlace: boolean;
    nowhere?: "cut" | "end";
  }[] = [];
  const plain = !isAccented(source);
  let tokens: string[] = [];
  let toPlace = "";
  let negated = false;
  const flush = (next: string, end = "") => {
    const text = trimmed(tokens.join(" "));
    const usable = text !== "" && !(toPlace && saysNothing(text));
    if (usable) phrases.push({ text, toPlace: toPlace !== "" });
    else if (toPlace && !(next && !text) && !NO_PLACE_NEEDED.has(bare(toPlace)))
      phrases.push({
        text: `${toPlace} ${text}`.trim(),
        toPlace: true,
        nowhere: end === "\n" ? "cut" : "end",
      });
    tokens = [];
    toPlace = next;
  };
  for (const [token] of source.matchAll(TOKEN)) {
    const word = bare(token);
    // "Sang qua Bitexco": a worker called Sang, not "sang".
    const isName =
      /^\p{Lu}/u.test(token) &&
      tokens.every((before) => LEADING.has(bare(before))) &&
      !toPlace &&
      isExactName(word);
    if (!toPlace && MAYBE_NEGATION.has(word) && (plain || !isExactName(word)))
      negated = true;
    if (!/[\p{L}\p{N}]/u.test(token) || JOINER.has(word)) flush("", token);
    else if (isName) tokens.push(token);
    else if (TO_PLACE.has(word)) flush(token);
    else if (NEGATION.has(word)) {
      flush("");
      negated = true;
    } else if (/\p{L}{3,}\.$/u.test(token)) {
      // The end of a sentence, not "Q.".
      tokens.push(token.slice(0, -1));
      flush("");
    } else tokens.push(token);
  }
  flush("");
  return { phrases, negated };
};

export const readSentence = ({
  text,
  today,
  roster,
  jobs,
}: {
  text: string;
  /** Her phone's date, like the form's own day buttons. */
  today: string;
  roster: RosterMember[];
  jobs: RunningJob[];
}): SentenceReading => {
  const jobWords = new Map(
    jobs.map((job) => [
      job.id,
      new Set(words(`${job.name} ${job.location_name} ${job.address}`)),
    ])
  );
  const isSite = (word: string) =>
    [...jobWords.values()].some((all) => all.has(normalizeSearch(word)));
  const isPerson = (word: string) => matchPerson(word, roster) !== null;
  const names = new Set(
    roster.map(({ name }) =>
      name.normalize("NFC").trim().toLowerCase().split(/\s+/).at(-1)
    )
  );
  /** With the same accents: "Đừng" is not Dũng. */
  const isExactName = (word: string) => names.has(word.toLowerCase());

  const sentence = new Sentence(text);
  const until_done = sentence.take(UNTIL_DONE).length > 0;
  // Before the day: "chiều nay" and "tối mai" give both a time and a day.
  const noted: { at: number; text: string }[] = [];
  const note = (found: { at: number; text: string }) =>
    noted.push({ at: found.at, text: found.text.trim().toLowerCase() });
  const DAY_PERIOD = /\b(?:sang|trua|chieu|toi|dem)(?=\s+(?:nay|mai)\b)/g;
  for (const match of sentence.folded.matchAll(DAY_PERIOD)) {
    const said = sentence.source.slice(
      match.index,
      match.index + match[0].length
    );
    if (!/^(?:tới|đem|đếm)$/i.test(said)) note({ at: match.index, text: said });
  }
  const day = takeDay(sentence, today, { isPerson, isSite }, until_done);
  sentence.take(FLOOR).forEach(note);
  sentence.take(CLOCK).forEach(note);
  sentence
    .take(PERIOD, ({ text: said }) => SURE_PERIOD.test(said))
    .forEach(note);
  noted.sort((a, b) => a.at - b.at);
  const floors = noted.filter(({ text: said }) => floorsOf(said).length > 0);

  const { phrases, negated } = phrasesOf(sentence.source, isExactName);
  const people: Match[] = [];
  const places: { text: string; site: string; peopleBefore: number }[] = [];
  const unknown: string[] = [];

  /** The names at the start of a phrase, and what follows them. */
  const takePeople = (text: string): { found: Match[]; rest: string } => {
    const site = matchPlace(text, jobs);
    // Words of the sites this phrase may mean: "Nam" in "Nam Kỳ Khởi Nghĩa".
    const inSite = (name: string) =>
      (site?.options ?? []).some((id) =>
        words(name).some((word) => jobWords.get(id)?.has(word))
      );
    const isOnePerson = (person: Match, alone: boolean) => {
      const name = person.text.toLowerCase();
      const parts = person.text.split(/\s+/);
      // "Hoàng Nam" is one person, or Hoàng and Nam.
      if (parts.length > 1 && parts.every(isPerson)) return false;
      if (
        ALSO_A_WORD.has(normalizeSearch(name)) &&
        (person.text === name || !isExactName(name))
      )
        return false;
      if (alone) return !site?.certain;
      // "mai Hiếu", "bảo Hiếu", "Sang Bitexco": a name, or an ordinary word.
      return (
        name !== "mai" &&
        name !== "bảo" &&
        !TO_PLACE.has(name) &&
        !inSite(person.text)
      );
    };
    const found: Match[] = [];
    let rest = text;
    // "An Phú" is a building before it is a worker called An.
    if (site?.certain && !matchPerson(rest, roster)) return { found, rest };
    while (rest) {
      const whole = matchPerson(rest, roster);
      const lead = whole ? null : splitLeadingName(rest, roster);
      const person = whole ?? lead?.person;
      if (!person) break;
      const alone = whole !== null && found.length === 0;
      found.push({
        ...person,
        certain: person.certain && isOnePerson(person, alone),
      });
      rest = lead ? trimmed(withoutHonorific(lead.rest)) : "";
    }
    return { found, rest };
  };

  /** "Bitexco" in "Bitexco lấy đồ": the longest start that is surely a site. */
  const siteStart = (tokens: string[]): number => {
    let size = tokens.length;
    while (
      size > 0 &&
      !matchPlace(tokens.slice(0, size).join(" "), jobs)?.certain
    )
      size--;
    return size;
  };
  const isPlace = (text: string) =>
    matchPlace(text, jobs) !== null || siteStart(text.split(/\s+/)) > 0;

  const addPlace = (text: string) => {
    const place = { text, site: text, peopleBefore: people.length };
    places.push(place);
    const tokens = text.split(/\s+/);
    const size = siteStart(tokens);
    if (size === 0 || size === tokens.length) return;
    place.site = tokens.slice(0, size).join(" ");
    const { found, rest } = takePeople(
      withoutHonorific(tokens.slice(size).join(" "))
    );
    // "Bitexco Hiếu Nam", as dictation writes it. Not certain: they may as well
    // be the end of a site's name that we do not know.
    if (found.length > 0 && !rest) {
      place.text = place.site;
      people.push(...found.map((one) => ({ ...one, certain: false })));
    }
  };

  for (const [i, phrase] of phrases.entries()) {
    if (phrase.nowhere) {
      const next = phrases[i + 1]?.text ?? "";
      const isNextPlace =
        matchPlace(next, jobs)?.certain ||
        (isPlace(next) && !isPerson(next) && !splitLeadingName(next, roster));
      // "ở tầng 5 Bitexco": only the floor stood between.
      if (phrase.nowhere === "cut" && isNextPlace) continue;
      // "Hiếu về, Nam ở nhà": they may be the ones who stay.
      unknown.push(phrase.text);
      for (const person of people.slice(places.at(-1)?.peopleBefore ?? 0))
        person.certain = false;
      continue;
    }
    if (SAME_AS_BEFORE.test(phrase.text)) {
      unknown.push(phrase.text);
      continue;
    }
    if (phrase.toPlace) {
      const person = matchPerson(withoutHonorific(phrase.text), roster);
      // "qua anh Tư": to a person, not a site we can name.
      if (person && !matchPlace(phrase.text, jobs)) unknown.push(phrase.text);
      else addPlace(phrase.text);
      continue;
    }

    const count = HEADCOUNT.exec(phrase.text)?.[0] ?? "";
    const text = withoutHonorific(phrase.text.slice(count.length));
    if (!count && saysNothing(text)) continue;
    const last = places.at(-1);
    if (last && ADDRESS_PART.test(normalizeSearch(text)) && !isPerson(text)) {
      last.text += `, ${text}`;
      last.site += `, ${text}`;
      continue;
    }

    const { found, rest } = takePeople(text);
    const toSite = rest !== "" && isPlace(rest);
    if (rest && !toSite) for (const person of found) person.certain = false;
    people.push(...found);
    if (toSite) addPlace(rest);
    // "1 thợ mới" is read as a whole or not at all.
    else if (found.length === 0) unknown.push(phrase.text);
    else if (rest && !saysNothing(rest)) unknown.push(rest);
  }

  const withFloors = (said: string) =>
    [said, ...floors.map((floor) => floor.text)].join(" ");
  const joined = places.map(({ text: said }) => said).join(", ");
  const site = places.map((one) => one.site).join(", ");
  const place = site ? matchPlace(withFloors(site), jobs) : null;
  const options = places.map(
    (one) => matchPlace(one.site, jobs)?.options ?? []
  );
  const samePlace =
    places.every(({ text: said }) => said === places[0].text) ||
    // "Vincom, Đồng Khởi": two halves of one name, with nobody in between.
    (Boolean(place?.certain) &&
      places.every((one) => one.peopleBefore === places[0].peopleBefore));
  const many_places = places.length > 1 && !samePlace;

  return {
    people: people
      .filter(
        (person, i) =>
          people.findIndex(
            (other) => other.options.join() === person.options.join()
          ) === i
      )
      .map((person) => ({
        ...person,
        certain: person.certain && !many_places && !negated,
      })),
    place: joined
      ? {
          text: joined,
          options: [
            ...new Set(many_places ? options.flat() : (place?.options ?? [])),
          ].slice(0, MAX_SITES),
        }
      : null,
    many_places,
    day,
    until_done,
    note: [...new Set(noted.map(({ text: said }) => said))].join(", "),
    unknown,
  };
};
