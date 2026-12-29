import type { Match } from "../common/match-names";

// "Hiếu qua Vincom, Tú qua Bitexco" → who goes where. A person is only
// `certain` in a group when the words cannot also mean the other site.

/** What leads from the names to the site. */
export enum Led {
  /** "Hiếu qua Vincom" */
  VERB = "verb",
  /** "Hiếu Vincom" */
  NAMES = "names",
  /** "Vincom: Hiếu" */
  NOTHING = "nothing",
}

export interface SaidPlace {
  /** Equal for two mentions of one site. */
  key: string;
  /** How many of the people were named before it. */
  peopleBefore: number;
  led: Led;
}

export interface Group<Place> {
  places: Place[];
  people: Match[];
}

const unsure = (people: Match[]): Match[] =>
  people.map((person) => ({ ...person, certain: false }));
const idOf = (person: Match) => person.options.join();
/** Each person once, however often they were named. */
export const distinct = (people: Match[]): Match[] =>
  people.filter(
    (person, i) => people.findIndex((one) => idOf(one) === idOf(person)) === i
  );

export const groupBySite = <Place extends SaidPlace>(
  places: Place[],
  people: Match[],
  /** Named straight after a site, with the certainty they would have alone. */
  afterSite: Map<Match, boolean>,
  /** "qua Vincom với Nam": with those at Vincom, or the start of the next part. */
  joined: Set<Match>
): Group<Place>[] => {
  const stay: Match[][] = places.map(() => []);
  const before = places.map((place, i) =>
    people.slice(places[i - 1]?.peopleBefore ?? 0, place.peopleBefore)
  );
  const mentions: Match[][] = places.map(() => []);
  before.forEach((group, i) => {
    const withPrevious = group.filter((person) => joined.has(person));
    if (i === 0 || withPrevious.length === 0) return;
    // "…với Nam, Tú qua Bitexco": Tú is the one who goes to Bitexco.
    if (withPrevious.length < group.length) {
      before[i] = group.filter((person) => !joined.has(person));
      stay[i - 1] = unsure(withPrevious);
    } else before[i] = unsure(group);
  });
  places.forEach(({ led }, i) => {
    const previous = mentions[i - 1] ?? [];
    const isPreviousSure = previous.some(({ certain }) => certain);
    // "qua Bitexco Khoa ở Lotte": the verb shows Khoa starts a new part.
    if (led === Led.VERB)
      mentions[i] = before[i].map((person) => ({
        ...person,
        certain: afterSite.get(person) ?? person.certain,
      }));
    else if (i === 0) mentions[i] = before[i];
    // "Hiếu Vincom, Tú Bitexco", but "Vincom thì Hiếu Bitexco thì Tú".
    else if (led === Led.NAMES)
      mentions[i] = isPreviousSure ? before[i] : unsure(before[i]);
    // "Vincom: Hiếu, Bitexco: Tú": the names follow their site.
    else if (previous.length === 0) mentions[i - 1] = before[i];
    else if (isPreviousSure) mentions[i] = unsure(before[i]);
    else mentions[i - 1] = [...previous, ...unsure(before[i])];
  });
  const last = places.length - 1;
  const tail = people.slice(places[last].peopleBefore);
  mentions[last] =
    mentions[last].length === 0 ? tail : [...mentions[last], ...unsure(tail)];

  stay.forEach((group, i) => mentions[i].push(...group));

  const keys = [...new Set(places.map(({ key }) => key))];
  const peopleAt = (key: string) =>
    places.flatMap((place, i) => (place.key === key ? mentions[i] : []));
  for (const key of keys.filter((one) => peopleAt(one).length === 0)) {
    const i = places.findIndex((place) => place.key === key);
    // "Vincom Hiếu Nam qua Bitexco": Hiếu may be the one at Vincom.
    if ((before[i + 1]?.length ?? 0) > 1)
      mentions[i + 1] = unsure(mentions[i + 1]);
    // "Hiếu Nam qua Vincom với Bitexco": both at both, or one each?
    else if (i > 0) {
      mentions[i - 1] = unsure(mentions[i - 1]);
      mentions[i] = mentions[i - 1];
    }
  }

  const groups = keys.map((key) => ({
    places: places.filter((place) => place.key === key),
    people: distinct(peopleAt(key)),
  }));
  const isElsewhere = (person: Match, here: Group<Place>) =>
    groups.some(
      (group) =>
        group !== here && group.people.some((one) => idOf(one) === idOf(person))
    );
  return groups.map((group) => ({
    ...group,
    people: group.people.map((person) => ({
      ...person,
      // Two sites in one day, or she corrected herself.
      certain: person.certain && !isElsewhere(person, group),
    })),
  }));
};
