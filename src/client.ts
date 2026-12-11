import {
  buildDetailUrl,
  buildRecentUrl,
  buildSearchUrl,
  parseCaseKey
} from "./era.js";
import { parseDetailHtml, parseSearchHtml } from "./parser.js";
import {
  CaseDetail,
  DetailType,
  HanreiError,
  RecentCategory,
  SearchQuery,
  SearchResult
} from "./types.js";

export const USER_AGENT = "hanrei.2-38.com/1.0";
export const SEARCH_S_MAXAGE = 3600;
export const DETAIL_S_MAXAGE = 86400;

export interface FetchClientOptions {
  fetchFn?: typeof fetch;
  waitUntil?: (promise: Promise<unknown>) => void;
  disableEdgeCache?: boolean;
}

export interface ClientMeta {
  cacheStatus: "HIT" | "MISS";
}

function getEdgeCache(): Cache | null {
  const g = globalThis as unknown as { caches?: { default?: Cache } };
  return g.caches?.default ?? null;
}

function makeCacheKey(upstreamUrl: string): Request {
  return new Request(
    `https://cache.hanrei.2-38.com/upstream?url=${encodeURIComponent(upstreamUrl)}`,
    { method: "GET" }
  );
}

async function fetchUpstreamHtml(
  url: string,
  sMaxAge: number,
  options: FetchClientOptions = {}
): Promise<{ status: number; html: string; cacheStatus: "HIT" | "MISS" }> {
  const cache = options.disableEdgeCache ? null : getEdgeCache();
  const cacheKey = cache ? makeCacheKey(url) : null;

  if (cache && cacheKey) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        return {
          status: cached.status,
          html: await cached.text(),
          cacheStatus: "HIT"
        };
      }
    } catch {
      // Ignore cache read failures in non-Workers environments
    }
  }

  const doFetch = options.fetchFn ?? fetch;
  let res: Response;
  try {
    res = await doFetch(url, {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ja,en;q=0.5"
      }
    });
  } catch (err) {
    throw new HanreiError(502, {
      code: "upstream_error",
      message: `Failed to reach courts.go.jp: ${err instanceof Error ? err.message : String(err)}`,
      retryable: true
    });
  }

  if (res.status === 404) {
    return { status: 404, html: "", cacheStatus: "MISS" };
  }

  if (!res.ok) {
    throw new HanreiError(502, {
      code: "upstream_error",
      message: `Upstream courts.go.jp returned HTTP ${res.status}.`,
      retryable: res.status >= 500 || res.status === 429
    });
  }

  const html = await res.text();

  if (cache && cacheKey) {
    const cacheable = new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": `public, max-age=${sMaxAge}, s-maxage=${sMaxAge}`
      }
    });
    const putPromise = cache.put(cacheKey, cacheable).catch(() => undefined);
    if (options.waitUntil) {
      options.waitUntil(putPromise);
    } else {
      await putPromise;
    }
  }

  return { status: 200, html, cacheStatus: "MISS" };
}

export async function searchCases(
  query: SearchQuery,
  options: FetchClientOptions = {}
): Promise<{ data: SearchResult; meta: ClientMeta }> {
  const hasCriterion = Boolean(
    query.q?.trim() ||
      query.q2?.trim() ||
      query.yearFrom !== undefined ||
      query.yearTo !== undefined ||
      query.jikenNumber?.trim()
  );

  if (!hasCriterion) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: "At least one search parameter (q, q2, yearFrom, yearTo, or jikenNumber) is required.",
      retryable: false,
      hint: "Provide q=<keyword> or use GET /v1/recent for recently published cases."
    });
  }

  const offset = query.offset ?? 0;
  const limit = query.limit ?? 30;
  if (!Number.isInteger(offset) || offset < 0) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: "offset must be a non-negative integer.",
      retryable: false
    });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: "limit must be an integer between 1 and 30.",
      retryable: false
    });
  }

  const url = buildSearchUrl(query);
  const { html, cacheStatus } = await fetchUpstreamHtml(url, SEARCH_S_MAXAGE, options);
  const data = parseSearchHtml(html, url, offset, limit);
  return { data, meta: { cacheStatus } };
}

export async function getRecentCases(
  category: RecentCategory = "supreme",
  limit = 30,
  offset = 0,
  options: FetchClientOptions = {}
): Promise<{ data: SearchResult; meta: ClientMeta }> {
  if (!Number.isInteger(offset) || offset < 0) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: "offset must be a non-negative integer.",
      retryable: false
    });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: "limit must be an integer between 1 and 30.",
      retryable: false
    });
  }

  const url = buildRecentUrl(category, offset);
  const { html, cacheStatus } = await fetchUpstreamHtml(url, SEARCH_S_MAXAGE, options);
  const data = parseSearchHtml(html, url, offset, limit);
  return { data, meta: { cacheStatus } };
}

export async function getCaseDetail(
  rawKey: string,
  overrideDetailType?: DetailType,
  options: FetchClientOptions = {}
): Promise<{ data: CaseDetail; meta: ClientMeta; wantsMarkdown: boolean }> {
  const parsed = parseCaseKey(rawKey, overrideDetailType);
  const candidates: DetailType[] = parsed.explicitType
    ? [parsed.detailType]
    : [2, 3, 4, 5, 6, 7, 8];

  for (const candidateType of candidates) {
    const url = buildDetailUrl(parsed.id, candidateType);
    const { status, html, cacheStatus } = await fetchUpstreamHtml(
      url,
      DETAIL_S_MAXAGE,
      options
    );
    if (status === 404) {
      continue;
    }
    const detail = parseDetailHtml(html, parsed.id, candidateType, url);
    return {
      data: detail,
      meta: { cacheStatus },
      wantsMarkdown: parsed.wantsMarkdown
    };
  }

  throw new HanreiError(404, {
    code: "case_not_found",
    message: `Case "${rawKey}" was not found on courts.go.jp.`,
    retryable: false,
    hint: "Verify the caseKey from search results (e.g. 2-89597)."
  });
}
