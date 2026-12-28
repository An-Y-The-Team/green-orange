/** Mirrors crm-api-nest src/dispatches/board.ts. */
export enum Presence {
  ON_SITE = "on_site",
  DONE = "done",
  NOT_YET = "not_yet",
}

/** Which day chip is on. The date itself is read from the phone on submit. */
export enum DayChoice {
  TODAY = "today",
  TOMORROW = "tomorrow",
  OTHER = "other",
}
