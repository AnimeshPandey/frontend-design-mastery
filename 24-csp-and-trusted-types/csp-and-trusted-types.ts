import { mulberry32 } from "../lib/rng.js";
/**
 * CSP evaluator + Trusted Types sink wrapper model.
 */

export type CspDirective = {
  name: string;
  values: string[];
};

export type CspPolicy = {
  directives: CspDirective[];
};

export type ScriptAttempt = {
  kind: "inline" | "external" | "eval";
  source?: string;
  nonce?: string;
};

export type CspDecision = {
  allowed: boolean;
  reason: string;
};

export function parseCsp(header: string): CspPolicy {
  const directives: CspDirective[] = [];
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...rest] = trimmed.split(/\s+/);
    if (!name) continue;
    directives.push({ name, values: rest });
  }
  return { directives };
}

function directive(policy: CspPolicy, name: string): string[] | undefined {
  return policy.directives.find((d) => d.name === name)?.values;
}

export function evaluateScript(
  policy: CspPolicy,
  attempt: ScriptAttempt,
): CspDecision {
  const scriptSrc =
    directive(policy, "script-src") ?? directive(policy, "default-src") ?? [];

  if (attempt.kind === "eval") {
    if (scriptSrc.includes("'unsafe-eval'")) {
      return { allowed: true, reason: "unsafe-eval present" };
    }
    return { allowed: false, reason: "eval blocked" };
  }

  if (attempt.kind === "inline") {
    if (scriptSrc.includes("'unsafe-inline'")) {
      return { allowed: true, reason: "unsafe-inline present" };
    }
    if (attempt.nonce && scriptSrc.includes(`'nonce-${attempt.nonce}'`)) {
      return { allowed: true, reason: "nonce matched" };
    }
    return { allowed: false, reason: "inline script blocked" };
  }

  // external
  const src = attempt.source ?? "";
  if (scriptSrc.includes("'self'") && src.startsWith("/")) {
    return { allowed: true, reason: "self" };
  }
  if (scriptSrc.some((v) => v !== "'self'" && v !== "'none'" && src.startsWith(v))) {
    return { allowed: true, reason: "host allowlist" };
  }
  if (scriptSrc.includes("'none'")) {
    return { allowed: false, reason: "none" };
  }
  return { allowed: false, reason: "source not allowed" };
}

export type TrustedHtml = { readonly _brand: "TrustedHTML"; value: string };

export type TrustedTypesPolicy = {
  createHTML(input: string): TrustedHtml;
};

export type TtSink = {
  readonly assignments: number;
  readonly rejected: number;
  assign(value: string | TrustedHtml): void;
};

export function createTrustedTypesPolicy(
  name: string,
  sanitize: (s: string) => string = (s) => s,
): TrustedTypesPolicy {
  void name;
  return {
    createHTML(input: string): TrustedHtml {
      return { _brand: "TrustedHTML", value: sanitize(input) };
    },
  };
}

export function createTtHtmlSink(enforced: boolean): TtSink {
  let assignments = 0;
  let rejected = 0;
  return {
    get assignments() {
      return assignments;
    },
    get rejected() {
      return rejected;
    },
    assign(value: string | TrustedHtml) {
      if (enforced && typeof value === "string") {
        rejected++;
        throw new TypeError("This document requires TrustedHTML");
      }
      assignments++;
    },
  };
}

export function createNoncePipeline(seed = 42) {
  const rng = mulberry32(seed);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  return {
    nextRequest() {
      const nonce = Array.from({ length: 22 }, () => alphabet[rng.int(0, 63)]).join("");
      return { nonce, header: `script-src 'nonce-${nonce}' 'strict-dynamic'` };
    },
    allowsInline(policyNonce: string, scriptNonce: string | undefined): boolean {
      return policyNonce.length > 0 && scriptNonce === policyNonce;
    },
  };
}

export function createCspMode(opts: { header: string; mode: "enforce" | "report-only" }) {
  const policy = parseCsp(opts.header);
  const reports: CspDecision[] = [];
  return {
    get reports(): readonly CspDecision[] {
      return reports;
    },
    attempt(a: ScriptAttempt) {
      const decision = evaluateScript(policy, a);
      const reported = !decision.allowed;
      if (reported) reports.push(decision);
      return { allowed: opts.mode === "report-only" || decision.allowed, reported, reason: decision.reason };
    },
  };
}
