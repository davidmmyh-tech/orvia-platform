import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { Prisma } from "../../../../../generated/prisma/client";
import type { StaffRole } from "../../../../../generated/prisma/enums";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { generatePassword, PasswordHasher } from "../../../auth/auth.module";
import { toStaffAccount } from "../../domain/staff-account.dto";
import { StaffEvent } from "../../domain/staff.events";
import type { CreatedStaffDto } from "./create-staff.dto";

export type CreateStaffInput = { username: string; displayName: string; role: StaffRole; password?: string };

@Injectable()
export class CreateStaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CreateStaffService.name);
  }

  /** `actorId` is null when created on the server (staff:create). */
  async create(input: CreateStaffInput, actorId: string | null): Promise<CreatedStaffDto> {
    const generatedPassword = input.password ? null : generatePassword();
    const passwordHash = await this.passwords.hash(input.password ?? generatedPassword!);

    try {
      const staff = await this.prisma.staffUser.create({
        data: { username: input.username, displayName: input.displayName, role: input.role, passwordHash },
      });
      this.logger.info({ event: StaffEvent.created, actorId, staffId: staff.id, role: staff.role }, "Staff account created");
      return { account: toStaffAccount(staff), generatedPassword };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppException(ErrorCode.username_taken, HttpStatus.CONFLICT, "Username already in use");
      }
      throw error;
    }
  }
}
