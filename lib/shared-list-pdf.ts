import { DEKUWEC_LOGO_JPEG } from "./dekuwec-logo";

const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const MARGIN = 36;
const TABLE_WIDTH = PAGE_WIDTH - MARGIN * 2;
const ROW_HEIGHT = 20;
const ROWS_PER_PAGE = 18;
const COLUMNS_PER_PAGE = 6;

type SharedListField = { key: string; label: string };
type SharedListRow = { values: Record<string, string> };

function ascii(value: unknown): string {
  return String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\r?\n/g, " ")
    .replace(/[^\x20-\x7E]/g, "?");
}

function escapePdf(value: unknown): string {
  return ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function fit(value: unknown, width: number, fontSize = 8): string {
  const text = ascii(value);
  const maxChars = Math.max(3, Math.floor((width - 8) / (fontSize * 0.5)));
  return text.length > maxChars ? `${text.slice(0, maxChars - 3)}...` : text;
}

function textLine(value: string, x: number, y: number, size = 8, bold = false, color?: string) {
  const colorCommand = color ? `${color} rg\n` : "";
  return `${colorCommand}BT /${bold ? "F2" : "F1"} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapePdf(value)}) Tj ET`;
}

function centeredText(value: string, y: number, size: number, bold = false, color?: string) {
  const width = ascii(value).length * size * 0.52;
  const x = Math.max(MARGIN + 50, (PAGE_WIDTH - width) / 2);
  return textLine(value, x, y, size, bold, color);
}

function jpegInfo(buffer: Buffer): { width: number; height: number; colorSpace: string } {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2;
      continue;
    }
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      const components = buffer[offset + 9];
      const colorSpace = components === 1 ? "/DeviceGray" : components === 4 ? "/DeviceCMYK" : "/DeviceRGB";
      return { width, height, colorSpace };
    }
    offset += 2 + length;
  }
  return { width: 46, height: 46, colorSpace: "/DeviceRGB" };
}

function renderPage(
  title: string,
  fields: SharedListField[],
  rows: SharedListRow[],
  pageIndex: number,
  pageCount: number,
  rowPageIndex: number,
  rowPageCount: number
): string {
  const commands: string[] = [];
  const logoSize = 46;
  const logoY = PAGE_HEIGHT - 30 - logoSize;
  const columnWidth = TABLE_WIDTH / fields.length;

  commands.push(`q ${logoSize} 0 0 ${logoSize} ${MARGIN} ${logoY} cm /Im1 Do Q`);
  commands.push(centeredText("DEDAN KIMATHI UNIVERSITY OF TECHNOLOGY", PAGE_HEIGHT - 38, 13, true, "0.05 0.30 0.18"));
  commands.push(centeredText("DEKUT WILDLIFE AND ENVIRONMENT CLUB", PAGE_HEIGHT - 55, 11, true, "0.05 0.30 0.18"));
  commands.push(centeredText(title, PAGE_HEIGHT - 73, 10, true));
  commands.push(
    centeredText(
      `Entries ${rowPageIndex + 1} of ${rowPageCount} - Columns ${pageIndex + 1} of ${pageCount} - Generated ${new Date().toLocaleDateString("en-GB")}`,
      PAGE_HEIGHT - 88,
      8
    )
  );

  const headerY = PAGE_HEIGHT - 122;
  commands.push(`0.94 0.96 0.95 rg ${MARGIN} ${(headerY - 14).toFixed(1)} ${TABLE_WIDTH} 22 re f`);
  commands.push("0 0 0 rg");
  fields.forEach((field, index) => {
    const x = MARGIN + index * columnWidth;
    commands.push(textLine(fit(field.label, columnWidth, 8), x + 4, headerY, 8, true));
    if (index > 0) commands.push(`0.82 0.82 0.82 RG 0.5 w ${x} ${(headerY - 14).toFixed(1)} m ${x} ${(headerY + 8).toFixed(1)} l S`);
  });
  commands.push(`0.82 0.82 0.82 RG 0.6 w ${MARGIN} ${(headerY - 15).toFixed(1)} m ${PAGE_WIDTH - MARGIN} ${(headerY - 15).toFixed(1)} l S`);

  let y = headerY - 33;
  rows.forEach((row) => {
    fields.forEach((field, index) => {
      const x = MARGIN + index * columnWidth;
      commands.push(textLine(fit(row.values[field.key] || "", columnWidth, 7.5), x + 4, y, 7.5));
      if (index > 0) commands.push(`0.9 0.9 0.9 RG 0.4 w ${x} ${(y - 7).toFixed(1)} m ${x} ${(y + 10).toFixed(1)} l S`);
    });
    commands.push(`0.9 0.9 0.9 RG 0.5 w ${MARGIN} ${(y - 7).toFixed(1)} m ${PAGE_WIDTH - MARGIN} ${(y - 7).toFixed(1)} l S`);
    y -= ROW_HEIGHT;
  });

  return commands.join("\n");
}

function jpegDimensions(buffer: Buffer) {
  const info = jpegInfo(buffer);
  return { width: info.width, height: info.height, colorSpace: info.colorSpace };
}

export function buildSharedListPdf(
  title: string,
  fields: SharedListField[],
  rows: SharedListRow[]
): Buffer {
  const columnPages: SharedListField[][] = [];
  for (let index = 0; index < fields.length; index += COLUMNS_PER_PAGE) {
    columnPages.push(fields.slice(index, index + COLUMNS_PER_PAGE));
  }
  if (columnPages.length === 0) columnPages.push([{ key: "", label: "No fields" }]);

  const rowPages: SharedListRow[][] = [];
  for (let index = 0; index < rows.length; index += ROWS_PER_PAGE) {
    rowPages.push(rows.slice(index, index + ROWS_PER_PAGE));
  }
  if (rowPages.length === 0) rowPages.push([]);

  const contents = rowPages.flatMap((pageRows, rowPageIndex) =>
    columnPages.map((pageFields, columnPageIndex) =>
      renderPage(
        title,
        pageFields,
        pageRows,
        columnPageIndex,
        columnPages.length,
        rowPageIndex,
        rowPages.length
      )
    )
  );

  const objects: (string | Buffer)[] = [];
  const pageNumbers = contents.map((_, index) => 6 + index * 2);
  const logo = jpegDimensions(DEKUWEC_LOGO_JPEG);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageNumbers.map((number) => `${number} 0 R`).join(" ")}] /Count ${contents.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  objects[5] = Buffer.concat([
    Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace ${logo.colorSpace} /BitsPerComponent 8 /Filter /DCTDecode /Length ${DEKUWEC_LOGO_JPEG.length} >>\nstream\n`,
      "latin1"
    ),
    DEKUWEC_LOGO_JPEG,
    Buffer.from("\nendstream", "latin1"),
  ]);

  contents.forEach((content, index) => {
    const pageNumber = pageNumbers[index];
    const contentNumber = pageNumber + 1;
    objects[pageNumber] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 5 0 R >> /Contents ${contentNumber} 0 R >>`;
    objects[contentNumber] = `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`;
  });

  const chunks: Buffer[] = [];
  let offset = 0;
  const push = (value: string | Buffer) => {
    const buffer = typeof value === "string" ? Buffer.from(value, "latin1") : value;
    chunks.push(buffer);
    offset += buffer.length;
  };
  push("%PDF-1.4\n");
  const offsets: number[] = [];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = offset;
    push(`${index} 0 obj\n`);
    push(objects[index]);
    push("\nendobj\n");
  }

  const xrefStart = offset;
  let xref = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let index = 1; index < objects.length; index += 1) {
    xref += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  push(xref);
  return Buffer.concat(chunks);
}
