import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { addAnimal, names, rex, tom, withOptions, type Animal, type Dog } from "./variance-and-assignability.js";

describe("arrays", () => {
  it("lets a cat into a list of dogs through a wider parameter type", () => {
    const dogs: Dog[] = [rex];
    addAnimal(dogs, tom as Animal);
    expect(dogs).toHaveLength(2);
    expect(() => dogs.map((d) => d.bark())).toThrow(TypeError);
  });

  it("reads names without writing", () => {
    expect(names([rex, tom])).toEqual(["Rex", "Tom"]);
  });
});

describe("options", () => {
  it("silently takes the default when the key is misspelt", () => {
    const o = { retrys: 0, timeoutMs: 1 };
    expect(withOptions(o)).toBe(3);
  });
});

it("property: names keeps the order and length of its input and leaves it alone", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const rng = mulberry32(seed);
    const animals: Animal[] = Array.from({ length: rng.int(0, 8) }, () => ({ name: `a${rng.int(0, 99)}` }));
    const before = JSON.stringify(animals);
    expect(names(animals)).toEqual(animals.map((a) => a.name));
    expect(JSON.stringify(animals)).toBe(before);
  }
});
