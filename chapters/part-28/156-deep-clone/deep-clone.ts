/** Copy a value so that changing the copy cannot change the original. */

/** The short answer: go through text. */
export function jsonClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** The second short answer: walk the keys and recurse. */
export function loopClone<T>(value: T): T {
  if (typeof value !== "object" || value === null) return value;
  const out: any = Array.isArray(value) ? [] : {};
  for (const key in value) out[key] = loopClone(value[key]);
  return out;
}

export function deepClone<T>(value: T): T {
  // Remembering each original keeps shared objects shared and lets cycles end.
  const copies = new Map<object, any>();
  const walk = (source: any): any => {
    if (typeof source === "function") throw new TypeError("cannot clone a function");
    if (typeof source !== "object" || source === null) return source;
    const done = copies.get(source);
    if (done !== undefined) return done;
    // Checked first, so a subclass of Date, Map, Set or Array is refused too.
    const proto = Object.getPrototypeOf(source);
    const known = [Object.prototype, Array.prototype, Date.prototype, RegExp.prototype, Map.prototype, Set.prototype, null];
    if (!known.includes(proto)) throw new TypeError(`cannot clone ${proto.constructor?.name ?? "this object"}`);
    const save = <C>(copy: C): C => {
      copies.set(source, copy);
      return copy;
    };

    if (source instanceof Date) return save(new Date(source.getTime()));
    if (source instanceof RegExp) return save(new RegExp(source));
    if (source instanceof Map) {
      const copy = save(new Map());
      for (const [k, v] of source) copy.set(walk(k), walk(v));
      return copy;
    }
    if (source instanceof Set) {
      const copy = save(new Set());
      for (const item of source) copy.add(walk(item));
      return copy;
    }

    const isArray = Array.isArray(source);
    const copy = save(isArray ? new Array(source.length) : Object.create(proto));
    for (const key of Object.keys(source)) {
      // defineProperty, so that a key named "__proto__" stays a key.
      Object.defineProperty(copy, key, { value: walk(source[key]), writable: true, enumerable: true, configurable: true });
    }
    return copy;
  };
  return walk(value) as T;
}

/** Plain objects and arrays with a stack of your own, so depth is limited by memory and not by the call stack. */
export function cloneDeepTree<T>(value: T): T {
  const copies = new Map<object, any>();
  const todo: [any, any][] = [];
  const copy = (source: any) => {
    if (typeof source === "function") throw new TypeError("cannot copy a function");
    if (typeof source !== "object" || source === null) return source;
    let target = copies.get(source);
    if (target === undefined) {
      if (Object.getPrototypeOf(source) === Array.prototype) target = new Array(source.length);
      else if (Object.getPrototypeOf(source) === Object.prototype) target = {};
      else throw new TypeError("only plain objects and arrays");
      copies.set(source, target);
      todo.push([source, target]); // filled later, from the loop below
    }
    return target;
  };
  const root = copy(value);
  while (todo.length) {
    const [source, target] = todo.pop()!;
    for (const key of Object.keys(source)) {
      Object.defineProperty(target, key, { value: copy(source[key]), writable: true, enumerable: true, configurable: true });
    }
  }
  return root;
}



export function cloneInstances<T>(value: T, copies = new Map<object, any>()): T {
  if (typeof value !== "object" || value === null) return value;
  const done = copies.get(value);
  if (done !== undefined) return done;
  const copy: any = Array.isArray(value) ? new Array(value.length) : Object.create(Object.getPrototypeOf(value));
  copies.set(value, copy);
  for (const key of Reflect.ownKeys(value)) {
    if (Array.isArray(value) && key === "length") continue;
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    if ("value" in descriptor) descriptor.value = cloneInstances(descriptor.value, copies);
    Object.defineProperty(copy, key, descriptor);
  }
  return copy;
}

export function cloneViews<T extends Uint8Array>(views: T[]): Uint8Array[] {
  const buffers = new Map<ArrayBufferLike, ArrayBuffer>();
  return views.map((view) => {
    let buffer = buffers.get(view.buffer);
    if (!buffer) buffers.set(view.buffer, (buffer = (view.buffer as ArrayBuffer).slice(0)));
    return new Uint8Array(buffer, view.byteOffset, view.length);
  });
}
