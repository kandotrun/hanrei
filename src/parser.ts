import { COURTS_BASE_URL, HANREI_BASE_URL } from "./era.js";
import {
  CaseDetail,
  DetailType,
  HanreiError,
  SearchCaseItem,
  SearchResult
} from "./types.js";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  thinsp: " ",
  ensp: " ",
  emsp: " ",
  yen: "¥",
  copy: "©",
  mdash: "—",
  ndash: "–",
  hellip: "…"
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, body: string) => {
    if (body.startsWith("#x") || body.startsWith("#X")) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (body.startsWith("#")) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    const named = NAMED_ENTITIES[body.toLowerCase()];
    return named !== undefined ? named : match;
  });
}

function stripTagsPreserveLines(html: string): string {
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
    .replace(/<\/?(?:p|div|li|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  const decoded = decodeHtmlEntities(withBreaks);
  const lines = decoded
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0\u2009]+/g, " ").trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1 && arr[idx - 1].length > 0));

  // Collapse consecutive empty lines
  const collapsed: string[] = [];
  for (const line of lines) {
    if (line === "" && collapsed[collapsed.length - 1] === "") continue;
    collapsed.push(line);
  }
  while (collapsed[0] === "") collapsed.shift();
  while (collapsed[collapsed.length - 1] === "") collapsed.pop();

  return collapsed.join("\n").trim();
}

function cleanInlineText(html: string): string {
  const stripped = html.replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(stripped)
    .replace(/[\s\u00a0\u2009]+/g, " ")
    .trim();
}

function normalizeSingleLine(value: string): string {
  return value
    .replace(/\r?\n+/g, " ")
    .replace(/[ \t\u00a0\u2009]+/g, " ")
    .trim();
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function splitParagraphLines(paragraphHtml: string): string[] {
  const withBreaks = paragraphHtml
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeHtmlEntities(withBreaks)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0\u2009]+/g, " ").trim())
    .filter((line) => line.length > 0);
}

export function resolveCourtsUrl(href: string, baseUrl: string): string {
  const decoded = decodeHtmlEntities(href).trim();
  try {
    return new URL(decoded, baseUrl).toString();
  } catch {
    if (decoded.startsWith("/")) {
      return `${COURTS_BASE_URL}${decoded}`;
    }
    return decoded;
  }
}

function parseFirstParagraph(lines: string[]): { caseNumber: string; caseName: string } {
  if (lines.length === 0) {
    return { caseNumber: "", caseName: "" };
  }
  if (lines.length >= 2) {
    return {
      caseNumber: lines[0],
      caseName: lines.slice(1).join(" ")
    };
  }
  const single = lines[0];
  const m = single.match(/^((?:令和|平成|昭和|大正|明治)\s*\d+\s*\([^)]+\)\s*\d+)\s+(.+)$/);
  if (m) {
    return { caseNumber: m[1].trim(), caseName: m[2].trim() };
  }
  return { caseNumber: single, caseName: "" };
}

function parseSecondParagraph(lines: string[]): {
  date: string;
  court: string;
  decisionType: string;
} {
  let date = "";
  let court = "";
  let decisionType = "";

  const dateRegex = /^(?:令和|平成|昭和|大正|明治)\d+年\d+月\d+日$/;
  const decisionRegex = /^(?:判決|決定|命令)$/;
  const divisionRegex = /^(?:第?\d+(?:民事|刑事|特別)?部|\d+部|大法廷|第[一二三]小法廷)$/;

  let idx = 0;
  if (lines[idx] && dateRegex.test(lines[idx])) {
    date = lines[idx];
    idx++;
  } else if (lines[idx] && /(?:令和|平成|昭和|大正|明治)\d+年/.test(lines[idx])) {
    date = lines[idx];
    idx++;
  }

  if (lines[idx] && !decisionRegex.test(lines[idx])) {
    court = lines[idx];
    idx++;
    if (lines[idx] && divisionRegex.test(lines[idx])) {
      court = `${court} ${lines[idx]}`;
      idx++;
    }
  }

  for (let i = idx; i < lines.length; i++) {
    if (decisionRegex.test(lines[i])) {
      decisionType = lines[i];
      break;
    }
  }

  return { date, court, decisionType };
}

export function parseSearchHtml(
  html: string,
  sourceUrl: string,
  offset = 0,
  limit = 30
): SearchResult {
  // 1. Detect >2000 results error from courts.go.jp
  const errorBlockMatch = html.match(/<ul[^>]*class="[^"]*errorMessage[^"]*"[^>]*>([\s\S]*?)<\/ul>/i);
  if (errorBlockMatch) {
    const errorText = cleanInlineText(errorBlockMatch[1]);
    if (errorText.includes("2000件を超えました") || errorText.includes("2,000件を超えました")) {
      const countComment = html.match(/件数取得用全文検索[：:]\s*([0-9,]+)件/);
      const totalCount = countComment
        ? Number.parseInt(countComment[1].replace(/,/g, ""), 10)
        : null;
      throw new HanreiError(422, {
        code: "too_many_results",
        totalCount,
        message:
          totalCount !== null
            ? `Search matched ${totalCount} cases globally, exceeding the courts.go.jp 2,000-hit limit.`
            : "Search results exceeded the courts.go.jp 2,000-hit limit.",
        retryable: false,
        hint: "courts.go.jp checks the 2,000-hit limit on full-text keywords globally before category filters. Narrow with query2 (AND keyword) or a more specific keyword first, or add year_from/year_to."
      });
    }
  }

  // 2. Parse total count from paging-parts2 ("11件中 1～11件を表示" or "54件中 1～30件を表示")
  let totalCount = 0;
  const pagingMatch = html.match(/([0-9,]+)件中\s*[0-9,]+[～〜~-][0-9,]+件を表示/);
  if (pagingMatch) {
    totalCount = Number.parseInt(pagingMatch[1].replace(/,/g, ""), 10);
  }

  // 3. Parse result table
  const tableMatch = html.match(
    /<table[^>]*class="[^"]*search-result-table[^"]*"[^>]*>([\s\S]*?)<\/table>/i
  );

  if (!tableMatch) {
    return {
      totalCount: 0,
      count: 0,
      offset,
      nextOffset: null,
      sourceUrl,
      cases: []
    };
  }

  const tbodyMatch = tableMatch[1].match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const rowsHtml = tbodyMatch ? tbodyMatch[1] : tableMatch[1];

  const cases: SearchCaseItem[] = [];
  const rowMatches = rowsHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);

  for (const rowMatch of rowMatches) {
    const row = rowMatch[1];

    // Header cell with link to /hanrei/{id}/detail{N}/index.html
    const thMatch = row.match(/<th[^>]*>([\s\S]*?)<\/th>/i);
    if (!thMatch) continue;

    const detailLinkMatch = thMatch[1].match(
      /<a[^>]+href="([^"]*\/(\d+)\/detail([2-8])\/index\.html[^"]*)"[^>]*>([\s\S]*?)<\/a>/i
    );
    if (!detailLinkMatch) continue;

    const id = detailLinkMatch[2];
    const detailType = Number(detailLinkMatch[3]) as DetailType;
    const category = cleanInlineText(detailLinkMatch[4]);
    const detailUrl = `${HANREI_BASE_URL}/${id}/detail${detailType}/index.html`;
    const caseKey = `${detailType}-${id}`;

    // Extract <td> cells
    const tdMatches = [...row.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/gi)];
    const infoTd = tdMatches.find((m) => !/class="[^"]*file-col[^"]*"/i.test(m[1]));
    const fileTd = tdMatches.find((m) => /class="[^"]*file-col[^"]*"/i.test(m[1]));

    const paragraphs: string[][] = [];
    if (infoTd) {
      for (const pMatch of infoTd[2].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
        const lines = splitParagraphLines(pMatch[1]);
        if (lines.length > 0) {
          paragraphs.push(lines);
        }
      }
    }

    const first = parseFirstParagraph(paragraphs[0] ?? []);
    const second = parseSecondParagraph(paragraphs[1] ?? []);

    // Collect compact summary lines from paragraphs 1..N (excluding the case number/name line)
    const summaryLines: string[] = [];
    for (let i = 1; i < paragraphs.length; i++) {
      summaryLines.push(paragraphs[i].join(" / "));
    }

    // PDF link in file-col
    let pdfUrl: string | null = null;
    if (fileTd) {
      const pdfLinkMatch = fileTd[2].match(/<a[^>]+href="([^"]*\.pdf[^"]*)"/i);
      if (pdfLinkMatch) {
        pdfUrl = resolveCourtsUrl(pdfLinkMatch[1], sourceUrl);
      }
    }

    cases.push({
      id,
      detailType,
      caseKey,
      category,
      caseNumber: first.caseNumber,
      caseName: first.caseName,
      date: second.date,
      court: second.court,
      decisionType: second.decisionType,
      summaryLines,
      detailUrl,
      pdfUrl
    });
  }

  if (totalCount === 0 && cases.length > 0) {
    totalCount = offset + cases.length;
  }

  const clampedLimit = Math.max(1, Math.min(30, limit));
  const sliced = cases.slice(0, clampedLimit);
  const nextOffset = offset + sliced.length < totalCount ? offset + sliced.length : null;

  return {
    totalCount,
    count: sliced.length,
    offset,
    nextOffset,
    sourceUrl,
    cases: sliced
  };
}

const SINGLE_LINE_DETAIL_LABELS = new Set([
  "事件番号",
  "事件名",
  "裁判年月日",
  "法廷名",
  "裁判所名",
  "裁判所名・部",
  "部名",
  "裁判種別",
  "事件種別",
  "結果",
  "判決結果",
  "判例集等巻・号・頁",
  "高裁判例集登載巻・号・頁",
  "集民登載巻・号・頁",
  "原審裁判所名",
  "原審事件番号",
  "原審裁判年月日"
]);

export function parseDetailHtml(
  html: string,
  id: string,
  detailType: DetailType,
  sourceUrl: string
): CaseDetail {
  const fields: Record<string, string> = {};
  let pdfUrl: string | null = null;

  const pairMatches = html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi);
  for (const match of pairMatches) {
    const label = cleanInlineText(match[1]);
    if (!label) continue;

    const ddHtml = match[2];

    if (label === "全文") {
      const pdfMatch = ddHtml.match(/<a[^>]+href="([^"]*\.pdf[^"]*)"/i);
      if (pdfMatch) {
        pdfUrl = resolveCourtsUrl(pdfMatch[1], sourceUrl);
      }
      continue;
    }

    const rawValue = stripTagsPreserveLines(ddHtml);
    const value = SINGLE_LINE_DETAIL_LABELS.has(label)
      ? normalizeSingleLine(rawValue)
      : rawValue;
    if (value.length > 0) {
      fields[label] = value;
    }
  }

  if (Object.keys(fields).length === 0 && !pdfUrl) {
    throw new HanreiError(404, {
      code: "case_not_found",
      message: `Case ${detailType}-${id} was not found or contained no structured detail fields.`,
      retryable: false
    });
  }

  const baseCourt =
    fields["法廷名"] ??
    fields["裁判所名"] ??
    fields["裁判所名・部"] ??
    "";
  const division = fields["部名"] ?? "";
  const court = normalizeSingleLine([baseCourt, division].filter(Boolean).join(" "));

  return {
    id,
    detailType,
    caseKey: `${detailType}-${id}`,
    caseNumber: normalizeSingleLine(fields["事件番号"] ?? ""),
    caseName: normalizeSingleLine(fields["事件名"] ?? ""),
    date: normalizeSingleLine(fields["裁判年月日"] ?? ""),
    court,
    decisionType: normalizeSingleLine(fields["裁判種別"] ?? fields["事件種別"] ?? ""),
    result: normalizeSingleLine(fields["結果"] ?? fields["判決結果"] ?? ""),
    reporter: normalizeSingleLine(
      fields["判例集等巻・号・頁"] ??
        fields["高裁判例集登載巻・号・頁"] ??
        fields["集民登載巻・号・頁"] ??
        ""
    ),
    lowerCourt: normalizeSingleLine(fields["原審裁判所名"] ?? ""),
    lowerCaseNumber: normalizeSingleLine(fields["原審事件番号"] ?? ""),
    lowerDate: normalizeSingleLine(fields["原審裁判年月日"] ?? ""),
    holdings: fields["判示事項"] ?? "",
    summary: fields["裁判要旨"] ?? fields["要旨"] ?? "",
    referencedLaws: fields["参照法条"] ?? "",
    sourceUrl,
    pdfUrl,
    fields
  };
}

const STANDARD_DETAIL_LABELS = new Set([
  "事件番号",
  "事件名",
  "裁判年月日",
  "法廷名",
  "裁判所名",
  "裁判所名・部",
  "部名",
  "裁判種別",
  "事件種別",
  "結果",
  "判決結果",
  "判例集等巻・号・頁",
  "高裁判例集登載巻・号・頁",
  "集民登載巻・号・頁",
  "原審裁判所名",
  "原審事件番号",
  "原審裁判年月日",
  "判示事項",
  "裁判要旨",
  "要旨",
  "参照法条"
]);

export function renderCaseMarkdown(detail: CaseDetail): string {
  const lines: string[] = [];
  const titleParts = [
    normalizeSingleLine(detail.caseName),
    normalizeSingleLine(detail.caseNumber)
  ].filter(Boolean);
  const heading = titleParts.length > 0 ? titleParts.join(" — ") : `裁判例 ${detail.caseKey}`;
  lines.push(`# ${heading}`, "");

  const meta: Array<[string, string]> = [
    ["caseKey", `\`${detail.caseKey}\``],
    ["事件番号", normalizeSingleLine(detail.caseNumber)],
    ["裁判年月日", normalizeSingleLine(detail.date)],
    ["裁判所・法廷", normalizeSingleLine(detail.court)],
    ["裁判種別", normalizeSingleLine(detail.decisionType)],
    ["結果", normalizeSingleLine(detail.result)],
    ["判例集等", normalizeSingleLine(detail.reporter)],
    ["原審裁判所", normalizeSingleLine(detail.lowerCourt)],
    ["原審事件番号", normalizeSingleLine(detail.lowerCaseNumber)],
    ["原審裁判年月日", normalizeSingleLine(detail.lowerDate)]
  ];

  for (const [label, value] of meta) {
    if (value) lines.push(`- **${label}**: ${value}`);
  }

  for (const [label, value] of Object.entries(detail.fields)) {
    if (!STANDARD_DETAIL_LABELS.has(label) && value) {
      lines.push(`- **${label}**: ${value.replace(/\r?\n+/g, " / ")}`);
    }
  }

  if (detail.holdings) {
    lines.push("", "## 判示事項", "", detail.holdings);
  }
  if (detail.summary) {
    lines.push("", "## 裁判要旨", "", detail.summary);
  }
  if (detail.referencedLaws) {
    lines.push("", "## 参照法条", "", detail.referencedLaws);
  }

  lines.push("", "## リンク", "");
  lines.push(`- 公式ページ: ${detail.sourceUrl}`);
  if (detail.pdfUrl) {
    lines.push(`- 全文PDF: ${detail.pdfUrl}`);
  }
  lines.push("", "---", "*出典: 裁判所ウェブサイト（courts.go.jp）*");

  return lines.join("\n");
}

export function renderSearchMarkdown(result: SearchResult, heading = "裁判例検索結果"): string {
  if (result.totalCount === 0 || result.cases.length === 0) {
    return `# ${heading}\n\n該当する裁判例は見つかりませんでした。`;
  }

  const start = result.offset + 1;
  const end = result.offset + result.cases.length;
  const lines: string[] = [
    `# ${heading} (${result.totalCount}件中 ${start}〜${end}件)`,
    ""
  ];

  for (const c of result.cases) {
    const title =
      normalizeSingleLine([c.caseNumber, c.caseName].filter(Boolean).join(" ")) || c.caseKey;
    lines.push(`- \`${c.caseKey}\` **${title}**`);

    const extraSummary =
      c.summaryLines.length > 1
        ? truncateText(normalizeSingleLine(c.summaryLines.slice(1).join(" / ")), 120)
        : "";
    const metaParts = [
      normalizeSingleLine(c.date),
      normalizeSingleLine(c.court || c.category),
      normalizeSingleLine(c.decisionType),
      extraSummary,
      c.pdfUrl ? `[PDF](${c.pdfUrl})` : ""
    ].filter(Boolean);
    if (metaParts.length > 0) {
      lines.push(`  ${metaParts.join(" | ")}`);
    }
  }

  if (result.nextOffset !== null) {
    lines.push("", `次のページ: \`offset=${result.nextOffset}\``);
  }

  return lines.join("\n");
}
