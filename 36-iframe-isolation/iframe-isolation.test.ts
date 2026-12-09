import { describe, expect, it } from "vitest";
import { createIframeModel } from "./iframe-isolation.js";

describe("iframe isolation", () => {
  it("blocks scripts without allow-scripts", () => {
    const f = createIframeModel();
    f.setSandbox([]);
    expect(f.runScript().ran).toBe(false);
  });

  it("origin check rejects spoofs", () => {
    const f = createIframeModel();
    f.postMessage(
      { data: 1, origin: "https://evil" },
      { checkOrigin: true, allowedOrigin: "https://app.example" },
    );
    expect(f.rejected()).toBe(1);
    expect(f.spoofAccepted()).toBe(0);
  });
});
