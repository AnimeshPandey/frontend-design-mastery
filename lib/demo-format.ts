export function section(title: string): void {
  console.log(title);
}

export function table(headers: string[], rows: Array<Array<string | number>>): void {
  const cols = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => String(r[i] ?? "").length)),
  );
  const fmt = (cells: Array<string | number>) =>
    cells.map((c, i) => String(c).padEnd(cols[i] ?? 0)).join("  ");
  console.log(fmt(headers));
  console.log(cols.map((w) => "-".repeat(w)).join("  "));
  for (const row of rows) console.log(fmt(row));
}

export function result(lines: string[]): void {
  console.log("");
  for (let i = 0; i < lines.length; i++) {
    const prefix = i === 0 ? "RESULT: " : "        ";
    console.log(prefix + lines[i]);
  }
}
