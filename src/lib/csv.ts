/** Spreadsheet programs run cells that start with these characters, so they are neutralised. */
const cell = (value: unknown) => {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};
export const toCsv = (rows: unknown[][]) => "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
