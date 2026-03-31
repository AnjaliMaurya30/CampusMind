function escapeCsvCell(value: unknown): string {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) {
    return "";
  }

  const headers = Object.keys(rows[0]);
  const headerLine = headers.map((header) => escapeCsvCell(header)).join(",");
  const lines = rows.map((row) => headers.map((header) => escapeCsvCell(row[header])).join(","));

  return [headerLine, ...lines].join("\n");
}
