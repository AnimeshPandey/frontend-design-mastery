/** `Promise.all`, `race`, and the two short answers to `all` that interviews catch. */

type Settled<T> = T | PromiseLike<T>;

/** The short answer: collect with `push`, so results come back in the order they finish. */
export function allByPush<T>(inputs: readonly Settled<T>[]): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const results: T[] = [];
    for (const input of inputs) {
      Promise.resolve(input).then((value) => {
        results.push(value);
        if (results.length === inputs.length) resolve(results);
      }, reject);
    }
  });
}

/** The second short answer: keep the order, but count with `results.length`. */
export function allByLength<T>(inputs: readonly Settled<T>[]): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const results: T[] = [];
    inputs.forEach((input, i) => {
      Promise.resolve(input).then((value) => {
        results[i] = value;
        if (results.length === inputs.length) resolve(results);
      }, reject);
    });
  });
}

export function all<T>(inputs: Iterable<Settled<T>>): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const items = [...inputs];
    const results = new Array<T>(items.length);
    let left = items.length;
    if (left === 0) resolve(results);
    items.forEach((input, i) => {
      Promise.resolve(input).then((value) => {
        results[i] = value;
        left -= 1;
        if (left === 0) resolve(results);
      }, reject);
    });
  });
}

export function race<T>(inputs: Iterable<Settled<T>>): Promise<T> {
  return new Promise((resolve, reject) => {
    // A promise settles once, so later calls do nothing.
    for (const input of inputs) Promise.resolve(input).then(resolve, reject);
  });
}

/** Run tasks together and tell the rest to stop when one fails. Each task has to watch the signal. */
export async function allOrAbort<T>(tasks: readonly ((signal: AbortSignal) => Promise<T>)[]): Promise<T[]> {
  const controller = new AbortController();
  try {
    // `async` turns a task that throws at once into a rejection, so no earlier task is left unwatched.
    return await all(tasks.map(async (task) => task(controller.signal)));
  } catch (error) {
    controller.abort(error);
    throw error;
  }
}



export function allSettled<T>(inputs: Iterable<Settled<T>>): Promise<PromiseSettledResult<T>[]> {
  return all(
    [...inputs].map((input) =>
      Promise.resolve(input).then(
        (value): PromiseSettledResult<T> => ({ status: "fulfilled", value }),
        (reason: unknown): PromiseSettledResult<T> => ({ status: "rejected", reason }),
      ),
    ),
  );
}

export function any<T>(inputs: Iterable<Settled<T>>): Promise<T> {
  return new Promise((resolve, reject) => {
    const items = [...inputs];
    const errors = new Array<unknown>(items.length);
    let left = items.length;
    const fail = () => reject(new AggregateError(errors, "All promises were rejected"));
    if (left === 0) fail();
    items.forEach((input, i) => {
      Promise.resolve(input).then(resolve, (reason: unknown) => {
        errors[i] = reason;
        left -= 1;
        if (left === 0) fail();
      });
    });
  });
}
