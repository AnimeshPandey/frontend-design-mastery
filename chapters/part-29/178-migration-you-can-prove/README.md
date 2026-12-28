# 178 · A Migration You Can Prove

> Level: L5 · Part 29 · Builds on: 165

## The problem

A customer hands over an export of their accounts and asks for it to be in your product on Friday. The script takes an afternoon and finishes with no errors. The row counts match.

`parseFloat` read `1,200.50` as 1. A day first date became a month first one, and 15 April moved into the following year. A blank amount became zero. Then the job timed out, ran again and doubled every row.

None of this raises an error. You find out when the customer does.

## How it works

![Diagram: parse strictly and reject with a reason, then write by the source id so a rerun is safe, then reconcile with totals the source reports](diagram.svg)

Parse each field with a rule that returns nothing when it is unsure, and keep the rejected row with its reason. Ask the customer which order their dates use and how they write numbers. Do not work either out from the data, because `03/04/2026` fits both orders.

Write each record under the id the source gave it. A second run then replaces rows and adds none. In a shared product, keep your own primary key and make the customer, the source system and the source id unique together, or two customers' ids will collide.

Then reconcile. Ask the customer's system for its own row count and totals. Every row must be either loaded or rejected, and the money loaded plus the money rejected must equal their figure. A total that your importer worked out would repeat your importer's mistakes.

## The code

[`migration-you-can-prove.ts`](migration-you-can-prove.ts) has the strict parsers, a quick import, a verified one and the reconciliation. Money is held in whole cents, and the table is a `Map` keyed by source id.

## Run it

```bash
npx tsx chapters/part-29/178-migration-you-can-prove/demo.ts
npx vitest run chapters/part-29/178-migration-you-can-prove
```

<!-- demo-output:start -->
```text
five rows from a customer, day first dates, the job run twice
what to look at            quick script        verified import      
-------------------------  ------------------  ---------------------
row count after one run    5 of 5, looks fine  3 loaded + 2 rejected
rows after the second run  10                  3                    
money after one run        426.00              1580.50              
ana, amount 1,200.50       1.00                1200.50              
ana, joined 03/04/2026     2026-03-04          2026-04-03           
ben, joined 15/04/2026     2027-03-04          2026-04-15           
cy, joined 31/02/2026      2028-07-02          rejected: bad date   
di, blank amount           0.00                rejected: bad amount 

RESULT: Against the customer's report of 1625.50: 0 rows and 0.00 unexplained.
        Counting rows proves little. Account for every row and every amount against a total you did not compute.
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Reject a doubtful row | Nothing wrong gets in | Someone has to fix and resend |
| Repair it automatically | The import finishes | A wrong guess looks like data |
| All or nothing | No half loaded state | One bad row blocks everything |
| Load into a staging table first | Check before anything is visible | Another step and another schema |
| Rehearse on a full copy | Surprises arrive early | Time, and care with personal data |

**Model limits:** this is one file into one table. Totals that agree do not check the fields: a swapped day and month, a wrong email or amounts exchanged between two records all pass. Compare records one by one and check a sample with the customer. A rerun overwrites edits made in the product since the first load. It does not remove a record that has left the source, or one that was loaded before and is rejected now. Real migrations also have to handle relations between tables, changes made while you copy, and a way back. A live system usually needs the old and new to run side by side until the figures agree.

## How it's done in production

- [PostgreSQL: INSERT](https://www.postgresql.org/docs/current/sql-insert.html) documents `ON CONFLICT DO UPDATE`, which gives an atomic insert or update on a unique key. Checked 2026-12-28.
- [MDN: parseFloat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/parseFloat) says it stops at the first character that does not fit a number and ignores the rest. Checked 2026-12-28.
- [MDN: Date.parse](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/parse) warns that reading non standard date strings differs between implementations. Checked 2026-12-28.

## Interview angle

1. How would you move a customer's data into our product? *Hint:* start before the code, with what counts as done. *Follow-up:* what do you ask for on the first call?
2. The counts match and the customer says totals are wrong. Where do you look? *Hint:* think about fields that default quietly. *Follow-up:* how do you find every affected row?
3. How do you make the job safe to run again? *Hint:* decide what identifies a record. *Follow-up:* what if the source has no stable id?
4. A date column holds `03/04/2026`. What do you do? *Hint:* ask who knows the answer. *Follow-up:* what if different offices used different orders?
5. Two percent of rows fail to parse. Do you ship? *Hint:* separate which rows from how many. *Follow-up:* who decides, and what do they see?
6. The source keeps changing while you copy. How do you cut over? *Hint:* copy once, then follow the changes. *Follow-up:* how do you go back?
7. How do you prove to the customer that the migration is correct? *Hint:* use figures the customer produces themselves. *Follow-up:* which totals would you ask for besides money?
8. The data contains personal details and you only have a laptop. What do you change? *Hint:* think about where copies end up. *Follow-up:* how do you rehearse without real data?

## Red flags

- A default value used when a field cannot be read.
- `parseFloat` or `new Date` on customer text with no format agreed.
- New ids on every run, so a retry duplicates everything.
- Row counts offered as the only proof.
- Totals computed by the same code that loaded the data.
- No file of rejected rows for the customer to act on.

## Challenges

1. **`parseEuroAmount`**: takes text written as `1.200,50`, with optional dots every three digits and a comma before at most two decimals. A group never starts with 0. Return whole cents, with a minus sign allowed, or `null` for anything else. Surrounding spaces are fine.
2. **`compare`**: takes two lists of customers, the source and the target. Return `{ missing, extra, changed }`, each a sorted list of source ids. A record is changed when its email, cents or joined date differ.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/178-migration-you-can-prove).

## Go further

Chapter 165 covers the same idea of doing something once when a message arrives twice. The Casebook's guide on [data migration](https://frontendcasebook.com/guides/fde/data-migration/) covers planning, rehearsal and cutover with a customer.
