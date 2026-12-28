import { normalizeSearch } from "../common/list-query";
import {
  FILLER,
  type Match,
  type RosterMember,
  type RunningJob,
  asHeard,
  floorsOf,
  matchPerson,
  matchPlace,
  placeWords,
  splitLeadingName,
  withoutHonorific,
  words,
} from "../common/match-names";
import { type Heard, placesBySound, soundOf } from "../common/sounds-like";
import { Led, distinct, groupBySite } from "./group-by-site";
import {
  type DayReading,
  type Length,
  Sentence,
  isAccented,
  takeDay,
  takeLengths,
} from "./read-day";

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
  /**
   * The same sentence as a plan, one entry per site. The one-site form does not
   * use it: `people` and `day` above keep asking about what it cannot hold.
   */
  groups: SiteGroup[];
  /** The first day of `groups`: `day`, without the "3 ngày" the form refuses. */
  start: DayReading | null;
}

export interface SiteGroup {
  /** Null when no site was named: the people still count. */
  place: { text: string; options: number[]; certain: boolean } | null;
  people: Match[];
  /** Null when she did not say how long. */
  length: Pick<Length, "text" | "days"> | null;
  /** "tầng 5": this site's own. */
  floor: string;
}

const MAX_SITES = 3;
const HEARD_QUA = /(?<!\p{L})qu[àáảãạ](?!\p{L})/giu;
// Words in a site's name. Without a limit a long sentence takes seconds.
const MAX_SITE_WORDS = 12;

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
// "Vincom thì Hiếu, còn Nam qua Bitexco": a new part, like a comma.
const BREAK = list("thì còn xong");
const NEGATION = list(
  "khỏi đừng không khong nghỉ nghi hủy huỷ thôi thoi bỏ thay đổi trừ"
);
// Without accents "dung" is "đừng" or Dũng, "huy" is "hủy" or Huy.
const MAYBE_NEGATION = list("dung huy khoi khong nghi thoi bo tru thay doi");
// Names that are also everyday words: "từ", "bảo" (tell), "sơn" (paint).
const ALSO_A_WORD = list("mai bao tu sang toi den lam son cong hoan");
// The same with accents: "tú" can only be Tú, "bảo" can still be the verb.
const ALSO_A_WORD_ACCENTED = list("bảo sơn công hoàn từ sáng tới");
// "đi với Nam", "đi làm" say nothing about where; "về", "ở nhà" do.
const NO_PLACE_NEEDED = list("đi di làm");
const LEADING = list(
  "cho kêu keu nhờ nho gọi goi nhắn nhan để de thằng bé ông tụi nhóm em lại"
);
const TRAILING = list(
  "ơi oi nhé nhe nha nghen nghe giúp giup luôn luon tiếp tiep dùm dum giùm gium lại lai nữa nua ạ từ cũng"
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
    at: number;
    end: number;
    /** After "với": together with what came before it. */
    joined: boolean;
    toPlace: boolean;
    nowhere?: "cut" | "end";
  }[] = [];
  const plain = !isAccented(source);
  let tokens: string[] = [];
  let at = 0;
  let last = 0;
  let toPlace = "";
  let joined = false;
  let negated = false;
  const flush = (next: string, end = "") => {
    const text = trimmed(tokens.join(" "));
    const usable = text !== "" && !(toPlace && saysNothing(text));
    if (usable)
      phrases.push({
        text,
        at,
        end: last,
        joined,
        toPlace: toPlace !== "",
      });
    else if (toPlace && !(next && !text) && !NO_PLACE_NEEDED.has(bare(toPlace)))
      phrases.push({
        text: `${toPlace} ${text}`.trim(),
        at,
        end: last,
        joined,
        toPlace: true,
        nowhere: end === "\n" ? "cut" : "end",
      });
    if (text !== "") joined = false;
    tokens = [];
    toPlace = next;
  };
  const add = (token: string, index: number) => {
    if (tokens.length === 0) at = index;
    last = index + token.length;
    tokens.push(token);
  };
  for (const { 0: token, index } of source.matchAll(TOKEN)) {
    const word = bare(token);
    // "Sang qua Bitexco": a worker called Sang, not "sang".
    const isName =
      /^\p{Lu}/u.test(token) &&
      tokens.every((before) => LEADING.has(bare(before))) &&
      !toPlace &&
      isExactName(word);
    if (!toPlace && MAYBE_NEGATION.has(word) && (plain || !isExactName(word)))
      negated = true;
    if (JOINER.has(word)) {
      flush("", token);
      joined = word !== "rồi";
    } else if (!/[\p{L}\p{N}]/u.test(token) || BREAK.has(word))
      flush("", token);
    else if (isName) {
      // "Vincom: Hiếu. Bitexco: Tú"
      add(token.replace(/\.$/, ""), index);
      if (token.endsWith(".")) flush("");
    } else if (TO_PLACE.has(word)) flush(token);
    else if (NEGATION.has(word)) {
      flush("");
      negated = true;
    } else if (/\p{L}{3,}\.$/u.test(token)) {
      // The end of a sentence, not "Q.".
      add(token.slice(0, -1), index);
      flush("");
    } else add(token, index);
  }
  flush("");
  return { phrases, negated };
};

export const readSentence = ({
  text,
  today,
  roster,
  jobs,
  spoken = false,
}: {
  text: string;
  /** Her phone's date, like the form's own day buttons. */
  today: string;
  roster: RosterMember[];
  jobs: RunningJob[];
  /** From speech recognition, where "Nam" and "Năm" are easily mixed up. */
  spoken?: boolean;
}): SentenceReading => {
  const jobWords = new Map(
    jobs.map((job) => [
      job.id,
      new Set(words(`${job.name} ${job.location_name} ${job.address}`)),
    ])
  );
  // The same words are looked up many times while the sentence is taken apart.
  const looked = new Map<string, (Match & Partial<Heard>) | null>();
  const bySound = spoken ? placesBySound(jobs) : null;
  const lookUp = (said: string) => {
    const written = matchPlace(said, jobs);
    const heard = bySound?.(said);
    if (!heard) return written;
    // "minh khang" may be Minh Khan, when the CRM has both.
    const hasTwin = heard.difference === 0 && !heard.certain;
    if (written?.certain && !hasTwin) return written;
    const options = [
      ...new Set([...heard.options, ...(written?.options ?? [])]),
    ];
    return { ...heard, options };
  };
  const findPlace = (said: string) => {
    if (!looked.has(said)) looked.set(said, lookUp(said));
    return looked.get(said) ?? null;
  };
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

  // "quà Bitexco", "quá Lotte": heard, it is always "qua".
  const sentence = new Sentence(
    spoken ? text.normalize("NFC").replace(HEARD_QUA, "qua") : text
  );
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
  const lengths = takeLengths(sentence);
  const start = takeDay(
    sentence,
    today,
    { isPerson, isSite },
    until_done || lengths.length > 0
  );
  const day =
    lengths.length === 0
      ? start
      : {
          text: [start, ...lengths]
            .flatMap((said) => said?.text ?? [])
            .join(", "),
          date: null,
        };
  sentence.take(FLOOR).forEach(note);
  sentence.take(CLOCK).forEach(note);
  sentence
    .take(PERIOD, ({ text: said }) => SURE_PERIOD.test(said))
    .forEach(note);
  noted.sort((a, b) => a.at - b.at);
  const floors = noted.filter(({ text: said }) => floorsOf(said).length > 0);

  const { phrases, negated } = phrasesOf(sentence.source, isExactName);
  const people: Match[] = [];
  const places: {
    text: string;
    site: string;
    peopleBefore: number;
    led: Led;
    /** Not how any building's name starts: it may be another one. */
    doubtful?: boolean;
    at: number;
    end: number;
  }[] = [];
  // People named straight after a site, with the certainty they'd have alone.
  const afterSite = new Map<Match, boolean>();
  const withSite = new Set<Match>();
  // "Hùng Năm sáu ngày": five to six days, or Năm for six.
  const unknown = lengths
    .filter(
      ({ days, text: said }) =>
        days === null && said.split(/[\s,–-]+/).some(isExactName)
    )
    .map(({ text: said }) => said);

  /** "Bitexco" in "Bitexco lấy đồ": the longest start that is surely a site. */
  const siteStart = (tokens: string[]): number => {
    let size = Math.min(tokens.length, MAX_SITE_WORDS);
    while (size > 0 && !findPlace(tokens.slice(0, size).join(" "))?.certain)
      size--;
    return size;
  };

  const startsSite = (said: string) => {
    const sound = soundOf(placeWords(said));
    return jobs.some(({ location_name }) =>
      soundOf(placeWords(location_name)).startsWith(sound)
    );
  };

  /** The names at the start of a phrase, and what follows them. */
  const takePeople = (text: string): { found: Match[]; rest: string } => {
    const site = findPlace(text);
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
        (person.text === name || !isExactName(name)) &&
        !(
          isAccented(name) &&
          isExactName(name) &&
          !ALSO_A_WORD_ACCENTED.has(name)
        )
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
      // "an phú plaza khoa" is the building, "an phú mỹ hưng" is An and Phú Mỹ
      // Hưng: what explains more of the words wins.
      if (lead && isSite(rest.split(/\s+/)[0])) {
        const asSite = siteStart(rest.split(/\s+/));
        const nameSize = person.text.split(/\s+/).length;
        const asPerson = nameSize + siteStart(lead.rest.split(/\s+/));
        if (asSite > nameSize && asSite >= asPerson) break;
      }
      const alone = whole !== null && found.length === 0;
      const sure = person.certain && isOnePerson(person, alone);
      const one = { ...person, certain: sure };
      found.push(spoken ? asHeard(one, roster) : one);
      rest = lead ? trimmed(withoutHonorific(lead.rest)) : "";
    }
    return { found, rest };
  };

  /** "vịnh cấm" in "vịnh cấm Hiếu Nam": the start that sounds most like a site. */
  const heardStart = (tokens: string[]): number => {
    if (!spoken) return 0;
    let best = { size: 0, off: Infinity };
    for (
      let size = 1;
      size <= Math.min(tokens.length, MAX_SITE_WORDS);
      size++
    ) {
      const off = findPlace(tokens.slice(0, size).join(" "))?.difference;
      if (off !== undefined && off <= best.off) best = { size, off };
    }
    return best.size;
  };
  const isPlace = (text: string) => {
    const tokens = text.split(/\s+/);
    return (
      findPlace(text) !== null ||
      siteStart(tokens) > 0 ||
      heardStart(tokens) > 0
    );
  };

  const addPlace = (
    text: string,
    { at, end }: { at: number; end: number },
    led: Led
  ) => {
    const peopleBefore = people.length;
    const place: (typeof places)[number] = {
      text,
      site: text,
      peopleBefore,
      led,
      at,
      end,
    };
    places.push(place);
    const tokens = text.split(/\s+/);
    const sure = siteStart(tokens);
    const heard = heardStart(tokens);
    const siteOf = (size: number) =>
      findPlace(tokens.slice(0, size).join(" "))?.options[0];
    // "bến plaza" is more likely Pearl Plaza than Bến Thành: ask.
    const size =
      heard > sure && (sure === 0 || siteOf(heard) !== siteOf(sure))
        ? heard
        : sure;
    if (size === 0) {
      // Two jobs at Bitexco: which one is asked, but "giùm Khoa" is not in it.
      const known =
        tokens
          .slice(0, MAX_SITE_WORDS)
          .map((_, i) => findPlace(tokens.slice(0, i + 1).join(" ")))
          .findLast((one) => one !== null)?.options ?? [];
      const isLeftOver = (word: string) =>
        isExactName(bare(word)) &&
        !known.some((id) => jobWords.get(id)?.has(normalizeSearch(word)));
      if (known.length > 0 && tokens.some(isLeftOver)) unknown.push(text);
    }
    if (size === 0) return;
    place.site = tokens.slice(0, size).join(" ");
    // "river size" is not Golden River: only the start of a name may stand alone.
    place.doubtful = spoken && !startsSite(place.site);
    if (size === tokens.length) return;
    const after = trimmed(tokens.slice(size).join(" ").replace(HEADCOUNT, ""));
    const { found, rest } = takePeople(withoutHonorific(after));
    // "Bitexco Hiếu Nam", as dictation writes it. Not certain: they may as well
    // be the end of a site's name that we do not know.
    const next = rest !== "" && isPlace(rest);
    if (found.length > 0 && (!rest || next)) {
      place.text = place.site;
      for (const { certain, ...one } of found) {
        const person = { ...one, certain: false };
        afterSite.set(person, certain);
        people.push(person);
      }
      // "Vincom Hiếu Bitexco Tú", with no comma to say whose Hiếu is.
      if (next) addPlace(rest, { at, end }, Led.NOTHING);
      return;
    }
    if (after.split(/\s+/).some((word) => isExactName(bare(word))))
      unknown.push(after);
  };

  for (const [i, phrase] of phrases.entries()) {
    if (phrase.nowhere) {
      const next = phrases[i + 1]?.text ?? "";
      const isNextPlace =
        findPlace(next)?.certain ||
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
      if (person && !findPlace(phrase.text)) unknown.push(phrase.text);
      else addPlace(phrase.text, phrase, Led.VERB);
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
    // "Tú khoa Bitexco" is how "Tú qua Bitexco" is misheard.
    const before = found.at(-1);
    if (spoken && toSite && before && normalizeSearch(before.text) === "khoa")
      before.certain = false;
    const isWithSite =
      last !== undefined &&
      phrase.joined &&
      (people.length === last.peopleBefore || withSite.has(people.at(-1)!));
    if (isWithSite) found.forEach((person) => withSite.add(person));
    people.push(...found);
    if (toSite) {
      // "mai Vincom": a worker called Mai, or tomorrow.
      const isLed = found.some(({ certain }) => certain);
      addPlace(rest, phrase, isLed ? Led.NAMES : Led.NOTHING);
    }
    // "1 thợ mới" is read as a whole or not at all.
    else if (found.length === 0) unknown.push(phrase.text);
    else if (rest && !saysNothing(rest)) unknown.push(rest);
  }

  const withFloors = (said: string) =>
    [said, ...floors.map((floor) => floor.text)].join(" ");
  const joined = places.map(({ text: said }) => said).join(", ");
  const site = places.map((one) => one.site).join(", ");
  const place = site ? findPlace(withFloors(site)) : null;
  const options = places.map((one) => findPlace(one.site)?.options ?? []);
  const samePlace =
    places.every(({ text: said }) => said === places[0].text) ||
    // "Vincom, Đồng Khởi": two halves of one name, with nobody in between.
    (Boolean(place?.certain) &&
      places.every((one) => one.peopleBefore === places[0].peopleBefore));
  const many_places = places.length > 1 && !samePlace;

  const setOfFloors = (said: typeof floors) =>
    [
      ...new Set(said.map(({ text: floor }) => floor.trim().toLowerCase())),
    ].join(", ");
  const lengthOf = (said: Length[]): SiteGroup["length"] =>
    said.length === 0
      ? null
      : {
          text: said.map(({ text: length }) => length).join(", "),
          days:
            new Set(said.map(({ days }) => days)).size === 1
              ? said[0].days
              : null,
        };
  const asked = (group: Match[]) =>
    negated ? group.map((person) => ({ ...person, certain: false })) : group;
  // One site, also when named in two halves: everybody goes there.
  const isOneSite =
    places.length <= 1 ||
    (!many_places && places.some(({ text: said }) => said !== places[0].text));
  const oneSite = (): SiteGroup[] =>
    people.length === 0 && !joined
      ? []
      : [
          {
            place: joined
              ? {
                  text: joined,
                  options: (place?.options ?? []).slice(0, MAX_SITES),
                  certain:
                    (place?.certain ?? false) &&
                    !places.some(({ doubtful }) => doubtful),
                }
              : null,
            people: asked(distinct(people)),
            length: lengthOf(lengths),
            floor: setOfFloors(floors),
          },
        ];
  const eachSite = (): SiteGroup[] => {
    // A floor belongs to the nearest site, a length to the site before it.
    const gap = (one: (typeof places)[number], at: number) =>
      Math.max(one.at - at, at - one.end);
    const nearest = (at: number) =>
      places.reduce((best, one) => (gap(one, at) < gap(best, at) ? one : best));
    const siteBefore = (at: number) =>
      places.findLast((one) => one.at < at) ?? places[0];
    const mentions = places.map((one) => {
      const ownFloors = floors.filter(({ at }) => nearest(at) === one);
      const said = [one.site, ...ownFloors.map((floor) => floor.text)].join(
        " "
      );
      const found = findPlace(said);
      return {
        ...one,
        key: found?.certain ? `${found.options[0]}` : normalizeSearch(said),
        found,
        floors: ownFloors,
        lengths: lengths.filter(({ at }) => siteBefore(at) === one),
      };
    });
    return groupBySite(mentions, people, afterSite, withSite).map((group) => ({
      place: {
        text: group.places[0].text,
        options: (group.places[0].found?.options ?? []).slice(0, MAX_SITES),
        certain:
          (group.places[0].found?.certain ?? false) &&
          !group.places.some(({ doubtful }) => doubtful),
      },
      people: asked(group.people),
      length: lengthOf(group.places.flatMap((one) => one.lengths)),
      floor: setOfFloors(group.places.flatMap((one) => one.floors)),
    }));
  };
  const groups = isOneSite ? oneSite() : eachSite();

  return {
    people: distinct(people).map((person) => ({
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
    groups,
    start,
  };
};
