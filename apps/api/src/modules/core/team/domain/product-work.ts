import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { MediaRunner } from "@/modules/core/ai/ai.module";
import { Files } from "@/modules/core/files/files.module";
import { photoLimits, type ProductMake, productAskProblem } from "./product-rules";
import type { ProductOptionsDto, TaskWorkDto } from "./task-work.dto";
import { newSeed, Tasks } from "./tasks";
import { TaskEvent } from "./team.events";

/**
 * Asking the Product designer for work (docs/features/team-roles.md, The Product designer): a
 * person picks photos of the product, or describes it, and says what to make. The ask becomes a
 * task of no campaign that the worker runs like any other; its result is reviewed like any
 * draft. The note is never logged.
 */
@Injectable()
export class ProductWork {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: Tasks,
    private readonly files: Files,
    private readonly media: MediaRunner,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProductWork.name);
  }

  /** What can be asked for now, and how many photos the models in use take: what the page offers. */
  async options(): Promise<ProductOptionsDto> {
    const [image, model3d] = await Promise.all([this.media.limits("image"), this.media.limits("model3d")]);
    return {
      // A shot is drawn from the product's photo: an image model that takes no picture cannot make one.
      shots: { available: (image?.maxInputs ?? 0) > 0, ...photoLimits(image?.maxInputs ?? 0) },
      model3d: { available: model3d !== null && model3d.maxInputs > 0, ...photoLimits(model3d?.maxInputs ?? 0) },
      // In words, the product is drawn first: both models are needed.
      model3dFromWords: image !== null && model3d !== null && model3d.maxInputs > 0,
    };
  }

  /**
   * Queues the work. Refused before anything is queued with
   * `validation_failed` for an ask that lacks what it needs (`note`, `fileIds`) or a file that is
   * not a picture of this workspace (`fileIds`, `exists`). Credits are held when it runs, not here.
   */
  async ask(workspaceId: string, userId: string, input: { make: ProductMake; fileIds: string[]; note: string }): Promise<TaskWorkDto> {
    const problem = productAskProblem(input.make, input.note, input.fileIds.length);
    if (problem) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [problem]);
    if ((await this.files.picturesAmong(workspaceId, input.fileIds)).size !== input.fileIds.length) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Not a picture of this workspace", [{ field: "fileIds", rule: "exists" }]);
    const now = this.clock.now();
    const task = await this.prisma.campaignTask.create({
      data: { workspaceId, role: "product", make: input.make, sourceFileIds: input.fileIds, askedById: userId, seed: input.make === "model3d" ? newSeed() : null, what: input.note, productIds: [], position: 0, status: "queued", createdAt: now, updatedAt: now },
      select: { id: true },
    });
    this.logger.info({ event: TaskEvent.asked, workspaceId, taskId: task.id, role: "product", make: input.make, photos: input.fileIds.length, userId }, "Work asked of the Product designer");
    await this.tasks.wake(workspaceId);
    return this.tasks.work(workspaceId, task.id);
  }
}
