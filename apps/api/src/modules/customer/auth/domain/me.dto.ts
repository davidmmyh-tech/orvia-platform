import { ApiProperty } from "@nestjs/swagger";
import { AccountRole, Currency, Locale } from "../../../../generated/prisma/enums";
import type { PrismaService } from "../../../../infra/database/prisma.service";

export class MeUserDto {
  @ApiProperty({ format: "uuid", example: "3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f" })
  id: string;

  @ApiProperty({ description: "Lowercase.", example: "owner@example.test" })
  email: string;

  @ApiProperty({ example: "Test Owner" })
  name: string;

  @ApiProperty({ description: "The language of the dashboard and of emails.", enum: Locale, enumName: "Locale", example: "en" })
  locale: Locale;
}

export class MeAccountDto {
  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" })
  id: string;

  @ApiProperty({ description: "The caller's role in this account.", enum: AccountRole, enumName: "AccountRole", example: "owner" })
  role: AccountRole;

  @ApiProperty({ description: "ISO 3166-1 alpha-2.", example: "EG" })
  billingCountry: string;

  @ApiProperty({ enum: Currency, enumName: "Currency", example: "EGP" })
  currency: Currency;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Set while the account is scheduled for deletion: the date it is deleted. Its workspaces are left out of `workspaces`." })
  deletionScheduledFor: Date | null;

  @ApiProperty({ type: [String], description: "Names of the workspaces the caller can open in this account, oldest first, also while it is being deleted: accounts have no name of their own.", example: ["Test Business 1"] })
  workspaceNames: string[];
}

export class MeWorkspaceDto {
  @ApiProperty({ format: "uuid", example: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e" })
  id: string;

  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" })
  accountId: string;

  @ApiProperty({ example: "Test Business 1" })
  name: string;
}

/** Everything the dashboard needs to start, in one call. */
export class MeDto {
  @ApiProperty({ type: MeUserDto })
  user: MeUserDto;

  @ApiProperty({ type: [MeAccountDto] })
  accounts: MeAccountDto[];

  @ApiProperty({ type: [MeWorkspaceDto], description: "The workspaces the caller can open: all of an account they administer, else those given to them. None of an account scheduled for deletion." })
  workspaces: MeWorkspaceDto[];
}

export async function loadMe(prisma: PrismaService, userId: string): Promise<MeDto> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      locale: true,
      memberships: {
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          account: { select: { id: true, billingCountry: true, currency: true, workspaces: { orderBy: { createdAt: "asc" }, select: { id: true, accountId: true, name: true } } } },
          workspaces: { select: { workspace: { select: { id: true, accountId: true, name: true, createdAt: true } } } },
        },
      },
    },
  });

  const { memberships, ...profile } = user;
  const deletions = await prisma.accountDeletion.findMany({ where: { accountId: { in: memberships.map((m) => m.account.id) }, status: "scheduled" }, select: { accountId: true, dueAt: true } });
  const dueAt = new Map(deletions.map((d) => [d.accountId, d.dueAt]));
  const opens = (m: (typeof memberships)[number]) =>
    // The owner and admins open every workspace.
    m.role !== "member"
      ? m.account.workspaces
      : m.workspaces
          .map((access) => access.workspace)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map(({ id, accountId, name }) => ({ id, accountId, name }));
  return {
    user: profile,
    accounts: memberships.map((m) => ({
      id: m.account.id,
      role: m.role,
      billingCountry: m.account.billingCountry,
      currency: m.account.currency,
      deletionScheduledFor: dueAt.get(m.account.id) ?? null,
      workspaceNames: opens(m).map((w) => w.name),
    })),
    workspaces: memberships.flatMap((m) => (dueAt.has(m.account.id) ? [] : opens(m))),
  };
}
