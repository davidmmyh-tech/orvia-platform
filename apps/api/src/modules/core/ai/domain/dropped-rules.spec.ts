import { droppedNote } from "./dropped-rules";

/** docs/features/ai-and-chat.md, Proposals */
describe("what the Team chat is told was left out of its card", () => {
  it("names each part and that confirming does not bring it back; nothing lost says nothing", () => {
    expect(droppedNote([])).toBe("");
    expect(droppedNote(["scene", "put_on"])).toContain("a scene of the video, something to be written on a piece");
    expect(droppedNote(["apart"])).toContain("never part of a campaign: a 3D model");
    expect(droppedNote(["apart"])).not.toContain("could not be read");
    expect(droppedNote(["scene"])).toContain("neither waiting nor confirming brings it back");
  });
});
