export type Status = number | "timeout" | "network error" | "host not found";

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

function pageKey(url: string): string {
  const { hostname, pathname } = new URL(url);
  const path = safeDecode(pathname)
    .toLowerCase()
    .replace(/^\/[a-z]{2}(-[a-z]{2,4})?(?=\/)/, "")
    .replace(/(\/index)?\.html?$/, "")
    .replace(/\/+$/, "");
  return hostname.replace(/^www\./, "") + path;
}

export const samePage = (from: string, to: string) => pageKey(from) === pageKey(to);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function hasAnchor(html: string, fragment: string): boolean {
  return [...new Set([fragment, safeDecode(fragment)])].some((f) => {
    const v = `(?:user-content-)?${escape(f)}`;
    return new RegExp(`\\s(?:id|name)\\s*=\\s*(?:"${v}"|'${v}'|${v}(?=[\\s>]))`).test(html);
  });
}

export const checkableFragment = (f: string) => f !== "" && !f.startsWith(":~:") && !/^L\d+(-L\d+)?$/.test(f);

export function outcome(s: Status): "ok" | "retry" | "broken" | "unverified" {
  if (s === "host not found") return "broken";
  if (typeof s === "string") return "retry";
  if (s < 400) return "ok";
  if (s === 408 || s === 425 || s === 429 || s >= 500) return "retry";
  return s === 401 || s === 403 ? "unverified" : "broken";
}

export const chapterOf = (file: string) => /^chapters\/part-\d{2}\/(\d{2,3})-/.exec(file)?.[1];
