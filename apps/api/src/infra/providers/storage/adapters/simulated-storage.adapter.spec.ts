import { recordingLog } from "../../contract/recording-log";
import { ProviderUnavailable } from "../../provider-error";
import { describeFileStorageContract } from "../contract/file-storage.contract";
import { createFileStorage } from "../file-storage.registry";
import { SimulatedStorage } from "./simulated-storage.adapter";

describeFileStorageContract("simulated", (log) => new SimulatedStorage({ log }));

describe("SimulatedStorage", () => {
  it("fails the next calls when a test says so", async () => {
    const storage = new SimulatedStorage({ log: recordingLog() });
    storage.failWith = new ProviderUnavailable("storage_enospc", { retryable: false });
    await expect(storage.put("workspaces/aa/one.png", Buffer.from("1"))).rejects.toBeInstanceOf(ProviderUnavailable);
    expect(storage.blobs.size).toBe(0);
  });

  it("keeps its own copy of what it was given", async () => {
    const storage = new SimulatedStorage({ log: recordingLog() });
    const body = Buffer.from("abc");
    await storage.put("workspaces/aa/one.png", body);
    body.fill(0);
    expect(storage.blobs.get("workspaces/aa/one.png")?.toString()).toBe("abc");
  });
});

describe("createFileStorage", () => {
  const base = { SIMULATIONS_ENABLED: true, STORAGE_PROVIDER_SIMULATION_ENABLED: true, STORAGE_LOCAL_DIR: "" };

  it("builds the storage the setting names", () => {
    expect(createFileStorage({ ...base, STORAGE_PROVIDER: "simulated" }, recordingLog()).name).toBe("simulated");
    expect(createFileStorage({ ...base, STORAGE_PROVIDER: "local", STORAGE_LOCAL_DIR: ".storage-test" }, recordingLog()).name).toBe("local");
  });

  it("refuses the simulator unless both switches are on, and local without its folder", () => {
    expect(() => createFileStorage({ ...base, SIMULATIONS_ENABLED: false, STORAGE_PROVIDER: "simulated" }, recordingLog())).toThrow(/SIMULATIONS_ENABLED/);
    expect(() => createFileStorage({ ...base, STORAGE_PROVIDER_SIMULATION_ENABLED: false, STORAGE_PROVIDER: "simulated" }, recordingLog())).toThrow(/STORAGE_PROVIDER_SIMULATION_ENABLED/);
    expect(() => createFileStorage({ ...base, STORAGE_PROVIDER: "local" }, recordingLog())).toThrow(/STORAGE_LOCAL_DIR/);
  });
});
