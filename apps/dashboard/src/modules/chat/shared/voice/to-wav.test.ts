import { afterEach, describe, expect, it, vi } from "vitest";
import { toWav, wavOf } from "./to-wav";

afterEach(() => vi.unstubAllGlobals());

describe("toWav", () => {
  it("writes one channel of 16 bits, and never past what a sample can hold", () => {
    const file = wavOf(new Float32Array([0, 1, -1, 2]), 16_000);
    const view = new DataView(file);
    expect(new TextDecoder().decode(file.slice(0, 4)) + new TextDecoder().decode(file.slice(8, 16))).toBe("RIFFWAVEfmt ");
    expect([view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true), view.getUint32(40, true)]).toEqual([1, 16_000, 16, 8]);
    expect([0, 1, 2, 3].map((n) => view.getInt16(44 + n * 2, true))).toEqual([0, 32_767, -32_767, 32_767]);
  });

  it("mixes the channels into one, and sends what cannot be read as it is", async () => {
    vi.stubGlobal("OfflineAudioContext", class {
      decodeAudioData = () => Promise.resolve({ length: 2, numberOfChannels: 2, sampleRate: 16_000, getChannelData: (channel: number) => new Float32Array(channel === 0 ? [1, 0] : [0, 0]) });
    });
    const recording = { arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) } as Blob;
    expect(await toWav(recording)).toMatchObject({ type: "audio/wav", size: 48 });
    vi.unstubAllGlobals();
    expect(await toWav(recording)).toBe(recording);
  });
});
