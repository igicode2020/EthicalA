import { readFile } from "fs/promises";
import { extname } from "path";

/**
 * Extract plain text from a PDF or DOCX file on disk.
 */
export async function extractText(filePath: string): Promise<{
  text: string;
  mimeType: string;
  base64: string;
}> {
  const ext = extname(filePath).toLowerCase();
  const buffer = await readFile(filePath);
  const base64 = buffer.toString("base64");

  if (ext === ".pdf") {
    return { text: await extractPdfText(buffer), mimeType: "application/pdf", base64 };
  }

  if (ext === ".docx") {
    return {
      text: await extractDocxText(buffer),
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      base64,
    };
  }

  throw new Error(
    `Unsupported file type: ${ext}\nOnly .pdf and .docx files are supported.`
  );
}

/* ── PDF ────────────────────────────────────────────────────────────── */

async function extractPdfText(buffer: Buffer): Promise<string> {
  // pdf-parse is CJS — dynamic import for ESM compat
  const pdfParse = (await import("pdf-parse")).default;
  const data = await pdfParse(buffer);
  return data.text;
}

/* ── DOCX ───────────────────────────────────────────────────────────── */

async function extractDocxText(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}
