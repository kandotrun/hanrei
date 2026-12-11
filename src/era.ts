import {
  DetailType,
  HanreiError,
  MatchMode,
  RecentCategory,
  SearchCategory,
  SearchQuery,
  SortMode
} from "./types.js";

export const COURTS_BASE_URL = "https://www.courts.go.jp";
export const HANREI_BASE_URL = `${COURTS_BASE_URL}/hanrei`;

export interface EraDate {
  gengo: "令和" | "平成" | "昭和";
  year: number;
  month: number;
  day: number;
}

export interface CategoryConfig {
  path: string;
  courtCaseType?: string;
  view?: string;
  defaultDetailType: DetailType;
  label: string;
}

export const SEARCH_CATEGORIES: Record<SearchCategory, CategoryConfig> = {
  all: {
    path: "/hanrei/search1/index.html",
    defaultDetailType: 2,
    label: "統合検索（全裁判所）"
  },
  supreme: {
    path: "/hanrei/search2/index.html",
    courtCaseType: "1",
    defaultDetailType: 2,
    label: "最高裁判例"
  },
  high: {
    path: "/hanrei/search3/index.html",
    courtCaseType: "2",
    defaultDetailType: 3,
    label: "高裁判例"
  },
  lower: {
    path: "/hanrei/search4/index.html",
    courtCaseType: "3",
    defaultDetailType: 4,
    label: "下級裁判例"
  },
  admin: {
    path: "/hanrei/search5/index.html",
    courtCaseType: "4",
    defaultDetailType: 5,
    label: "行政事件裁判例"
  },
  labor: {
    path: "/hanrei/search6/index.html",
    courtCaseType: "5",
    defaultDetailType: 6,
    label: "労働事件裁判例"
  },
  ip: {
    path: "/hanrei/search7/index.html",
    courtCaseType: "6 7",
    view: "main",
    defaultDetailType: 7,
    label: "知的財産裁判例"
  }
};

export const RECENT_CATEGORIES: Record<RecentCategory, CategoryConfig> = {
  supreme: SEARCH_CATEGORIES.supreme,
  lower: SEARCH_CATEGORIES.lower,
  ip: SEARCH_CATEGORIES.ip
};

export const TYPE_TO_DETAIL_TYPE: Record<string, DetailType> = {
  supreme: 2,
  high: 3,
  lower: 4,
  admin: 5,
  labor: 6,
  ip: 7,
  ip_high: 8
};

export function isSearchCategory(value: string): value is SearchCategory {
  return Object.prototype.hasOwnProperty.call(SEARCH_CATEGORIES, value);
}

export function isRecentCategory(value: string): value is RecentCategory {
  return Object.prototype.hasOwnProperty.call(RECENT_CATEGORIES, value);
}

export function normalizeSortMode(raw?: string | null): SortMode | undefined {
  if (!raw) return undefined;
  const v = raw.trim().toLowerCase();
  if (v === "1" || v === "newest" || v === "desc") return "1";
  if (v === "2" || v === "oldest" || v === "asc") return "2";
  if (v === "3" || v === "court") return "3";
  throw new HanreiError(400, {
    code: "invalid_request",
    message: `Invalid sort value "${raw}". Expected 1 (newest), 2 (oldest), or 3 (court).`,
    retryable: false
  });
}

export function normalizeMatchMode(raw?: string | null): MatchMode | undefined {
  if (!raw) return undefined;
  const v = raw.trim().toLowerCase();
  if (v === "and" || v === "or") return v;
  throw new HanreiError(400, {
    code: "invalid_request",
    message: `Invalid match_mode "${raw}". Expected "and" or "or".`,
    retryable: false
  });
}

/**
 * Convert a Gregorian year boundary to Japanese Era date parameters for courts.go.jp.
 * courts.go.jp accepts 令和, 平成, 昭和 (1926 onwards).
 * For era transition years (2019, 1989):
 *   - bound="from" uses Jan 1 of the earlier era (平成31年1月1日 / 昭和64年1月1日) so the full year is included.
 *   - bound="to" uses Dec 31 of the newer era (令和1年12月31日 / 平成1年12月31日) so the full year is included.
 */
export function gregorianYearToEraDate(
  year: number,
  bound: "from" | "to"
): EraDate {
  if (!Number.isInteger(year) || year < 1926 || year > 2100) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: `Year "${year}" is out of supported range (1926-2100).`,
      retryable: false
    });
  }

  const month = bound === "from" ? 1 : 12;
  const day = bound === "from" ? 1 : 31;

  if (year >= 2020 || (year === 2019 && bound === "to")) {
    return { gengo: "令和", year: year - 2018, month, day };
  }
  if (year === 2019 && bound === "from") {
    return { gengo: "平成", year: 31, month, day };
  }
  if (year >= 1990 || (year === 1989 && bound === "to")) {
    return { gengo: "平成", year: year - 1988, month, day };
  }
  if (year === 1989 && bound === "from") {
    return { gengo: "昭和", year: 64, month, day };
  }
  return { gengo: "昭和", year: year - 1925, month, day };
}

export function buildSearchUrl(query: SearchQuery): string {
  const category = query.category ?? "all";
  const config = SEARCH_CATEGORIES[category];
  if (!config) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: `Invalid category "${category}". Expected one of: all, supreme, high, lower, admin, labor, ip.`,
      retryable: false
    });
  }

  if (
    query.yearFrom !== undefined &&
    query.yearTo !== undefined &&
    query.yearFrom > query.yearTo
  ) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: `yearFrom (${query.yearFrom}) must be less than or equal to yearTo (${query.yearTo}).`,
      retryable: false
    });
  }

  const params = new URLSearchParams();
  if (config.courtCaseType) {
    params.set("courtCaseType", config.courtCaseType);
  }
  if (config.view) {
    params.set("view", config.view);
  }

  const matchMode: MatchMode = query.matchMode ?? "and";
  let q1 = query.q?.trim() ?? "";
  let q2 = query.q2?.trim() ?? "";

  // On courts.go.jp, space-separated terms inside query1 (and query2) are OR,
  // while query1 + query2 are AND. In default "and" mode, split multi-word q
  // across query1 and query2 when query2 is not already provided.
  if (matchMode === "and" && q1 && !q2) {
    const terms = q1.split(/[\s\u3000]+/).filter(Boolean);
    if (terms.length >= 2) {
      q1 = terms[0];
      q2 = terms.slice(1).join(" ");
    }
  }

  if (q1) params.set("query1", q1);
  if (q2) params.set("query2", q2);

  if (query.yearFrom !== undefined || query.yearTo !== undefined) {
    params.set("filter[judgeDateMode]", "2");
    if (query.yearFrom !== undefined) {
      const from = gregorianYearToEraDate(query.yearFrom, "from");
      params.set("filter[judgeGengoFrom]", from.gengo);
      params.set("filter[judgeYearFrom]", String(from.year));
      params.set("filter[judgeMonthFrom]", String(from.month));
      params.set("filter[judgeDayFrom]", String(from.day));
    }
    if (query.yearTo !== undefined) {
      const to = gregorianYearToEraDate(query.yearTo, "to");
      params.set("filter[judgeGengoTo]", to.gengo);
      params.set("filter[judgeYearTo]", String(to.year));
      params.set("filter[judgeMonthTo]", String(to.month));
      params.set("filter[judgeDayTo]", String(to.day));
    }
  }

  if (query.jikenGengo?.trim()) {
    params.set("filter[jikenGengo]", query.jikenGengo.trim());
  }
  if (query.jikenYear?.trim()) {
    params.set("filter[jikenYear]", query.jikenYear.trim());
  }
  if (query.jikenCode?.trim()) {
    params.set("filter[jikenCode]", query.jikenCode.trim());
  }
  if (query.jikenNumber?.trim()) {
    params.set("filter[jikenNumber]", query.jikenNumber.trim());
  }

  if (query.sort) {
    params.set("sort", query.sort);
  }

  if (query.offset !== undefined && query.offset > 0) {
    params.set("offset", String(query.offset));
  }

  const qs = params.toString();
  return `${COURTS_BASE_URL}${config.path}${qs ? `?${qs}` : ""}`;
}

export function buildRecentUrl(category: RecentCategory, offset?: number): string {
  const config = RECENT_CATEGORIES[category];
  if (!config) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: `Invalid recent category "${category}". Expected one of: supreme, lower, ip.`,
      retryable: false
    });
  }
  const params = new URLSearchParams();
  if (config.courtCaseType) {
    params.set("courtCaseType", config.courtCaseType);
  }
  params.set("filter[recent]", "1");
  if (config.view) {
    params.set("view", config.view);
  }
  if (offset !== undefined && offset > 0) {
    params.set("offset", String(offset));
  }
  return `${COURTS_BASE_URL}${config.path}?${params.toString()}`;
}

export function buildDetailUrl(id: string, detailType: DetailType): string {
  return `${HANREI_BASE_URL}/${id}/detail${detailType}/index.html`;
}

export interface ParsedCaseKey {
  id: string;
  detailType: DetailType;
  caseKey: string;
  explicitType: boolean;
  wantsMarkdown: boolean;
}

export function parseDetailTypeParam(
  rawDetailType?: string | null,
  rawType?: string | null
): DetailType | undefined {
  if (rawDetailType !== undefined && rawDetailType !== null && rawDetailType !== "") {
    const n = Number(rawDetailType);
    if (Number.isInteger(n) && n >= 2 && n <= 8) {
      return n as DetailType;
    }
    throw new HanreiError(400, {
      code: "invalid_case_key",
      message: `Invalid detailType "${rawDetailType}". Expected an integer from 2 to 8.`,
      retryable: false
    });
  }
  if (rawType !== undefined && rawType !== null && rawType !== "") {
    const mapped = TYPE_TO_DETAIL_TYPE[rawType.trim().toLowerCase()];
    if (mapped) return mapped;
    throw new HanreiError(400, {
      code: "invalid_case_key",
      message: `Invalid type "${rawType}". Expected one of: supreme, high, lower, admin, labor, ip, ip_high.`,
      retryable: false
    });
  }
  return undefined;
}

export function parseCaseKey(
  rawKey: string,
  overrideDetailType?: DetailType
): ParsedCaseKey {
  let key = rawKey.trim();
  let wantsMarkdown = false;
  if (key.endsWith(".md")) {
    wantsMarkdown = true;
    key = key.slice(0, -3);
  }

  // Match "2-89597" or "detail2-89597"
  const compositeMatch = key.match(/^(?:detail)?([2-8])-(\d{1,12})$/i);
  if (compositeMatch) {
    const detailType = (overrideDetailType ?? Number(compositeMatch[1])) as DetailType;
    const id = compositeMatch[2];
    return {
      id,
      detailType,
      caseKey: `${detailType}-${id}`,
      explicitType: true,
      wantsMarkdown
    };
  }

  // Match bare numeric ID "89597"
  if (/^\d{1,12}$/.test(key)) {
    const detailType: DetailType = overrideDetailType ?? 2;
    return {
      id: key,
      detailType,
      caseKey: `${detailType}-${key}`,
      explicitType: overrideDetailType !== undefined,
      wantsMarkdown
    };
  }

  throw new HanreiError(400, {
    code: "invalid_case_key",
    message: `Invalid case key "${rawKey}". Expected "<detailType>-<id>" (e.g. "2-89597") or numeric ID (e.g. "89597").`,
    retryable: false,
    hint: "Use the caseKey field returned by /v1/search or /v1/recent."
  });
}
