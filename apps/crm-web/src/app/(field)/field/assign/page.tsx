import { CrewMemberStatus } from "@/app/(dashboard)/crew/enums";
import { listCrew } from "@/app/(dashboard)/crew/queries";
import { ProjectStage, ProjectStatus } from "@/app/(dashboard)/projects/enums";
import { listProjects } from "@/app/(dashboard)/projects/queries";
import { BackLink } from "@/components/back-link/back-link";
import { BACK_TO, PROJECT_STAGE_ORDER } from "@/constants/labels";
import { MAX_PAGE_SIZE } from "@/constants/pagination";
import { fold } from "@/utils/fold/fold";

import { Presence } from "../../dispatch/enums";
import { getFieldBoard } from "../../dispatch/queries";
import type { SiteOption } from "../../dispatch/types";
import { siteName } from "../../dispatch/utils/site-name/site-name";
import { AssignForm } from "./assign-form/assign-form";

// Every open stage, not only Thi công: she often sends people before the office
// has moved the job forward, and a missing site would make her type it as new.
const OPEN_STAGES = PROJECT_STAGE_ORDER.filter(
  (stage) => stage !== ProjectStage.CLOSED
).join(",");

export default async function AssignPage() {
  // shortcut: the 500 newest open công trình, move the search to the API past that.
  const [projects, crew, board] = await Promise.all([
    listProjects({
      stage: OPEN_STAGES,
      status: ProjectStatus.ACTIVE,
      limit: MAX_PAGE_SIZE,
    }),
    listCrew({ status: CrewMemberStatus.WORKING, limit: MAX_PAGE_SIZE }),
    getFieldBoard(),
  ]);

  // Recent first: sites on today's board, then jobs in Thi công, then newest.
  const onBoard = board.sites.map((s) => s.project.id);
  const rank = ({ id, stage }: { id: number; stage: ProjectStage }) => {
    const index = onBoard.indexOf(id);
    if (index >= 0) return index;
    return onBoard.length + (stage === ProjectStage.EXECUTION ? 0 : 1);
  };
  const sites: SiteOption[] = [...projects]
    .sort((a, b) => rank(a) - rank(b))
    .map((p) => {
      const name = siteName(p);
      return {
        id: p.id,
        name,
        detail: [name === p.name ? null : p.name, p.client?.name]
          .filter(Boolean)
          .join(" · "),
        search: fold(
          [name, p.name, p.location?.address, p.client?.name, p.code].join(" ")
        ),
      };
    });

  // "Where is everybody": printed on each name so she does not have to go back.
  const whereabouts: Record<number, string> = {};
  for (const { project, crew: people } of board.sites)
    for (const person of people)
      if (person.presence === Presence.ON_SITE || !whereabouts[person.id])
        whereabouts[person.id] = siteName(project);

  return (
    <>
      <BackLink href="/field">{BACK_TO.field}</BackLink>
      <h1 className="mb-4 text-xl font-semibold">Giao việc</h1>
      <AssignForm
        sites={sites}
        crew={crew.map(({ id, name }) => ({ id, name }))}
        whereabouts={whereabouts}
      />
    </>
  );
}
