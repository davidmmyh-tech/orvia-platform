import { PassThrough, type Readable } from "node:stream";
import { Zip, ZipPassThrough } from "fflate";

/** One file of the archive. A stream is read to its end, or destroyed if the archive stops first. */
export interface ArchiveEntry {
  path: string;
  body: Readable | Uint8Array;
}

/**
 * A ZIP written as a stream, one entry at a time, so an export never holds more than a chunk of a
 * file in memory. Entries are stored, not compressed: what an account keeps is images, which do
 * not compress. The source is asked for the next entry only when the reader has taken the last
 * one (back-pressure). A source or entry that fails destroys the stream with its error.
 */
export function zipStream(entries: AsyncIterable<ArchiveEntry>, mtime: Date): Readable {
  const out = new PassThrough();
  let full = false;
  const zip = new Zip((error, chunk, final) => {
    if (error) {
      out.destroy(error);
      return;
    }
    if (!out.write(chunk)) full = true;
    if (final) out.end();
  });
  /** Waits until the reader took what is buffered; fails if it went away instead. */
  const room = (): Promise<void> => {
    if (!full) return out.destroyed ? Promise.reject(new Error("The archive's reader went away")) : Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const drained = () => {
        out.off("close", closed);
        full = false;
        resolve();
      };
      const closed = () => {
        out.off("drain", drained);
        reject(new Error("The archive's reader went away"));
      };
      out.once("drain", drained);
      out.once("close", closed);
    });
  };

  void (async () => {
    let open: Readable | null = null;
    try {
      for await (const entry of entries) {
        const file = new ZipPassThrough(entry.path);
        file.mtime = mtime;
        zip.add(file);
        if (entry.body instanceof Uint8Array) {
          file.push(entry.body, true);
        } else {
          open = entry.body;
          for await (const chunk of entry.body) {
            file.push(chunk as Uint8Array, false);
            await room();
          }
          file.push(new Uint8Array(0), true);
          open = null;
        }
        await room();
      }
      zip.end();
    } catch (error) {
      open?.destroy();
      zip.terminate();
      out.destroy(error instanceof Error ? error : new Error("The archive could not be written"));
    }
  })();
  return out;
}
