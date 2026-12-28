import type { Dispatch, DispatchSite } from "../../types";

// The địa điểm POST /clients creates for a cá nhân: a placeholder, not a place.
const DEFAULT_LOCATION = "Mặc định";

/** What people call the site: the building, not the CT code or the job title. */
export const siteName = (site: Pick<DispatchSite, "name" | "location">) => {
  const building = site?.location?.name?.trim();
  return building && building !== DEFAULT_LOCATION ? building : site?.name;
};

export const dispatchSiteName = (
  dispatch: Pick<Dispatch, "project" | "place">
) => (dispatch?.project ? siteName(dispatch.project) : (dispatch?.place ?? ""));
