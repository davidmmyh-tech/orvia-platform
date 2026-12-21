import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import type { StoreDomainProvider } from "../store-domains.port";

/** What the contract needs besides the adapter: the outside world, moved by the test. */
export interface StoreDomainContractSetup {
  provider: StoreDomainProvider;
  /** The merchant adds (or takes away) the TXT record. */
  prove(name: string, value: string, there: boolean): void;
  /** The merchant points the hostname here, or elsewhere. */
  point(hostname: string, here: boolean): void;
  /** The service issues the certificate. */
  secure(hostname: string): void;
}

const HOST = "shop.example.com";
const PROOF = "_orvistra.example.com";

/** One suite every store domains adapter passes (docs/features/sites/own-domains.md). */
export function describeStoreDomainContract(name: string, setup: (log: ProviderLog) => StoreDomainContractSetup) {
  describe(`${name}: store domains contract`, () => {
    it("names what the merchant's record points to", () => {
      expect(setup(recordingLog()).provider.target).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
    });

    it("says whether the proof is in DNS", async () => {
      const { provider, prove } = setup(recordingLog());
      prove(PROOF, "test-proof-1", false);
      expect(await provider.hasProof(PROOF, "test-proof-1")).toBe(false);
      prove(PROOF, "test-proof-1", true);
      expect(await provider.hasProof(PROOF, "test-proof-1")).toBe(true);
    });

    it("goes from waiting to securing to live, and connecting twice changes nothing", async () => {
      const { provider, point, secure } = setup(recordingLog());
      point(HOST, false);
      expect(await provider.connect(HOST)).toBe("waiting");
      expect(await provider.pointsHere(HOST)).toBe(false);
      point(HOST, true);
      expect(await provider.connect(HOST)).toBe("securing");
      expect(await provider.pointsHere(HOST)).toBe(true);
      secure(HOST);
      expect(await provider.state(HOST)).toBe("live");
      expect(await provider.connect(HOST)).toBe("live");
      point(HOST, false);
      expect(await provider.state(HOST)).toBe("waiting");
    });

    it("removes a hostname, and one it does not have", async () => {
      const { provider } = setup(recordingLog());
      await provider.connect(HOST);
      await expect(provider.remove(HOST)).resolves.toBeUndefined();
      await expect(provider.remove(HOST)).resolves.toBeUndefined();
    });
  });
}
