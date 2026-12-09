import { describe, expect, it } from "vitest";
import { advanceAsync, fakeClock } from "../../lib/clock.js";
import { createNotificationsApp } from "./notifications-app.js";

describe("design 04 notifications-app", () => {
  it("coalesces a burst into few UI updates", async () => {
    const clock = fakeClock(0);
    const app = createNotificationsApp({ coalesceMs: 100, clock });
    for (let i = 0; i < 20; i++) {
      app.push({ id: `n${i % 3}`, text: `e${i}` });
      await advanceAsync(clock, 10);
    }
    await advanceAsync(clock, 120);
    expect(app.visible.length).toBeLessThanOrEqual(3);
    expect(app.uiUpdates).toBeLessThan(10);
    expect(app.announcements).toBeGreaterThan(0);
  });

  it("rolls back optimistic mark-read", async () => {
    const clock = fakeClock(0);
    const app = createNotificationsApp({ coalesceMs: 0, clock });
    app.push({ id: "a", text: "hi" });
    app.flush();
    await advanceAsync(clock, 1);
    app.markRead("a");
    expect(app.visible[0]!.read).toBe(true);
    app.failRead("a");
    expect(app.visible[0]!.read).toBe(false);
  });

  it("supersedes rapid toggles with real aborted requests and one final flip", async () => {
    const clock = fakeClock(0);
    const app = createNotificationsApp({ coalesceMs: 0, clock });
    app.push({ id: "a", text: "hi" });
    app.flush();
    await advanceAsync(clock, 1);
    const done = app.toggleReadRapid("a", 5);
    await advanceAsync(clock, 100);
    await done;
    expect(app.abortedToggles).toBe(4);
    expect(app.visible[0]!.read).toBe(true);
  });
});
