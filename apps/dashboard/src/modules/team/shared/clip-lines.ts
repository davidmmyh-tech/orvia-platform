/**
 * A video draft's text read into its lines (videos.md, Making it): the Videographer's draft is one
 * line of movement per picture, each under a `### Clip n` heading, as the API writes it
 * (`joinClips` in video-rules.ts); or, for a product scene, each scene under a `### Scene n`
 * heading with its `Still:` (what the opening picture was drawn from) and its `Movement:`
 * (`joinScenes`). Pure; a text with no such heading gives no line, and is shown as written.
 */
export interface ClipLine {
  /** The clip's place in the video, from 1. */
  n: number;
  line: string;
}

const HEADING = /^#{1,6}\s*clip\s*(\d+)?\s*:?\s*$/i;

export function clipLines(text: string): ClipLine[] {
  const blocks: Array<{ n: number; lines: string[] }> = [];
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const heading = HEADING.exec(raw.trim());
    if (heading) blocks.push({ n: heading[1] ? Number(heading[1]) : blocks.length + 1, lines: [] });
    else blocks.at(-1)?.lines.push(raw.trim());
  }
  return blocks.map(({ n, lines }) => ({ n, line: lines.filter(Boolean).join(" ") })).filter((clip) => clip.line !== "");
}

export interface SceneLine {
  /** The scene's place in the video, from 1. */
  n: number;
  /** What the scene's opening picture was drawn from: the setting around the product. */
  still: string;
  /** What moves in the scene's clip. */
  movement: string;
}

const SCENE = /^#{1,6}\s*scene\s*(\d+)?\s*:?\s*$/i;
const PART = /^(still|movement)\s*:\s*(.*)$/i;

export function sceneLines(text: string): SceneLine[] {
  const blocks: Array<{ n: number; still: string[]; movement: string[]; part: "still" | "movement" }> = [];
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    const heading = SCENE.exec(line);
    if (heading) {
      blocks.push({ n: heading[1] ? Number(heading[1]) : blocks.length + 1, still: [], movement: [], part: "still" });
      continue;
    }
    const block = blocks.at(-1);
    if (!block) continue;
    const part = PART.exec(line);
    if (part) block.part = part[1]!.toLowerCase() as "still" | "movement";
    block[block.part].push(part ? (part[2] ?? "") : line);
  }
  const said = (lines: string[]) => lines.filter(Boolean).join(" ");
  return blocks.map(({ n, still, movement }) => ({ n, still: said(still), movement: said(movement) })).filter((scene) => scene.still !== "" || scene.movement !== "");
}
