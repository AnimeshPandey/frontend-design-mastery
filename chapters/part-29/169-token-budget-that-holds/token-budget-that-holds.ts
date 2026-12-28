export type Budget = {
  /** Ask to start a call that can use at most `worst` tokens. True means: make this call now. */
  start(id: string, worst: number, now: number): boolean;
  /** The call ended and used `used` tokens. Safe to report twice. */
  finish(id: string, used: number): void;
  /** The call failed before the model used anything. */
  cancel(id: string): void;
  spent(): number;
  held(now: number): number;
};

/** Looks at what has been recorded, and records afterwards. */
export function createNaiveBudget(limit: number): Budget {
  let spent = 0;
  return {
    start: () => spent < limit,
    finish: (_id, used) => {
      spent += used;
    },
    cancel: () => {},
    spent: () => spent,
    held: () => 0,
  };
}

export type Options = {
  /** How long a call may stay unreported. Make it longer than the longest call can last. */
  holdSeconds: number;
  /** What an unreported hold becomes: free room again, or spend. */
  onExpiry: "release" | "charge";
};

/** Sets the worst case aside before the call starts, then replaces it with the real figure. */
export function createTokenBudgetThatHolds(limit: number, options: Options): Budget {
  const holds = new Map<string, { tokens: number; until: number }>();
  const unreported = new Map<string, number>(); // expired, and what was charged for each
  const done = new Set<string>();
  let spent = 0;
  let onHold = 0;

  const expire = (now: number) => {
    for (const [id, hold] of holds) {
      if (hold.until > now) continue;
      holds.delete(id);
      onHold -= hold.tokens;
      const charge = options.onExpiry === "charge" ? hold.tokens : 0;
      spent += charge;
      unreported.set(id, charge);
    }
  };

  const drop = (id: string) => {
    const hold = holds.get(id);
    if (!hold) return false;
    holds.delete(id);
    onHold -= hold.tokens;
    return true;
  };

  return {
    start(id, worst, now) {
      expire(now);
      // A second ask for the same id gets no: the first one is already making the call.
      if (holds.has(id) || done.has(id) || unreported.has(id)) return false;
      if (!Number.isInteger(worst) || worst <= 0 || spent + onHold + worst > limit) return false;
      holds.set(id, { tokens: worst, until: now + options.holdSeconds });
      onHold += worst;
      return true;
    },
    finish(id, used) {
      if (done.has(id) || !Number.isInteger(used) || used < 0) return;
      const charged = unreported.get(id);
      if (!drop(id) && charged === undefined) return; // never started here
      // A late report still counts: the tokens were used.
      spent += used - (charged ?? 0);
      unreported.delete(id);
      done.add(id);
    },
    cancel(id) {
      drop(id);
      // It may have expired first. Nothing ran, so take back what was charged.
      spent -= unreported.get(id) ?? 0;
      unreported.delete(id);
    },
    spent: () => spent,
    held(now) {
      expire(now);
      return onHold;
    },
  };
}

/** The same budget with a share per user: nobody's spend plus holds passes `perUser`. */
export function createSharedBudget(limit: number, perUser: number, options: Options) {
  const whole = createTokenBudgetThatHolds(limit, options);
  const shares = new Map<string, Budget>();
  const owner = new Map<string, Budget>();
  return {
    start(id: string, user: string, worst: number, now: number): boolean {
      const share = shares.get(user) ?? createTokenBudgetThatHolds(perUser, options);
      shares.set(user, share);
      if (!share.start(id, worst, now)) return false;
      if (!whole.start(id, worst, now)) {
        share.cancel(id);
        return false;
      }
      owner.set(id, share);
      return true;
    },
    finish(id: string, used: number) {
      owner.get(id)?.finish(id, used);
      whole.finish(id, used);
    },
    cancel(id: string) {
      owner.get(id)?.cancel(id);
      whole.cancel(id);
    },
    spent: () => whole.spent(),
    held: (now: number) => whole.held(now),
  };
}

/** Input plus the 95th percentile of past output, never above the output cap. */
export function estimateHold(input: number, pastOutput: number[], maxOutput: number): number {
  if (pastOutput.length < 20) return input + maxOutput;
  const sorted = [...pastOutput].sort((a, b) => a - b);
  const rank = Math.ceil((sorted.length * 95) / 100); // nearest rank, in whole numbers
  return input + Math.min(sorted[rank - 1]!, maxOutput);
}
