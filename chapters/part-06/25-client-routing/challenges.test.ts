/**
 * Challenges for chapter 25.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — nested layouts/outlets", () => {
  it("matches nested layout + child outlet", async () => {
    // @ts-expect-error challenge export
    const { createNestedRouter } = await import("./client-routing.js");
    const r = createNestedRouter([
      { path: "/", layout: "root", children: [{ path: "users/:id", name: "user" }] },
    ]);
    const m = r.match("/users/3");
    expect(m.layouts).toEqual(["root"]);
    expect(m.name).toBe("user");
    expect(m.params.id).toBe("3");
  });
});

describe("Challenge 2 — parallel routes model", () => {
  it("keeps two slots in sync for parallel routes", async () => {
    // @ts-expect-error challenge export
    const { createParallelRouter } = await import("./client-routing.js");
    const r = createParallelRouter({
      primary: [{ path: "/mail/:id", name: "mail" }],
      aside: [{ path: "/mail/:id/meta", name: "meta" }],
    });
    r.navigate("/mail/1", { slots: ["primary", "aside"] });
    expect(r.slot("primary")?.name).toBe("mail");
    expect(r.slot("aside")?.name).toBe("meta");
  });
});
