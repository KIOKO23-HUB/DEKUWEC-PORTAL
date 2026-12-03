type SharedListField = { key: string; label: string };
type SharedListRow = { values?: Record<string, unknown> | null } | null | undefined;

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export function buildSharedListWordHtml(
  title: string,
  description: string,
  fields: SharedListField[],
  rows: SharedListRow[]
) {
  const headers = fields.map((field) => `<th>${escapeHtml(field.label)}</th>`).join("");
  const tableRows = rows
    .map(
      (row) =>
        `<tr>${fields
          .map((field) => `<td>${escapeHtml(row?.values?.[field.key]) || "&nbsp;"}</td>`)
          .join("")}</tr>`
    )
    .join("");

  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
@page { size: landscape; margin: 1.5cm; }
body { font-family: Arial, sans-serif; color: #17231d; }
h1, h2, p { text-align: center; margin: 6px 0; }
h1, h2 { color: #0d6039; }
table { width: 100%; border-collapse: collapse; margin-top: 20px; }
th { background: #e9f4ed; color: #0d6039; }
th, td { border: 1px solid #87978b; padding: 7px; text-align: left; vertical-align: top; }
tr { page-break-inside: avoid; }
</style></head><body>
<h1>DEDAN KIMATHI UNIVERSITY OF TECHNOLOGY</h1>
<h2>DEKUT WILDLIFE AND ENVIRONMENT CLUB</h2>
<h2>${escapeHtml(title)}</h2>
${description ? `<p>${escapeHtml(description)}</p>` : ""}
<p>${rows.length} entr${rows.length === 1 ? "y" : "ies"}</p>
<table><thead><tr>${headers}</tr></thead><tbody>${tableRows}</tbody></table>
</body></html>`;
}
