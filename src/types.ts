export type SearchCategory =
  | "all"
  | "supreme"
  | "high"
  | "lower"
  | "admin"
  | "labor"
  | "ip";

export type RecentCategory = "supreme" | "lower" | "ip";

export type DetailType = 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type SortMode = "1" | "2" | "3";

export type MatchMode = "and" | "or";

export interface SearchQuery {
  q?: string;
  q2?: string;
  matchMode?: MatchMode;
  category?: SearchCategory;
  yearFrom?: number;
  yearTo?: number;
  offset?: number;
  limit?: number;
  sort?: SortMode;
  jikenGengo?: string;
  jikenYear?: string;
  jikenCode?: string;
  jikenNumber?: string;
}

export interface SearchCaseItem {
  id: string;
  detailType: DetailType;
  caseKey: string;
  category: string;
  caseNumber: string;
  caseName: string;
  date: string;
  court: string;
  decisionType: string;
  summaryLines: string[];
  detailUrl: string;
  pdfUrl: string | null;
}

export interface SearchResult {
  totalCount: number;
  count: number;
  offset: number;
  nextOffset: number | null;
  sourceUrl: string;
  cases: SearchCaseItem[];
}

export interface CaseDetail {
  id: string;
  detailType: DetailType;
  caseKey: string;
  caseNumber: string;
  caseName: string;
  date: string;
  court: string;
  decisionType: string;
  result: string;
  reporter: string;
  lowerCourt: string;
  lowerCaseNumber: string;
  lowerDate: string;
  holdings: string;
  summary: string;
  referencedLaws: string;
  sourceUrl: string;
  pdfUrl: string | null;
  fields: Record<string, string>;
}

export type HanreiErrorCode =
  | "invalid_request"
  | "invalid_case_key"
  | "too_many_results"
  | "case_not_found"
  | "upstream_error";

export interface HanreiErrorPayload {
  code: HanreiErrorCode;
  message: string;
  retryable: boolean;
  totalCount?: number | null;
  hint?: string;
}

export class HanreiError extends Error {
  readonly status: number;
  readonly code: HanreiErrorCode;
  readonly retryable: boolean;
  readonly totalCount?: number | null;
  readonly hint?: string;

  constructor(
    status: number,
    payload: HanreiErrorPayload
  ) {
    super(payload.message);
    this.name = "HanreiError";
    this.status = status;
    this.code = payload.code;
    this.retryable = payload.retryable;
    this.totalCount = payload.totalCount;
    this.hint = payload.hint;
  }

  toJSON(): HanreiErrorPayload {
    const out: HanreiErrorPayload = {
      code: this.code,
      message: this.message,
      retryable: this.retryable
    };
    if (this.totalCount !== undefined) {
      out.totalCount = this.totalCount;
    }
    if (this.hint !== undefined) {
      out.hint = this.hint;
    }
    return out;
  }
}
