import { HttpStatus, type PipeTransform } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { OutputKind } from "@/generated/prisma/enums";

/** A path's kind of output, or `validation_failed`. */
export class OutputKindPipe implements PipeTransform<string, OutputKind> {
  transform(value: string): OutputKind {
    if ((Object.values(OutputKind) as string[]).includes(value)) return value as OutputKind;
    throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "No such kind of output", [{ field: "kind", rule: "isIn" }]);
  }
}
