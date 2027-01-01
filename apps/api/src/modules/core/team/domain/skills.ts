/** A workspace's own skills (docs/features/skills.md): kept, changed and told to the roles they are for. */
import { HttpStatus, Injectable, type OnModuleInit } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { OwnSkills } from "@/modules/core/ai/ai.module";
import type { SaveSkillDto, SkillDto } from "./skill.dto";
import { readSkill, rolesOf, SKILLS_MAX, type SkillValue, toldTo } from "./skill-rules";
import { SkillEvent } from "./team.events";

const FIELDS = { id: true, name: true, text: true, roles: true, enabled: true, updatedAt: true } as const;
const ORDER = [{ createdAt: "asc" }, { id: "asc" }] as const;

/**
 * A workspace's own skills (docs/features/skills.md): what its people wrote about how their work
 * should be written and look, told to the roles they chose with every piece of work, after the
 * team's own craft. The one home of them: whoever runs a role's call reads them here each time
 * (`OwnSkills`), and none keeps a copy. Who may call what is the controller's job; a skill's name
 * and words are never logged or put in an audit event.
 */
@Injectable()
export class Skills implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly own: OwnSkills,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Skills.name);
  }

  onModuleInit(): void {
    this.own.register(async (workspaceId, role) => {
      const skills = await this.prisma.teamSkill.findMany({ where: { workspaceId, enabled: true }, orderBy: [...ORDER], select: { name: true, text: true, roles: true, enabled: true } });
      return skills.filter((skill) => toldTo(skill, role)).map(({ name, text }) => ({ name, text }));
    });
  }

  /** Every skill of the workspace, oldest first. */
  async list(workspaceId: string): Promise<SkillDto[]> {
    const skills = await this.prisma.teamSkill.findMany({ where: { workspaceId }, orderBy: [...ORDER], select: FIELDS });
    return skills.map((skill) => ({ ...skill, roles: rolesOf(skill.roles) }));
  }

  /** Adds a skill. Refused with `validation_failed`, or `skills_full` at `SKILLS_MAX`. */
  async add(workspaceId: string, userId: string, input: SaveSkillDto): Promise<SkillDto> {
    const value = read(input);
    const now = this.clock.now();
    const skill = await this.prisma.$transaction(async (tx) => {
      // One at a time per workspace, so two people adding at once cannot pass the limit together.
      await tx.$queryRaw`SELECT 1 FROM "workspaces" WHERE "id" = ${workspaceId}::uuid FOR UPDATE`;
      if ((await tx.teamSkill.count({ where: { workspaceId } })) >= SKILLS_MAX) throw new AppException(ErrorCode.skills_full, HttpStatus.CONFLICT, `A workspace keeps at most ${String(SKILLS_MAX)} skills`);
      const made = await tx.teamSkill.create({ data: { workspaceId, ...value, createdAt: now, updatedAt: now, updatedById: userId }, select: FIELDS });
      await this.audit.record({ actor: userActor(userId), action: AuditAction.skillAdded, target: { type: AuditTarget.workspace, id: workspaceId }, after: told(made.id, value) }, tx);
      return made;
    });
    this.logger.info({ event: SkillEvent.added, workspaceId, actorId: userId, skillId: skill.id, roles: value.roles, enabled: value.enabled }, "Skill added");
    return { ...skill, roles: value.roles };
  }

  /** Replaces a skill whole. Refused with `validation_failed`, or `skill_not_found` for one that is not this workspace's. */
  async change(workspaceId: string, userId: string, skillId: string, input: SaveSkillDto): Promise<SkillDto> {
    const value = read(input);
    const skill = await this.prisma.$transaction(async (tx) => {
      const before = await tx.teamSkill.findFirst({ where: { id: skillId, workspaceId }, select: FIELDS });
      if (!before) throw notFound();
      const saved = await tx.teamSkill.update({ where: { id: skillId }, data: { ...value, updatedAt: this.clock.now(), updatedById: userId }, select: FIELDS });
      // Who it is for and whether it is on, and only that the words changed: never the words.
      await this.audit.record(
        { actor: userActor(userId), action: AuditAction.skillChanged, target: { type: AuditTarget.workspace, id: workspaceId }, before: told(skillId, { roles: rolesOf(before.roles), enabled: before.enabled }), after: { ...told(skillId, value), words: before.name !== value.name || before.text !== value.text } },
        tx,
      );
      return saved;
    });
    this.logger.info({ event: SkillEvent.changed, workspaceId, actorId: userId, skillId, roles: value.roles, enabled: value.enabled }, "Skill changed");
    return { ...skill, roles: value.roles };
  }

  /** Removes a skill for good. Refused with `skill_not_found` for one that is not this workspace's. */
  async remove(workspaceId: string, userId: string, skillId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.teamSkill.findFirst({ where: { id: skillId, workspaceId }, select: FIELDS });
      if (!before) throw notFound();
      await tx.teamSkill.delete({ where: { id: skillId } });
      await this.audit.record({ actor: userActor(userId), action: AuditAction.skillRemoved, target: { type: AuditTarget.workspace, id: workspaceId }, before: told(skillId, { roles: rolesOf(before.roles), enabled: before.enabled }) }, tx);
    });
    this.logger.info({ event: SkillEvent.removed, workspaceId, actorId: userId, skillId }, "Skill removed");
  }
}

function read(input: SaveSkillDto): SkillValue {
  const read = readSkill(input);
  if ("problems" in read) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", read.problems);
  return read.value;
}

const notFound = () => new AppException(ErrorCode.skill_not_found, HttpStatus.NOT_FOUND, "No such skill in this workspace");

/** What an audit event says of a skill: which one, who it is for and whether it is on. */
const told = (skillId: string, skill: Pick<SkillValue, "roles" | "enabled">) => ({ skillId, roles: skill.roles.join(","), enabled: skill.enabled });
