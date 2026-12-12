import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DAYS, EMBED, FIXES, RELEASES, SIGNIN, VERSIONS, embed, hosts, integrators, release, signIn, visitors, type Host } from "./embeddable-widgets.js";

const host = (over: Partial<Host>): Host => ({ globalCss: false, inherits: false, leaks: false, globals: false, tall: false, ...over });

describe("embeddable widgets", () => {
  it("isolates styles and scripts only inside an iframe", () => {
    const hs = [host({ globalCss: true }), host({ inherits: true, globals: true }), host({ leaks: true, tall: true })];
    expect(EMBED.map((p) => embed(hs, p))).toEqual([
      { wrong: 2, breaksHost: 1, collide: 1, readable: 3 },
      { wrong: 1, breaksHost: 0, collide: 1, readable: 3 },
      { wrong: 1, breaksHost: 0, collide: 0, readable: 0 },
      { wrong: 0, breaksHost: 0, collide: 0, readable: 0 },
    ]);
  });

  it("counts visits stuck signed out and prompts for each sign-in approach", () => {
    const vs = [{ blocks: true, signedIn: true, sites: 3 }, { blocks: false, signedIn: false, sites: 1 }];
    expect(SIGNIN.map((p) => signIn(vs, p))).toEqual([
      { stuck: 75, prompts: 0.5, hostWork: false },
      { stuck: 0, prompts: 2, hostWork: false },
      { stuck: 0, prompts: 2, hostWork: false },
      { stuck: 0, prompts: 0, hostWork: true },
    ]);
  });

  it("breaks hosts on the latest version and leaves pinned or abandoned hosts without fixes", () => {
    const quick = { delay: 10, never: false };
    const never = { delay: 10, never: true };
    expect(release([quick], VERSIONS[0])).toMatchObject({ broken: 40, exposed: 0, kept: 1 });
    expect(release([quick], VERSIONS[1])).toMatchObject({ broken: 0, exposed: 40, kept: RELEASES });
    expect(release([quick], VERSIONS[2])).toMatchObject({ broken: 0, exposed: 0 });
    expect(release([never], VERSIONS[2]).exposed).toBe(DAYS - FIXES[3]!);
    expect(release([never], VERSIONS[3])).toMatchObject({ broken: 0, exposed: 0, kept: 5 });
  });

  it("property: isolation never makes things worse, and a host-named version never breaks or misses a fix", () => {
    for (let seed = 0; seed < 5; seed++) {
      const em = EMBED.map((p) => embed(hosts(mulberry32(seed), 300), p));
      expect(em[1]!.wrong).toBeLessThanOrEqual(em[0]!.wrong);
      expect(em[3]!.wrong).toBeLessThanOrEqual(em[2]!.wrong);
      expect(em[2]!.collide + em[3]!.collide + em[2]!.readable + em[3]!.readable).toBe(0);
      const si = SIGNIN.map((p) => signIn(visitors(mulberry32(seed + 1), 500), p));
      expect(si.slice(1).every((r) => r.stuck === 0)).toBe(true);
      expect(si[2]!.prompts).toBeLessThanOrEqual(si[1]!.prompts);
      const is = integrators(mulberry32(seed + 2), 300);
      const re = VERSIONS.map((p) => release(is, p));
      expect(re[3]).toMatchObject({ broken: 0, exposed: 0 });
      expect(re[2]!.exposed).toBeLessThanOrEqual(re[1]!.exposed);
    }
  });
});
