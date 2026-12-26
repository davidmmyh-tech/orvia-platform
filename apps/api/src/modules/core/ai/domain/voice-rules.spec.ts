import { voiceTypeOf } from "./voice-rules";

describe("voiceTypeOf", () => {
  it.each([
    [Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0]), "audio/webm"],
    [Buffer.from("\0\0\0\x20ftypM4A ", "latin1"), "audio/mp4"],
    [Buffer.from("OggS....", "latin1"), "audio/ogg"],
    [Buffer.from("RIFF....WAVEfmt ", "latin1"), "audio/wav"],
    [Buffer.from("ID3....", "latin1"), "audio/mpeg"],
    [Buffer.from([0xff, 0xfb, 0x90]), "audio/mpeg"],
    [Buffer.from("RIFF....AVI ", "latin1"), null],
    [Buffer.from("<html>"), null],
    [Buffer.alloc(0), null],
  ])("tells a recording by its bytes (%#)", (bytes, type) => expect(voiceTypeOf(bytes)).toBe(type));
});
