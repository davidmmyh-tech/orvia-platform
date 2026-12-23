import { type CallHandler, type ExecutionContext, Injectable, PayloadTooLargeException } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Observable } from "rxjs";
import { fileTooLarge } from "./files";
import { MAX_UPLOAD_BYTES } from "./file-rules";

/** The one file of an upload, as the interceptor leaves it on the request. */
export interface UploadedBytes {
  buffer: Buffer;
  originalname: string;
}

/**
 * Reads the `file` part of an upload into memory, and stops reading at the cap: a huge body is
 * never held whole. A file over the cap is refused as `file_too_large`, like one the service refuses.
 * The file's name is read as UTF-8, which is what browsers send: the reader's default is Latin-1,
 * which turns an Arabic name into noise.
 */
@Injectable()
export class UploadInterceptor extends FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 }, defParamCharset: "utf8" }) {
  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    try {
      return await super.intercept(context, next);
    } catch (error) {
      if (error instanceof PayloadTooLargeException) throw fileTooLarge();
      throw error;
    }
  }
}
