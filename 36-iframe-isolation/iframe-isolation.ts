/**
 * iframe sandbox + postMessage origin check model.
 */

export type SandboxToken =
  | "allow-scripts"
  | "allow-same-origin"
  | "allow-forms"
  | "allow-popups";

export type Message = {
  data: unknown;
  origin: string;
};

export type IframeModel = {
  setSandbox(tokens: SandboxToken[]): void;
  sandbox(): ReadonlyArray<SandboxToken>;
  /** Attempt to run a script sink inside the frame. */
  runScript(): { ran: boolean; reason: string };
  postMessage(msg: Message, opts?: { checkOrigin?: boolean; allowedOrigin?: string }): void;
  accepted(): number;
  rejected(): number;
  spoofAccepted(): number;
};

export function createIframeModel(): IframeModel {
  let tokens: SandboxToken[] = [];
  let accepted = 0;
  let rejected = 0;
  let spoofAccepted = 0;

  return {
    setSandbox(t) {
      tokens = [...t];
    },
    sandbox: () => tokens,
    runScript() {
      if (!tokens.includes("allow-scripts")) {
        return { ran: false, reason: "sandbox-blocks-scripts" };
      }
      return { ran: true, reason: "allow-scripts" };
    },
    postMessage(msg, opts = {}) {
      const check = opts.checkOrigin === true;
      const allowed = opts.allowedOrigin ?? "https://app.example";
      if (!check) {
        accepted++;
        if (msg.origin !== allowed) spoofAccepted++;
        return;
      }
      if (msg.origin === allowed) {
        accepted++;
      } else {
        rejected++;
      }
    },
    accepted: () => accepted,
    rejected: () => rejected,
    spoofAccepted: () => spoofAccepted,
  };
}

export type FrameSetup = { how: string; sameOriginAsApp: boolean; sandbox: string[] | null };

export const FRAME_SETUPS: FrameSetup[] = [
  { how: "app's own origin, no sandbox", sameOriginAsApp: true, sandbox: null },
  { how: "app's own origin, allow-scripts allow-same-origin", sameOriginAsApp: true, sandbox: ["allow-scripts", "allow-same-origin"] },
  { how: "separate origin, no sandbox", sameOriginAsApp: false, sandbox: null },
  { how: "separate origin, allow-scripts allow-same-origin allow-popups", sameOriginAsApp: false, sandbox: ["allow-scripts", "allow-same-origin", "allow-popups"] },
  { how: "allow-scripts only", sameOriginAsApp: false, sandbox: ["allow-scripts"] },
  { how: "sandbox with no tokens", sameOriginAsApp: false, sandbox: [] },
];

export const FRAME_ATTACKS = ["run script", "navigate the top page", "open popups", "submit forms", "show dialogs", "read or change the app's page and storage"];

export function frameAudit(f: FrameSetup) {
  const has = (t: string) => f.sandbox === null || f.sandbox.includes(t);
  const scripts = has("allow-scripts");
  const ownOrigin = has("allow-same-origin");
  // Script that shares the app's origin can reach the parent and delete its own sandbox attribute.
  const escapes = f.sandbox !== null && scripts && ownOrigin && f.sameOriginAsApp;
  const free = f.sandbox === null || escapes;
  const can = [
    scripts,
    free || has("allow-top-navigation"),
    free || has("allow-popups"),
    free || has("allow-forms"),
    free || has("allow-modals"),
    scripts && ownOrigin && f.sameOriginAsApp,
  ];
  return {
    attacks: FRAME_ATTACKS.filter((_, i) => can[i]),
    escapes,
    widgetWorks: scripts && ownOrigin && (free || has("allow-popups")),
  };
}

export function createResizeBridge(opts: { allowedOrigin: string; maxHeight?: number }) {
  let height = 0;
  let rejected = 0;
  return {
    onMessage(ev: { origin: string; data: unknown }) {
      const h = (ev.data as { h?: unknown } | null)?.h;
      if (ev.origin !== opts.allowedOrigin || typeof h !== "number" || !Number.isFinite(h) || h < 0) {
        rejected++;
        return;
      }
      height = Math.min(h, opts.maxHeight ?? 10_000);
    },
    height: () => height,
    rejected: () => rejected,
  };
}

/** Illustrative per-frame costs: a fresh document, JS realm and layout tree each. */
const FRAME_MB = 12;
const FRAME_BOOT_MS = 30;

export function iframeCost(count: number) {
  return { memoryMb: count * FRAME_MB, bootMs: count * FRAME_BOOT_MS, realms: count };
}
