/**
 * Threat-model simulation: XSS reading localStorage vs httpOnly cookies.
 */

export type Cookie = {
  name: string;
  value: string;
  httpOnly: boolean;
  secure?: boolean;
  sameSite?: "Strict" | "Lax" | "None";
};

export type BrowserStorageModel = {
  localStorageSet(key: string, value: string): void;
  localStorageGet(key: string): string | null;
  setCookie(cookie: Cookie): void;
  /** Models document.cookie — cannot read httpOnly */
  documentCookie(): string;
  /** Attacker script running in page JS */
  xssExfiltrate(keys: string[]): { localStorage: Record<string, string>; cookies: string };
};

export function createBrowserStorage(): BrowserStorageModel {
  const local = new Map<string, string>();
  const cookies: Cookie[] = [];

  return {
    localStorageSet(key, value) {
      local.set(key, value);
    },
    localStorageGet(key) {
      return local.get(key) ?? null;
    },
    setCookie(cookie) {
      const i = cookies.findIndex((c) => c.name === cookie.name);
      if (i >= 0) cookies[i] = cookie;
      else cookies.push(cookie);
    },
    documentCookie() {
      return cookies
        .filter((c) => !c.httpOnly)
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
    },
    xssExfiltrate(keys) {
      const stolen: Record<string, string> = {};
      for (const k of keys) {
        const v = local.get(k);
        if (v !== undefined) stolen[k] = v;
      }
      return {
        localStorage: stolen,
        cookies: cookies
          .filter((c) => !c.httpOnly)
          .map((c) => `${c.name}=${c.value}`)
          .join("; "),
      };
    },
  };
}

export function httpOnlyBlocksJsAccess(
  storage: BrowserStorageModel,
  cookieName: string,
): boolean {
  const jar = storage.documentCookie();
  return !jar.split("; ").some((p) => p.startsWith(`${cookieName}=`));
}

export function createRefreshRotator(initial: { refresh: string; access: string }) {
  let current = { ...initial };
  let seq = 1;
  return {
    get current() {
      return { ...current };
    },
    rotate() {
      seq++;
      current = { refresh: `${initial.refresh}~${seq}`, access: `${initial.access}~${seq}` };
      return { ...current };
    },
    useRefresh(token: string): boolean {
      return token === current.refresh;
    },
  };
}

export function createCsrfGuard(opts: { sameSite: "Strict" | "Lax" | "None" }) {
  let session: string | null = null;
  let csrf: string | null = null;
  return {
    setSessionCookie(value: string) {
      session = value;
    },
    setCsrfCookie(value: string) {
      csrf = value;
    },
    validatePost(req: { csrfHeader?: string; site: "same" | "cross" }): boolean {
      const cookiesSent = req.site === "same" || opts.sameSite === "None";
      if (!cookiesSent || session === null || csrf === null) return false;
      return req.csrfHeader === csrf;
    },
  };
}
