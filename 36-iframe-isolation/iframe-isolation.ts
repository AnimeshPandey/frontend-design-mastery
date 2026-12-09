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
