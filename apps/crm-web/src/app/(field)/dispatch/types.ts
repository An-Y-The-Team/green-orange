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

/** One row of the site picker, flattened so the phone gets only what it shows. */
export interface SiteOption {
  id: number;
  name: string;
  detail: string;
  /** Folded name + address + client + code: what typing matches against. */
  search: string;
}
