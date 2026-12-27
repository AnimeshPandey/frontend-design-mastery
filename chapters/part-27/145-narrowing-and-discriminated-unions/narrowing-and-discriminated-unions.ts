/**
 * One request, modelled twice: as three independent fields, and as a union
 * with a `status` tag that says which fields exist.
 *
 * No imports: the demo hands this file to the compiler on its own.
 */

export type LooseRequest = { loading: boolean; data?: string[]; error?: string };

export type Request =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: string[] }
  | { status: "error"; error: string };

export type RequestEvent = { type: "fetch" } | { type: "ok"; data: string[] } | { type: "fail"; error: string };

/** A forgotten case is a compile error here. At run time, reaching this line means a value broke its type. */
export function assertNever(value: never): never {
  throw new Error(`unhandled case: ${JSON.stringify(value)}`);
}

export function looseReduce(state: LooseRequest, event: RequestEvent): LooseRequest {
  if (event.type === "fetch") return { ...state, loading: true };
  if (event.type === "ok") return { ...state, loading: false, data: event.data };
  return { ...state, loading: false, error: event.error };
}

export function reduce(_state: Request, event: RequestEvent): Request {
  switch (event.type) {
    case "fetch":
      return { status: "loading" };
    case "ok":
      return { status: "success", data: event.data };
    case "fail":
      return { status: "error", error: event.error };
    default:
      return assertNever(event);
  }
}

export function looseView(state: LooseRequest): string {
  if (state.loading) return "Loading";
  if (state.error) return `Failed: ${state.error}`;
  return state.data ? `${state.data.length} rows` : "Nothing yet";
}

export function view(state: Request): string {
  switch (state.status) {
    case "idle":
      return "Nothing yet";
    case "loading":
      return "Loading";
    case "success":
      return `${state.data.length} rows`;
    case "error":
      return `Failed: ${state.error}`;
    default:
      return assertNever(state);
  }
}

export function canRefresh(state: Request): boolean {
  switch (state.status) {
    case "idle":
    case "loading":
      return false;
    case "success":
    case "error":
      return true;
    default:
      return assertNever(state);
  }
}

/** A type guard is a promise. The compiler believes it without checking the body. */
export function isUserByShape(value: unknown): value is { name: string } {
  return typeof value === "object" && value !== null;
}

export function isUser(value: unknown): value is { name: string } {
  return typeof value === "object" && value !== null && "name" in value && typeof value.name === "string";
}

/* Challenge 1: an upload that cannot be in two states at once. */
export type Upload =
  | { status: "idle" }
  | { status: "uploading"; progress: number }
  | { status: "done"; url: string }
  | { status: "failed"; reason: string };

export type UploadEvent =
  | { type: "start" }
  | { type: "progress"; progress: number }
  | { type: "finish"; url: string }
  | { type: "error"; reason: string };

export function reduceUpload(state: Upload, event: UploadEvent): Upload {
  switch (event.type) {
    case "start":
      return state.status === "uploading" ? state : { status: "uploading", progress: 0 };
    case "progress":
      return state.status === "uploading" ? { status: "uploading", progress: event.progress } : state;
    case "finish":
      return state.status === "uploading" ? { status: "done", url: event.url } : state;
    case "error":
      return state.status === "uploading" ? { status: "failed", reason: event.reason } : state;
    default:
      return assertNever(event);
  }
}

/* Challenge 2: a guard that checks everything it promises. */
export function isAccount(value: unknown): value is { id: number; owner: { name: string } } {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    "owner" in value &&
    isUser(value.owner)
  );
}
