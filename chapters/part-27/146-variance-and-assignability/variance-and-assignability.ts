/**
 * When may a value of one type be used where another is expected? Each pair of
 * declarations below differs by one detail that changes what is safe or what is accepted.
 *
 * No imports: the demo hands this file to the compiler on its own.
 */

export type Animal = { name: string };
export type Dog = Animal & { bark(): string };

export const rex: Dog = { name: "Rex", bark: () => "woof" };
export const tom: Animal = { name: "Tom" };

/* Arrays: a mutable Dog[] is accepted as Animal[], and can then be given a cat. */
export function addAnimal(into: Animal[], animal: Animal): void {
  into.push(animal);
}

/* A readonly parameter accepts the same arrays and cannot write into them. */
export function names(from: readonly Animal[]): string[] {
  return from.map((a) => a.name);
}

/* Callbacks: the same handler slot written two ways. */
export type MethodSink = { handle(dog: Dog): void };
export type PropertySink = { handle: (dog: Dog) => void };
export type MethodOfAnimals = { handle(animal: Animal): void };
export type PropertyOfAnimals = { handle: (animal: Animal) => void };

/** `in` and `out` (TypeScript 4.7) state the direction, and the compiler checks the claim. */
export interface Producer<out T> {
  make(): T;
}
export interface Consumer<in T> {
  take: (value: T) => void;
}

/** Excess property checks apply to a fresh object literal, not to a variable that holds the same object. */
export type Options = { retries?: number; timeoutMs?: number };
export function withOptions(options: Options): number {
  return options.retries ?? 3;
}

/* Challenge 1: a function property member is checked contravariantly. */
export function createChannel<E>(): {
  subscribe: (listener: (event: E) => void) => () => void;
  publish: (event: E) => void;
} {
  const listeners = new Set<(event: E) => void>();
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    publish: (event) => listeners.forEach((listener) => listener(event)),
  };
}

/* Challenge 2: readonly in, a fresh array of the same element type out. */
export function sortedByName<T extends Animal>(animals: readonly T[]): T[] {
  return [...animals].sort((a, b) => a.name.localeCompare(b.name));
}
