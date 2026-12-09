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
