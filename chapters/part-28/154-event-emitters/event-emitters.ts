/** A typed event emitter, and the short version that skips listeners. */

export type Listener<T> = (value: T) => void;

export type Emitter<E> = {
  on<K extends keyof E>(name: K, listener: Listener<E[K]>): () => void;
  once<K extends keyof E>(name: K, listener: Listener<E[K]>): () => void;
  off<K extends keyof E>(name: K, listener: Listener<E[K]>): void;
  emit<K extends keyof E>(name: K, value: E[K]): void;
  count(name: keyof E): number;
};

/** The short answer: one live array, edited while it is being read. */
export function createLiveEmitter<E>(): Emitter<E> {
  const all = new Map<keyof E, Listener<any>[]>();
  const list = (name: keyof E) => all.get(name) ?? all.set(name, []).get(name)!;
  const off = (name: keyof E, listener: Listener<any>) => {
    const listeners = list(name);
    listeners.splice(listeners.indexOf(listener), 1); // -1 removes the last one
  };
  const on = (name: keyof E, listener: Listener<any>) => {
    list(name).push(listener);
    return () => off(name, listener);
  };
  return {
    on,
    off,
    once(name, listener) {
      const wrapper: Listener<any> = (value) => {
        off(name, wrapper);
        listener(value);
      };
      return on(name, wrapper);
    },
    emit(name, value) {
      for (const listener of list(name)) listener(value);
    },
    count: (name) => list(name).length,
  };
}

export function createEmitter<E>(): Emitter<E> {
  // Keyed by the caller's function, so `off` finds a `once` listener too.
  const all = new Map<keyof E, Map<Listener<any>, Listener<any>>>();
  const map = (name: keyof E) => all.get(name) ?? all.set(name, new Map()).get(name)!;
  const off = (name: keyof E, listener: Listener<any>) => void map(name).delete(listener);
  const add = (name: keyof E, listener: Listener<any>, run: Listener<any>) => {
    const listeners = map(name);
    if (!listeners.has(listener)) listeners.set(listener, run);
    return () => off(name, listener);
  };
  return {
    on: (name, listener) => add(name, listener, listener),
    once(name, listener) {
      // An outer emit still holds `run` in its copy after it has fired.
      let done = false;
      const run = (value: any) => {
        if (done) return;
        done = true;
        if (map(name).get(listener) === run) off(name, listener);
        listener(value);
      };
      return add(name, listener, run);
    },
    off,
    emit(name, value) {
      const errors: unknown[] = [];
      // A copy: changes made by a listener apply from the next emit.
      for (const run of [...map(name).values()]) {
        try {
          run(value);
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length) throw new AggregateError(errors, `${errors.length} listener(s) threw on ${String(name)}`);
    },
    count: (name) => map(name).size,
  };
}


export function waitFor<E, K extends keyof E>(emitter: Emitter<E>, name: K, signal?: AbortSignal): Promise<E[K]> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const stop = () => {
      off();
      reject(signal!.reason);
    };
    const off = emitter.once(name, (value) => {
      signal?.removeEventListener("abort", stop);
      resolve(value);
    });
    signal?.addEventListener("abort", stop, { once: true });
  });
}

export function withAny<E>(emitter: Emitter<E>) {
  const anys = new Set<(name: keyof E, value: unknown) => void>();
  return {
    ...emitter,
    emit<K extends keyof E>(name: K, value: E[K]) {
      for (const any of [...anys]) any(name, value);
      emitter.emit(name, value);
    },
    onAny(handler: (name: keyof E, value: unknown) => void) {
      anys.add(handler);
      return () => void anys.delete(handler);
    },
  };
}
