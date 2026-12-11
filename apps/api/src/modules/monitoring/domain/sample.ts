/** One point of the live history. Every value is measured at the same tick. */
export type MonitoringSample = {
  at: string;
  cpuPercent: number;
  heapPercent: number;
  rssMb: number;
  hostMemoryPercent: number;
  /** null when the disk could not be read. */
  diskPercent: number | null;
  eventLoopLagP99Ms: number;
  /** null when the database did not answer in time. */
  dbPingMs: number | null;
  requestsPerMinute: number;
  serverErrorRatePercent: number;
};
