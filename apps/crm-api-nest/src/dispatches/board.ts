import { TIMEKEEPING_STATUS_OPEN } from "../crew/crew.module";

export enum Presence {
  ON_SITE = "on_site", // clocked in, not out
  DONE = "done", // has a finished shift today
  NOT_YET = "not_yet", // assigned, nothing clocked
}

type Site = { id: number; code: string; name: string };
type Person = { id: number; name: string };

export type BoardAssignment<P extends Site> = {
  dispatch_id: number | null;
  project: P;
  crew_member: Person;
};

export type BoardShift<P extends Site> = {
  status: string;
  start_time: string | null;
  end_time: string | null;
  project: P;
  crew_member: Person;
};

type BoardPerson = Person & {
  presence: Presence;
  start_time: string | null;
  end_time: string | null;
};

/**
 * "Hôm nay ai ở đâu": everyone assigned today, plus anyone who clocked in at a
 * site they were not assigned to. Sites with somebody clocked in, or sent from
 * the boss's phone, come first; an old open-ended phân công sinks to the bottom.
 */
export const buildBoard = <P extends Site>(
  assignments: BoardAssignment<P>[],
  shifts: BoardShift<P>[]
) => {
  const sites = new Map<
    number,
    { project: P; live: boolean; crew: Map<number, BoardPerson> }
  >();
  const siteOf = (project: P) => {
    const site = sites.get(project.id) ?? {
      project,
      live: false,
      crew: new Map<number, BoardPerson>(),
    };
    sites.set(project.id, site);
    return site;
  };

  for (const { project, crew_member, dispatch_id } of assignments) {
    const site = siteOf(project);
    site.live ||= dispatch_id !== null;
    site.crew.set(crew_member.id, {
      ...crew_member,
      presence: Presence.NOT_YET,
      start_time: null,
      end_time: null,
    });
  }

  for (const { project, crew_member, ...shift } of shifts) {
    const site = siteOf(project);
    site.live = true;
    // A manual row and a mini-app row can share the day: still clocked in wins.
    if (site.crew.get(crew_member.id)?.presence === Presence.ON_SITE) continue;
    site.crew.set(crew_member.id, {
      ...crew_member,
      presence:
        shift.status === TIMEKEEPING_STATUS_OPEN
          ? Presence.ON_SITE
          : Presence.DONE,
      start_time: shift.start_time,
      end_time: shift.end_time,
    });
  }

  return [...sites.values()]
    .sort((a, b) => Number(b.live) - Number(a.live))
    .map(({ project, crew }) => ({ project, crew: [...crew.values()] }));
};
