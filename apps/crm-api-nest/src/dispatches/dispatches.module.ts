import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Transform } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import type { Response } from "express";

import { CurrentUser } from "../auth/current-user.decorator";
import { businessToday } from "../common/business-date";
import { toDate } from "../common/coerce";
import {
  MAX_PAGE_SIZE,
  type PageQuery,
  pageArgs,
  withTotalCount,
} from "../common/pagination";
import { assertProjectOpen } from "../common/project-lock";
import {
  CREW_STATUS_WORKING,
  TIMEKEEPING_STATUS_REJECTED,
  assertAssignmentRefs,
} from "../crew/crew.module";
import { PrismaService } from "../prisma/prisma.service";
import { buildBoard } from "./board";
import { readSentence } from "./read-sentence";

const MAX_CREW = 50;
const MAX_TEXT = 200;
// A whole day's plan said in one go.
const MAX_SENTENCE = 500;
// How long a sent dispatch stays on the office's dashboard. Waiting ones stay
// until somebody deals with them.
const RECENT_DAYS = 2;

const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value
  );

class CreateDispatchDto {
  // Exactly one of the two: checked in create().
  @IsOptional() @IsInt() project_id?: number;
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TEXT)
  place?: string;
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_CREW)
  @ArrayUnique()
  @IsInt({ each: true })
  crew_member_ids: number[];
  @IsDateString() work_date: string;
  @IsOptional() @IsBoolean() until_done?: boolean;
  @IsOptional() @Trim() @IsString() @MaxLength(MAX_TEXT) note?: string;
}

class ResolveDispatchDto {
  @IsInt() project_id: number;
}

class ReadSentenceDto {
  @Trim() @IsString() @MinLength(1) @MaxLength(MAX_SENTENCE) text: string;
  /** The text comes from speech recognition: sound-alike names are asked about. */
  @IsOptional() @IsBoolean() spoken?: boolean;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) today: string;
}

const SITE = {
  select: {
    id: true,
    code: true,
    name: true,
    location: { select: { name: true, address: true } },
  },
} as const;
const PERSON = { select: { id: true, name: true } } as const;
const INCLUDE = {
  project: SITE,
  crew: { ...PERSON, orderBy: { name: "asc" } },
} as const satisfies Prisma.DispatchInclude;

/**
 * The phân công rows of one dispatch. Somebody already on that site for those
 * days is left alone: a second identical row would only be noise, and undoing
 * this dispatch must not remove a row the office made.
 *
 * Exported for the unit test.
 */
export const createDispatchAssignments = async (
  tx: Pick<Prisma.TransactionClient, "assignment">,
  dispatch: {
    id: number;
    project_id: number;
    work_date: Date;
    until_done: boolean;
    crew: { id: number }[];
  }
) => {
  const { project_id, work_date } = dispatch;
  const to_date = dispatch.until_done ? null : work_date;
  const crewIds = dispatch.crew.map((c) => c.id);
  const covered = await tx.assignment.findMany({
    where: {
      project_id,
      crew_member_id: { in: crewIds },
      from_date: { lte: work_date },
      OR: [
        { to_date: null },
        ...(to_date ? [{ to_date: { gte: to_date } }] : []),
      ],
    },
    select: { crew_member_id: true },
  });
  const skip = new Set(covered.map((a) => a.crew_member_id));
  await tx.assignment.createMany({
    data: crewIds
      .filter((id) => !skip.has(id))
      .map((crew_member_id) => ({
        project_id,
        crew_member_id,
        from_date: work_date,
        to_date,
        dispatch_id: dispatch.id,
      })),
  });
};

@Controller("dispatches")
export class DispatchesController {
  constructor(private readonly prisma: PrismaService) {}

  private async assertCanAssign(projectId: number, crewIds: number[]) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new BadRequestException("project_id does not exist");
    await assertProjectOpen(this.prisma, projectId);
    await this.assertCrew(crewIds);
  }

  private async assertCrew(crewIds: number[]) {
    await Promise.all(
      crewIds.map((crew_member_id) =>
        assertAssignmentRefs(this.prisma, { crew_member_id })
      )
    );
  }

  /** The boss's first screen: today's sites and people, plus what still waits. */
  @Get("board")
  async board() {
    const today = businessToday();
    const [assignments, shifts, waiting] = await Promise.all([
      this.prisma.assignment.findMany({
        where: {
          from_date: { lte: today },
          OR: [{ to_date: null }, { to_date: { gte: today } }],
          project: { stage: { not: "closed" }, status: "active" },
        },
        select: { dispatch_id: true, project: SITE, crew_member: PERSON },
        orderBy: [{ from_date: "desc" }, { id: "desc" }],
        take: MAX_PAGE_SIZE,
      }),
      this.prisma.timekeepingRecord.findMany({
        where: {
          work_date: today,
          status: { not: TIMEKEEPING_STATUS_REJECTED },
        },
        select: {
          status: true,
          start_time: true,
          end_time: true,
          project: SITE,
          crew_member: PERSON,
        },
        orderBy: { id: "asc" },
        take: MAX_PAGE_SIZE,
      }),
      this.prisma.dispatch.findMany({
        where: { project_id: null },
        include: INCLUDE,
        orderBy: { id: "desc" },
        take: MAX_PAGE_SIZE,
      }),
    ]);
    return {
      today_date: today,
      sites: buildBoard(assignments, shifts),
      waiting,
    };
  }

  /** The office's list: everything still waiting, plus the last few days. */
  @Get()
  list(@Res({ passthrough: true }) res: Response, @Query() page: PageQuery) {
    const since = businessToday();
    since.setUTCDate(since.getUTCDate() - RECENT_DAYS);
    const where = {
      OR: [{ project_id: null }, { created_at: { gte: since } }],
    };
    return withTotalCount(
      res,
      this.prisma.dispatch.findMany({
        where,
        include: INCLUDE,
        orderBy: { id: "desc" },
        ...pageArgs(page),
      }),
      this.prisma.dispatch.count({ where })
    );
  }

  @Post()
  @HttpCode(201)
  async create(
    @Body() dto: CreateDispatchDto,
    @CurrentUser() username?: string
  ) {
    if ((dto.project_id == null) === (dto.place == null))
      throw new BadRequestException("send either project_id or place");
    if (dto.project_id != null)
      await this.assertCanAssign(dto.project_id, dto.crew_member_ids);
    else await this.assertCrew(dto.crew_member_ids);

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.dispatch.create({
        data: {
          project_id: dto.project_id ?? null,
          place: dto.place ?? null,
          note: dto.note || null,
          work_date: toDate(dto.work_date)!,
          until_done: dto.until_done ?? false,
          created_by: username ?? null,
          crew: { connect: dto.crew_member_ids.map((id) => ({ id })) },
        },
        include: INCLUDE,
      });
      if (row.project_id !== null)
        await createDispatchAssignments(tx, {
          ...row,
          project_id: row.project_id,
        });
      return row;
    });
  }

  /**
   * "Hiếu với Nam qua Vincom chiều nay" → the fields of the form. Saves nothing
   * and calls nobody: the matching is rules, on this server.
   */
  @Post("read")
  @HttpCode(200)
  async read(@Body() { text, today, spoken }: ReadSentenceDto) {
    // The same open công trình and working crew the form offers.
    const [roster, projects] = await Promise.all([
      this.prisma.crewMember.findMany({
        where: { status: CREW_STATUS_WORKING },
        select: { id: true, name: true },
        take: MAX_PAGE_SIZE,
      }),
      this.prisma.project.findMany({
        where: { stage: { not: "closed" }, status: "active" },
        select: {
          id: true,
          name: true,
          location: { select: { name: true, address: true } },
          client: { select: { name: true } },
        },
        orderBy: { id: "desc" },
        take: MAX_PAGE_SIZE,
      }),
    ]);
    return readSentence({
      text,
      today,
      spoken,
      roster,
      jobs: projects.map(({ id, name, location, client }) => ({
        id,
        name,
        location_name: location?.name ?? "",
        address: [location?.address, client?.name].filter(Boolean).join(" "),
      })),
    });
  }

  /** "Gắn vào công trình": the office names the job behind a typed place. */
  @Post(":id/resolve")
  @HttpCode(200)
  async resolve(
    @Param("id", ParseIntPipe) id: number,
    @Body() { project_id }: ResolveDispatchDto
  ) {
    const waiting = await this.prisma.dispatch.findUnique({
      where: { id },
      include: { crew: PERSON },
    });
    if (!waiting) throw new NotFoundException("Dispatch not found");
    await this.assertCanAssign(
      project_id,
      waiting.crew.map((c) => c.id)
    );

    return this.prisma.$transaction(async (tx) => {
      // The IS NULL is the lock: two people attaching at once, one wins.
      const { count } = await tx.dispatch.updateMany({
        where: { id, project_id: null },
        data: { project_id },
      });
      if (count === 0)
        throw new ConflictException("dispatch already has a project");
      await createDispatchAssignments(tx, { ...waiting, project_id });
      return tx.dispatch.findUnique({ where: { id }, include: INCLUDE });
    });
  }

  /** Undo. The phân công rows it created go with it (ON DELETE CASCADE). */
  @Delete(":id")
  @HttpCode(204)
  async remove(@Param("id", ParseIntPipe) id: number) {
    const row = await this.prisma.dispatch.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Dispatch not found");
    await assertProjectOpen(this.prisma, row.project_id);
    await this.prisma.dispatch.delete({ where: { id } });
  }
}

@Module({ controllers: [DispatchesController] })
export class DispatchesModule {}
