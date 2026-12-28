/** Send a large file in parts, and after a failure send only what the server does not have. */

export type Part = { index: number; start: number; end: number };

export function planParts(size: number, partSize: number): Part[] {
  if (!Number.isInteger(partSize) || partSize < 1) throw new RangeError("part size must be a whole number of at least 1");
  const parts: Part[] = [];
  for (let start = 0; start < size; start += partSize) {
    parts.push({ index: parts.length, start, end: Math.min(size, start + partSize) });
  }
  return parts;
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** A connection that drops once each time the total bytes sent passes one of the given marks. */
export function createLink(drops: number[]) {
  const marks = [...drops].sort((a, b) => a - b);
  return {
    sent: 0,
    send(bytes: number): void {
      const mark = marks[0];
      if (mark !== undefined && this.sent + bytes > mark) {
        marks.shift();
        this.sent = mark; // the bytes before the drop left the device and bought nothing
        throw new Error("connection dropped");
      }
      this.sent += bytes;
    },
  };
}

export type Link = ReturnType<typeof createLink>;

/** The server side: it keeps each part it received whole, with a hash of it. */
export function createServer() {
  const uploads = new Map<string, Map<number, { hash: string; bytes: Uint8Array }>>();
  const find = (id: string) => {
    const parts = uploads.get(id);
    if (!parts) throw new Error(`no upload ${id}`);
    return parts;
  };
  return {
    create(): string {
      const id = `u${uploads.size + 1}`;
      uploads.set(id, new Map());
      return id;
    },
    /** What a client asks before it resumes. */
    have: (id: string) => new Map([...find(id)].map(([index, part]) => [index, part.hash])),
    async put(id: string, index: number, bytes: Uint8Array): Promise<void> {
      find(id).set(index, { hash: await sha256(bytes), bytes: bytes.slice() });
    },
    complete(id: string, count: number): Uint8Array {
      const parts = find(id);
      const ordered = Array.from({ length: count }, (_, i) => {
        const part = parts.get(i);
        if (!part) throw new Error(`part ${i} is missing`);
        return part.bytes;
      });
      const out = new Uint8Array(ordered.reduce((sum, b) => sum + b.length, 0));
      let at = 0;
      for (const bytes of ordered) {
        out.set(bytes, at);
        at += bytes.length;
      }
      return out;
    },
  };
}

export type Server = ReturnType<typeof createServer>;

const read = async (file: Blob, part: Part) => new Uint8Array(await file.slice(part.start, part.end).arrayBuffer());

/** The short answer: one request. A drop at any point throws away everything sent. */
export async function uploadWhole(file: Blob, link: Link, server: Server, attempts = 5): Promise<Uint8Array> {
  const id = server.create();
  for (let attempt = 1; ; attempt++) {
    try {
      link.send(file.size);
      await server.put(id, 0, await read(file, { index: 0, start: 0, end: file.size }));
      return server.complete(id, 1);
    } catch (error) {
      if (attempt >= attempts) throw error;
    }
  }
}

export type Options = {
  partSize: number;
  /** An upload id saved by an earlier run. */
  id?: string;
  /** Compare hashes, so a part is skipped only when the server's copy matches this file. */
  verify?: boolean;
  attempts?: number;
  /** Bytes the server has confirmed. It never goes down within one run. */
  onProgress?: (confirmed: number) => void;
};

export async function uploadInParts(file: Blob, link: Link, server: Server, options: Options) {
  const { partSize, verify = true, attempts = 5, onProgress } = options;
  const id = options.id ?? server.create();
  const parts = planParts(file.size, partSize);
  const have = server.have(id);
  let confirmed = 0;
  let skipped = 0;
  for (const part of parts) {
    const stored = have.get(part.index);
    const same = stored !== undefined && (!verify || stored === (await sha256(await read(file, part))));
    if (same) skipped += 1;
    else {
      const bytes = await read(file, part);
      for (let attempt = 1; ; attempt++) {
        try {
          link.send(bytes.length);
          await server.put(id, part.index, bytes);
          break;
        } catch (error) {
          if (attempt >= attempts) throw error;
        }
      }
    }
    confirmed += part.end - part.start;
    onProgress?.(confirmed);
  }
  return { id, file: server.complete(id, parts.length), skipped };
}

/** Challenge 1: the smallest part size that keeps the file within the part count. */
export function choosePartSize(fileSize: number, limits: { min: number; max: number; maxParts: number }): number {
  const size = Math.max(limits.min, Math.ceil(fileSize / limits.maxParts));
  if (size > limits.max) throw new RangeError("the file is too large for these limits");
  return size;
}

/** Challenge 2: the gaps left by the ranges received, each `[start, end)`. */
export function missingRanges(size: number, received: [number, number][]): [number, number][] {
  const gaps: [number, number][] = [];
  let covered = 0;
  for (const [start, end] of [...received].sort((a, b) => a[0] - b[0])) {
    if (start > covered) gaps.push([covered, start]);
    covered = Math.max(covered, end);
  }
  if (covered < size) gaps.push([covered, size]);
  return gaps;
}
