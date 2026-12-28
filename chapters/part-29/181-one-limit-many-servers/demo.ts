import { section, table, result } from "../../../lib/demo-format.js";
import { LIMITERS, burst } from "./one-limit-many-servers.js";

const limit = { max: 10, windowSeconds: 10 };
const passed = (answers: boolean[]) => answers.filter(Boolean).length;

const rows = Object.entries(LIMITERS).map(([name, make]) => {
  const limiter = make(limit);
  const before = passed(limiter(burst(9, 40)));
  const after = passed(limiter(burst(10, 40)));
  return [name, before, after, before + after];
});

section("limit: 10 in 10 seconds. 4 servers. 40 requests at second 9, 40 more at second 10");
table(["limiter", "at 9 s", "at 10 s", "within 1 s"], rows);

result([
  "counting in each server multiplies the limit by the number of servers",
  "a fixed window lets twice the limit through at its edge",
  "read then write lets a whole burst through",
]);
