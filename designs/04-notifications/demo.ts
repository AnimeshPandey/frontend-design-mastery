import { advanceAsync, fakeClock } from "../../lib/clock.js";
import { createNotificationsApp } from "./notifications-app.js";

async function main() {
  console.log("SIMULATION: Design 04 notifications (01+08+10+21)");
  const clock = fakeClock(0);
  const app = createNotificationsApp({ coalesceMs: 100, clock });

  for (let i = 0; i < 50; i++) {
    app.push({ id: `n${i % 5}`, text: `event ${i}` });
    await advanceAsync(clock, 20); // 50/s
  }
  await advanceAsync(clock, 150);
  console.log(
    `[A] burst coalesced visible=${app.visible.length} uiUpdates=${app.uiUpdates}`,
  );

  const id = app.visible[0]!.id;
  app.markRead(id);
  const optimisticRead = app.visible.find((n) => n.id === id)!.read;
  app.failRead(id);
  const afterFail = app.visible.find((n) => n.id === id)!.read;
  console.log(`[B] mark-read optimistic=${optimisticRead} after fail=${afterFail}`);

  const toggled = app.toggleReadRapid(id, 8);
  await advanceAsync(clock, 100);
  await toggled;
  console.log(`[C] rapid toggles aborted=${app.abortedToggles}`);

  console.log(`[D] live region announcements=${app.announcements}`);

  console.log(
    `\nRESULT: coalesced visible=${app.visible.length} uiUpdates=${app.uiUpdates}; rollback read=${afterFail}; aborted=${app.abortedToggles}; announcements=${app.announcements}.`,
  );
}

void main();
