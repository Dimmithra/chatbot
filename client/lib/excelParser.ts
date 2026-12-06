export interface ParsedQuestionRow {
  rowNumber: number;
  question: string;
  category: string;
  isActive: boolean;
  answers: Array<{ answer: string; nextQuestion?: string | null }>;
  error?: string;
}

export interface SpreadsheetParseResult {
  validRows: ParsedQuestionRow[];
  invalidRows: ParsedQuestionRow[];
}

function parseCsvMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

async function inflateRawBytes(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error(
      "Your browser does not support .xlsx decompression. Please upload a .csv file instead."
    );
  }
  const stream = new Blob([bytes as unknown as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return await new Response(stream).text();
}

async function extractZipEntries(
  buffer: ArrayBuffer
): Promise<Map<string, string>> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder("utf-8");
  const entries = new Map<string, string>();

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error("Invalid .xlsx file (ZIP directory not found).");
  }

  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);

  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;

    const method = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const fileNameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const fileName = decoder.decode(
      bytes.subarray(ptr + 46, ptr + 46 + fileNameLen)
    );
    ptr += 46 + fileNameLen + extraLen + commentLen;

    if (
      fileName !== "xl/sharedStrings.xml" &&
      fileName !== "xl/worksheets/sheet1.xml"
    ) {
      continue;
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      entries.set(fileName, decoder.decode(rawSlice));
    } else if (method === 8) {
      entries.set(fileName, await inflateRawBytes(rawSlice));
    }
  }

  return entries;
}

function colLettersToIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, "").toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

async function parseXlsxMatrix(buffer: ArrayBuffer): Promise<string[][]> {
  const entries = await extractZipEntries(buffer);
  const sheetXml = entries.get("xl/worksheets/sheet1.xml");
  if (!sheetXml) {
    throw new Error("Could not find worksheet 1 in the .xlsx file.");
  }

  const domParser = new DOMParser();
  const sharedStrings: string[] = [];
  const sharedXml = entries.get("xl/sharedStrings.xml");
  if (sharedXml) {
    const ssDoc = domParser.parseFromString(sharedXml, "application/xml");
    const siNodes = ssDoc.getElementsByTagName("si");
    for (let i = 0; i < siNodes.length; i++) {
      const tNodes = siNodes[i].getElementsByTagName("t");
      let combined = "";
      for (let j = 0; j < tNodes.length; j++) {
        combined += tNodes[j].textContent || "";
      }
      sharedStrings.push(combined);
    }
  }

  const sheetDoc = domParser.parseFromString(sheetXml, "application/xml");
  const rowNodes = sheetDoc.getElementsByTagName("row");
  const matrix: string[][] = [];

  for (let r = 0; r < rowNodes.length; r++) {
    const cellNodes = rowNodes[r].getElementsByTagName("c");
    const rowArr: string[] = [];

    for (let c = 0; c < cellNodes.length; c++) {
      const cellEl = cellNodes[c];
      const ref = cellEl.getAttribute("r") || "";
      const colIdx = ref ? colLettersToIndex(ref) : c;
      const type = cellEl.getAttribute("t") || "";

      let value = "";
      if (type === "inlineStr") {
        const isNode = cellEl.getElementsByTagName("t")[0];
        value = isNode?.textContent || "";
      } else {
        const vNode = cellEl.getElementsByTagName("v")[0];
        const rawVal = vNode?.textContent || "";
        if (type === "s") {
          const idx = Number.parseInt(rawVal, 10);
          value = Number.isFinite(idx) ? sharedStrings[idx] || "" : "";
        } else {
          value = rawVal;
        }
      }

      while (rowArr.length <= colIdx) rowArr.push("");
      rowArr[colIdx] = value;
    }

    if (rowArr.some((cell) => cell.trim().length > 0)) {
      matrix.push(rowArr);
    }
  }

  return matrix;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export async function parseQuestionSpreadsheet(
  file: File
): Promise<SpreadsheetParseResult> {
  const lowerName = file.name.toLowerCase();
  let matrix: string[][];

  if (lowerName.endsWith(".csv")) {
    const text = await file.text();
    matrix = parseCsvMatrix(text);
  } else if (lowerName.endsWith(".xlsx")) {
    const buffer = await file.arrayBuffer();
    matrix = await parseXlsxMatrix(buffer);
  } else {
    throw new Error("Please upload an .xlsx or .csv file.");
  }

  if (matrix.length < 2) {
    throw new Error(
      "The file must contain a header row and at least one question row."
    );
  }

  const headers = matrix[0].map(normalizeHeader);
  const questionIdx = headers.findIndex(
    (h) =>
      h === "question" ||
      h === "questions" ||
      h === "questiontext" ||
      h === "faq" ||
      h === "title" ||
      h === "q"
  );
  if (questionIdx === -1) {
    throw new Error(
      'Missing "question" column in the header row. Download the sample template to see the expected format.'
    );
  }

  const categoryIdx = headers.findIndex((h) => h === "category");
  const activeIdx = headers.findIndex(
    (h) => h === "isactive" || h === "active" || h === "status"
  );
  const multiAnswersIdx = headers.findIndex((h) => h === "answers");

  const answerColIndices: Array<{ colIdx: number; nextIdx: number | null }> = [];
  headers.forEach((h, idx) => {
    const match = h.match(/^(?:answer|ans|a)(\d+)$/);
    if (match) {
      const num = match[1];
      const nextIdx = headers.findIndex(
        (nh) =>
          nh === `nextquestion${num}` ||
          nh === `nextfaq${num}` ||
          nh === `next${num}` ||
          nh === `followup${num}` ||
          nh === `followupquestion${num}` ||
          nh === `linkedquestion${num}`
      );
      answerColIndices.push({
        colIdx: idx,
        nextIdx: nextIdx >= 0 ? nextIdx : null,
      });
    }
  });

  const validRows: ParsedQuestionRow[] = [];
  const invalidRows: ParsedQuestionRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const cells = matrix[i];
    const question = (cells[questionIdx] || "").trim();
    const category =
      categoryIdx >= 0 && cells[categoryIdx]?.trim()
        ? cells[categoryIdx].trim()
        : "General";

    const activeRaw =
      activeIdx >= 0 ? (cells[activeIdx] || "").trim().toLowerCase() : "true";
    const isActive =
      activeRaw !== "false" && activeRaw !== "0" && activeRaw !== "no";

    const answersList: Array<{ answer: string; nextQuestion?: string | null }> =
      [];
    for (const { colIdx, nextIdx } of answerColIndices) {
      const val = (cells[colIdx] || "").trim();
      if (val) {
        const nextQ =
          nextIdx !== null ? (cells[nextIdx] || "").trim() || null : null;
        answersList.push({ answer: val, nextQuestion: nextQ });
      }
    }

    if (
      answersList.length === 0 &&
      multiAnswersIdx >= 0 &&
      cells[multiAnswersIdx]
    ) {
      const split = cells[multiAnswersIdx]
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
      answersList.push(...split.map((answer) => ({ answer })));
    }

    const rowObj: ParsedQuestionRow = {
      rowNumber: i + 1,
      question,
      category,
      isActive,
      answers: answersList,
    };

    if (question.length < 3) {
      rowObj.error = "Question must be at least 3 characters.";
      invalidRows.push(rowObj);
    } else if (answersList.length < 2) {
      rowObj.error = "Each question must have at least 2 answers.";
      invalidRows.push(rowObj);
    } else {
      validRows.push(rowObj);
    }
  }

  return { validRows, invalidRows };
}

export function downloadQuestionTemplateCsv(): void {
  const csvContent = [
    "question,category,answer1,answer2,answer3,isActive",
    '"What are your support hours?","General","Our support team is available Monday to Friday, 9 AM - 6 PM.","For urgent issues outside business hours, please email support@company.com.","You can also check our status page anytime.",true',
    '"How do I reset my password?","Account","Click Forgot Password on the login screen.","Enter your registered email address to receive a reset link.","",true',
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "questions-template.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

