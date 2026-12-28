-- "Giao việc" from the boss's phone. Assignment.dispatch_id stays NULL for every
-- row the office made, so existing phân công are untouched.
-- Hand-trimmed: `migrate diff` also lists the trigram indexes, name_norm and
-- grand_total, which are raw-SQL objects Prisma cannot model, not drift.
CREATE TABLE "Dispatch" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER,
    "place" TEXT,
    "note" TEXT,
    "work_date" DATE NOT NULL,
    "until_done" BOOLEAN NOT NULL DEFAULT false,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dispatch_pkey" PRIMARY KEY ("id"),
    -- A dispatch always says where: a công trình, or at least the typed place.
    CONSTRAINT "dispatch_has_site" CHECK ("project_id" IS NOT NULL OR "place" IS NOT NULL)
);

CREATE TABLE "_CrewMemberToDispatch" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_CrewMemberToDispatch_AB_pkey" PRIMARY KEY ("A","B")
);

ALTER TABLE "Assignment" ADD COLUMN "dispatch_id" INTEGER;

CREATE INDEX "Dispatch_project_id_idx" ON "Dispatch"("project_id");
CREATE INDEX "Dispatch_created_at_idx" ON "Dispatch"("created_at");
CREATE INDEX "_CrewMemberToDispatch_B_index" ON "_CrewMemberToDispatch"("B");
CREATE INDEX "Assignment_dispatch_id_idx" ON "Assignment"("dispatch_id");

ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_dispatch_id_fkey" FOREIGN KEY ("dispatch_id") REFERENCES "Dispatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Dispatch" ADD CONSTRAINT "Dispatch_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_CrewMemberToDispatch" ADD CONSTRAINT "_CrewMemberToDispatch_A_fkey" FOREIGN KEY ("A") REFERENCES "CrewMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_CrewMemberToDispatch" ADD CONSTRAINT "_CrewMemberToDispatch_B_fkey" FOREIGN KEY ("B") REFERENCES "Dispatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
