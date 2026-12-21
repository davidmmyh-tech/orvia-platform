import { Resolver } from "node:dns/promises";

/** The two questions own domains ask DNS. Answers are lowercase, without the final dot. */
export interface DnsRecords {
  txt(name: string): Promise<string[]>;
  cname(name: string): Promise<string[]>;
}

/** Answers that mean "no such record", not that DNS failed. */
const NONE = new Set(["ENOTFOUND", "ENODATA"]);
const TIMEOUT_MS = 3000;

const orNone = async <T>(ask: Promise<T[]>): Promise<T[]> => {
  try {
    return await ask;
  } catch (error) {
    if (NONE.has((error as NodeJS.ErrnoException).code ?? "")) return [];
    // What is left (a timeout, a server that refuses) is DNS being away: the same words as a failed connection.
    throw new TypeError("fetch failed", { cause: error });
  }
};

/** DNS as this server's own resolver answers it. */
export function systemDns(): DnsRecords {
  const resolver = new Resolver({ timeout: TIMEOUT_MS, tries: 2 });
  return {
    // A long record comes in parts that belong together.
    txt: async (name) => (await orNone(resolver.resolveTxt(name))).map((parts) => parts.join("")),
    cname: async (name) => (await orNone(resolver.resolveCname(name))).map((value) => value.toLowerCase().replace(/\.$/, "")),
  };
}
