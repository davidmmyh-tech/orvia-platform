/** Reads the machine the API runs on: memory, load and disk (server-monitoring.md). */
import { statfs } from "node:fs/promises";
import os from "node:os";

export type HostStats = {
  platform: string;
  cpuCount: number;
  /** 1, 5 and 15 minutes. All zeros on Windows, which has no load average. */
  loadAverage: number[];
  memoryTotalMb: number;
  memoryUsedPercent: number;
  /** null when the disk could not be read. */
  diskTotalGb: number | null;
  diskUsedPercent: number | null;
};

const MB = 1024 * 1024;
const GB = 1024 * 1024 * 1024;
const round1 = (value: number) => Math.round(value * 10) / 10;

/** Memory counts what the OS can give back to programs (cache included), as os.availableMemory() does. */
function availableMemory(): number {
  const reader = (os as { availableMemory?: () => number }).availableMemory;
  return reader ? reader() : os.freemem();
}

/** The host now. Reads the disk that holds `diskPath`; a failed read leaves the disk fields null. */
export async function sampleHost(diskPath: string): Promise<HostStats> {
  const total = os.totalmem();
  const used = total - availableMemory();
  let diskTotalGb: number | null = null;
  let diskUsedPercent: number | null = null;
  try {
    const disk = await statfs(diskPath);
    const size = disk.blocks * disk.bsize;
    const free = disk.bavail * disk.bsize;
    diskTotalGb = round1(size / GB);
    diskUsedPercent = size === 0 ? 0 : round1(((size - free) / size) * 100);
  } catch {
    // Not readable here (for example, a missing mount): the rule for disk is not counted.
  }
  return {
    platform: os.platform(),
    cpuCount: os.cpus().length,
    loadAverage: os.loadavg().map(round1),
    memoryTotalMb: round1(total / MB),
    memoryUsedPercent: round1((used / total) * 100),
    diskTotalGb,
    diskUsedPercent,
  };
}
