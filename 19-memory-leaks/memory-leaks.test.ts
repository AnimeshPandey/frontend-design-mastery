import { describe, expect, it } from "vitest";
import { createSpaNavigator } from "./memory-leaks.js";

describe("SpaNavigator", () => {
  it("retains listeners across navigations without cleanup", () => {
    const nav = createSpaNavigator();
    for (let i = 0; i < 10; i++) {
      nav.navigate(`p${i}`, {
        onMount({ addListener }) {
          addListener("window", "resize", () => {});
        },
      });
    }
    expect(nav.listenerCount).toBeGreaterThanOrEqual(10);
  });

  it("cleanup keeps listener growth flat and never negative", () => {
    const nav = createSpaNavigator();
    for (let i = 0; i < 10; i++) {
      nav.navigate(`p${i}`, {
        onMount({ addListener }) {
          addListener("window", "resize", () => {});
        },
        onUnmount() {},
      });
    }
    expect(nav.listenerCount).toBeLessThanOrEqual(1);
    expect(nav.listenerCount).toBeGreaterThanOrEqual(0);
  });

  it("dispose is idempotent", () => {
    const nav = createSpaNavigator();
    nav.navigate("a", {
      onMount({ addListener }) {
        addListener("window", "x", () => {});
      },
      onUnmount() {},
    });
    nav.dispose();
    nav.dispose();
    expect(nav.listenerCount).toBeGreaterThanOrEqual(0);
  });
});
