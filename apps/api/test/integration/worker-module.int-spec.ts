import { Test } from "@nestjs/testing";
import { RunTasksProcessor } from "@/modules/core/team/jobs/run-tasks.processor";
import { WorkerModule } from "@/worker.module";

/**
 * The worker is a second program with its own module list, and the other suites start only the
 * API: a provider missing from the worker would show first in production. Compiling resolves
 * every provider without starting a queue worker or a schedule.
 */
describe("The worker's module (integration)", () => {
  it("resolves every job processor and what it needs", async () => {
    const worker = await Test.createTestingModule({ imports: [WorkerModule] }).compile();
    expect(worker.get(RunTasksProcessor, { strict: false })).toBeInstanceOf(RunTasksProcessor);
    await worker.close();
  });
});
