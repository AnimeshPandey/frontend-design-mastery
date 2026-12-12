import { describe, expect, it } from "vitest";

const secure = {
  webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  exposed: [{ name: "openLink", channel: "open-external" }, { name: "saveFile", channel: "save-download" }, { name: "setBadge", channel: "set-badge" }],
  handlers: [
    { channel: "open-external", capability: "shell", validatesArgs: true, checksSender: true },
    { channel: "save-download", capability: "files", validatesArgs: true, checksSender: true },
    { channel: "spawn-helper", capability: "shell", validatesArgs: false, checksSender: false },
    { channel: "set-badge", capability: "ui", validatesArgs: false, checksSender: false },
  ],
};

describe("Challenge 1 — audit a desktop app's IPC surface", () => {
  it("passes an app that exposes narrow functions to validated handlers", async () => {
    // @ts-expect-error challenge
    const { ipcAudit } = await import("./desktop-shells-and-long-lived-clients.js");
    expect(ipcAudit(secure)).toEqual({ risk: "none", reachable: ["open-external", "save-download", "set-badge"], findings: [] });
  });

  it("reports settings, raw IPC, unknown channels and unsafe handlers in order, with the worst severity as the risk", async () => {
    // @ts-expect-error challenge
    const { ipcAudit } = await import("./desktop-shells-and-long-lived-clients.js");
    const narrow = { ...secure, webPreferences: { ...secure.webPreferences, sandbox: false }, exposed: [...secure.exposed, { name: "track", channel: "analytics" }], handlers: secure.handlers.map((h) => (h.channel === "save-download" ? { ...h, validatesArgs: false, checksSender: false } : h)) };
    expect(ipcAudit(narrow)).toEqual({
      risk: "high",
      reachable: ["open-external", "save-download", "set-badge"],
      findings: [
        { rule: "no-sandbox", severity: "high" },
        { rule: "unknown-channel", severity: "low", detail: "track" },
        { rule: "unvalidated-args", severity: "high", detail: "save-download" },
        { rule: "unchecked-sender", severity: "medium", detail: "save-download" },
      ],
    });
    const raw = { ...secure, exposed: [{ name: "ipc", passthrough: true }] };
    expect(ipcAudit(raw)).toEqual({
      risk: "critical",
      reachable: ["open-external", "save-download", "spawn-helper", "set-badge"],
      findings: [
        { rule: "raw-ipc", severity: "critical", detail: "ipc" },
        { rule: "unvalidated-args", severity: "high", detail: "spawn-helper" },
        { rule: "unchecked-sender", severity: "medium", detail: "spawn-helper" },
      ],
    });
    const old = { ...secure, webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false } };
    expect(ipcAudit(old).findings.slice(0, 3).map((f: { rule: string }) => f.rule)).toEqual(["node-integration", "no-context-isolation", "no-sandbox"]);
    expect(ipcAudit(old).reachable).toHaveLength(4);
  });
});

describe("Challenge 2 — the versions an API must keep supporting", () => {
  it("covers the share of installs the target asks for, newest first", async () => {
    // @ts-expect-error challenge
    const { supportWindow } = await import("./desktop-shells-and-long-lived-clients.js");
    const clients = { "4.9.3": 5, "4.12.0": 900, "4.10.1": 60, "4.11.0": 30, "4.8.0": 4, "5.0.0-beta.2": 1 };
    expect(supportWindow(clients, 0.99)).toEqual({ oldest: "4.10.1", versions: ["5.0.0-beta.2", "4.12.0", "4.11.0", "4.10.1"], covered: 0.991 });
    expect(supportWindow(clients, 0.995)).toMatchObject({ oldest: "4.9.3", covered: 0.996 });
    expect(supportWindow(clients, 1)).toMatchObject({ oldest: "4.8.0", covered: 1 });
  });

  it("orders pre-releases below their release and ignores versions nobody runs", async () => {
    // @ts-expect-error challenge
    const { supportWindow } = await import("./desktop-shells-and-long-lived-clients.js");
    expect(supportWindow({ "2.0.0-beta.9": 2, "2.0.0": 10, "1.9.0": 0, "2.0.0-rc.1": 5, "2.0.0-beta.10": 3 }, 1)).toEqual({
      oldest: "2.0.0-beta.9",
      versions: ["2.0.0", "2.0.0-rc.1", "2.0.0-beta.10", "2.0.0-beta.9"],
      covered: 1,
    });
  });
});
