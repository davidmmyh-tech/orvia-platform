import type { Env } from "@/config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { LocalDiskStorage } from "./adapters/local-disk.adapter";
import { SimulatedStorage } from "./adapters/simulated-storage.adapter";
import type { FileStorage } from "./file-storage.port";

export type FileStorageConfig = Pick<Env, "SIMULATIONS_ENABLED" | "STORAGE_PROVIDER_SIMULATION_ENABLED" | "STORAGE_PROVIDER" | "STORAGE_LOCAL_DIR"> & { SIMULATIONS_DELAY_MS?: number };

/** Builds the storage `STORAGE_PROVIDER` names. */
export function createFileStorage(config: FileStorageConfig, log: ProviderLog): FileStorage {
  switch (config.STORAGE_PROVIDER) {
    case "local":
      if (!config.STORAGE_LOCAL_DIR) throw new Error("STORAGE_PROVIDER=local needs STORAGE_LOCAL_DIR");
      return new LocalDiskStorage({ log, dir: config.STORAGE_LOCAL_DIR });
    case "simulated":
      assertSimulationsEnabled(config, "STORAGE_PROVIDER_SIMULATION_ENABLED", "storage");
      return new SimulatedStorage({ log, callDelayMs: config.SIMULATIONS_DELAY_MS });
  }
}
