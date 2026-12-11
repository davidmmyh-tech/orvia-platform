import { applyDecorators, HttpStatus, Injectable, type PipeTransform } from "@nestjs/common";
import { ApiParam } from "@nestjs/swagger";
import { type ContentKey, contentKeys, isContentKey } from "@orvia/content/schemas";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";

/** The `:key` route param: one of the entry keys, else 404. */
@Injectable()
export class ContentKeyPipe implements PipeTransform<string, ContentKey> {
  transform(value: string): ContentKey {
    if (!isContentKey(value)) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Unknown content entry");
    return value;
  }
}

export const ApiContentKeyParam = () =>
  applyDecorators(ApiParam({ name: "key", enum: contentKeys, enumName: "ContentKey", description: "The entry.", example: "landing" }));
