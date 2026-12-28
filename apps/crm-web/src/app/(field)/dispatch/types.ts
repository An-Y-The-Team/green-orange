// "Giao việc", mirrored from crm-api-nest src/dispatches. Nest only.
import type { CrewMemberRef, ProjectRef } from "@/app/(dashboard)/crew/types";

import type { Presence } from "./enums";

export interface DispatchSite extends ProjectRef {
  location?: { name: string; address: string } | null;
}

export interface Dispatch {
  id: number;
  project_id: number | null; // null = only a place, waiting for the office
  place: string | null;
  note: string | null;
  work_date: string;
  until_done: boolean;
  created_by: string | null;
  created_at: string; // full ISO
  project: DispatchSite | null;
  crew: CrewMemberRef[];
}

export interface BoardPerson extends CrewMemberRef {
  presence: Presence;
  start_time: string | null;
  end_time: string | null;
}

export interface FieldBoard {
  today_date: string; // Vietnam's date, whatever timezone this server runs in
  sites: { project: DispatchSite; crew: BoardPerson[] }[];
  waiting: Dispatch[];
}

/** POST /dispatches/read: what one sentence says. A suggestion, nothing is saved. */
export interface SentenceReading {
  /** Only `certain` people are ticked; the rest are asked about. */
  people: { text: string; options: number[]; certain: boolean }[];
  /** Her own words, and the công trình they may mean, best first. */
  place: { text: string; options: number[] } | null;
  many_places: boolean;
  /** Null = no day named. `date` null = named, but it could be several days. */
  day: { text: string; date: string | null } | null;
  until_done: boolean;
  note: string;
  unknown: string[];
  // The API also sends `groups` and `start`: the same sentence as a plan with
  // several sites. Not used here, one lượt holds one site.
}

/** One row of the site picker, flattened so the phone gets only what it shows. */
export interface SiteOption {
  id: number;
  name: string;
  detail: string;
  /** Folded name + address + client + code: what typing matches against. */
  search: string;
}
