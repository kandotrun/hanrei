import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  DETAIL_S_MAXAGE,
  FetchClientOptions,
  getCaseDetail,
  getRecentCases,
  SEARCH_S_MAXAGE,
  searchCases
} from "./client.js";
import { API_DIRECTORY_JSON, renderDocsHtml } from "./docs.js";
import {
  COURTS_BASE_URL,
  isRecentCategory,
  isSearchCategory,
  normalizeMatchMode,
  normalizeSortMode,
  parseDetailTypeParam
} from "./era.js";
import { handleMcpPost, MCP_TOOLS } from "./mcp.js";
import { renderCaseMarkdown } from "./parser.js";
import {
  SKILL_EXTENSION_ID,
  SKILL_FRONTMATTER,
  SKILL_MD,
  SKILL_NAME,
  SKILL_URI,
  SKILL_URL
} from "./skill.js";
import { HanreiError, RecentCategory, SearchCategory } from "./types.js";

const SKILL_CACHE_CONTROL = "public, max-age=3600, s-maxage=86400";

export const WELL_KNOWN_MCP_JSON = {
  name: SKILL_NAME,
  description: SKILL_FRONTMATTER.description,
  endpoint: "https://hanrei.2-38.com/mcp",
  transport: "streamable-http",
  auth: "none",
  readOnly: true,
  extensions: [SKILL_EXTENSION_ID],
  skills: [
    {
      name: SKILL_NAME,
      uri: SKILL_URI,
      url: SKILL_URL
    }
  ],
  repository: "https://github.com/kandotrun/hanrei",
  tools: MCP_TOOLS.map((tool) => tool.name)
};

export interface AppOptions {
  fetchFn?: typeof fetch;
  disableEdgeCache?: boolean;
}

function parseOptionalIntQuery(
  raw: string | undefined,
  name: string
): number | undefined {
  if (raw === undefined || raw === "") return undefined;
  if (!/^-?\d+$/.test(raw.trim())) {
    throw new HanreiError(400, {
      code: "invalid_request",
      message: `Query parameter "${name}" must be an integer.`,
      retryable: false
    });
  }
  return Number.parseInt(raw.trim(), 10);
}

interface WaitUntilTarget {
  waitUntil(promise: Promise<unknown>): void;
}

function getClientOptions(
  appOptions: AppOptions,
  executionCtx?: WaitUntilTarget
): FetchClientOptions {
  return {
    fetchFn: appOptions.fetchFn,
    disableEdgeCache: appOptions.disableEdgeCache,
    waitUntil: executionCtx ? (p) => executionCtx.waitUntil(p) : undefined
  };
}

function safeExecutionCtx(c: { executionCtx: WaitUntilTarget }): WaitUntilTarget | undefined {
  try {
    return c.executionCtx;
  } catch {
    return undefined;
  }
}

export function createApp(appOptions: AppOptions = {}) {
  const app = new Hono();

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "HEAD", "OPTIONS", "DELETE"],
      allowHeaders: ["Content-Type", "Accept", "Mcp-Session-Id", "MCP-Protocol-Version"],
      exposeHeaders: ["Mcp-Session-Id", "MCP-Protocol-Version", "X-Cache"]
    })
  );

  app.onError((err, c) => {
    if (err instanceof HanreiError) {
      return c.json(err.toJSON(), err.status as 400 | 404 | 422 | 502);
    }
    return c.json(
      {
        code: "upstream_error",
        message: err instanceof Error ? err.message : "Internal server error",
        retryable: true
      },
      500
    );
  });

  app.get("/", (c) => {
    const accept = c.req.header("Accept") ?? "";
    if (accept.includes("application/json") && !accept.includes("text/html")) {
      return c.json(API_DIRECTORY_JSON, 200, {
        "Cache-Control": "public, max-age=300, s-maxage=3600"
      });
    }
    return c.html(renderDocsHtml(), 200, {
      "Cache-Control": "public, max-age=300, s-maxage=3600"
    });
  });

  app.get("/health", (c) => {
    return c.json({
      ok: true,
      service: "hanrei.2-38.com",
      upstream: `${COURTS_BASE_URL}/hanrei/`
    });
  });

  const serveSkillMd = (c: { text: (text: string, status: 200, headers: Record<string, string>) => Response }) =>
    c.text(SKILL_MD, 200, {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": SKILL_CACHE_CONTROL
    });

  app.get("/skill.md", serveSkillMd);
  app.get("/SKILL.md", serveSkillMd);

  app.get("/.well-known/mcp.json", (c) => {
    return c.json(WELL_KNOWN_MCP_JSON, 200, {
      "Cache-Control": SKILL_CACHE_CONTROL
    });
  });

  app.get("/v1/search", async (c) => {
    const rawCat = c.req.query("category") ?? "all";
    if (!isSearchCategory(rawCat)) {
      throw new HanreiError(400, {
        code: "invalid_request",
        message: `Invalid category "${rawCat}". Expected one of: all, supreme, high, lower, admin, labor, ip.`,
        retryable: false
      });
    }

    const offset = parseOptionalIntQuery(c.req.query("offset"), "offset") ?? 0;
    const limit = parseOptionalIntQuery(c.req.query("limit"), "limit") ?? 30;
    const yearFrom = parseOptionalIntQuery(c.req.query("yearFrom"), "yearFrom");
    const yearTo = parseOptionalIntQuery(c.req.query("yearTo"), "yearTo");
    const sort = normalizeSortMode(c.req.query("sort"));
    const matchMode = normalizeMatchMode(c.req.query("match"));

    const { data, meta } = await searchCases(
      {
        q: c.req.query("q"),
        q2: c.req.query("q2"),
        matchMode,
        category: rawCat as SearchCategory,
        yearFrom,
        yearTo,
        offset,
        limit,
        sort,
        jikenGengo: c.req.query("jikenGengo"),
        jikenYear: c.req.query("jikenYear"),
        jikenCode: c.req.query("jikenCode"),
        jikenNumber: c.req.query("jikenNumber")
      },
      getClientOptions(appOptions, safeExecutionCtx(c))
    );

    return c.json(data, 200, {
      "Cache-Control": `public, max-age=300, s-maxage=${SEARCH_S_MAXAGE}`,
      "X-Cache": meta.cacheStatus
    });
  });

  app.get("/v1/recent", async (c) => {
    const rawCat = c.req.query("category") ?? "supreme";
    if (!isRecentCategory(rawCat)) {
      throw new HanreiError(400, {
        code: "invalid_request",
        message: `Invalid category "${rawCat}". Expected one of: supreme, lower, ip.`,
        retryable: false
      });
    }

    const offset = parseOptionalIntQuery(c.req.query("offset"), "offset") ?? 0;
    const limit = parseOptionalIntQuery(c.req.query("limit"), "limit") ?? 30;

    const { data, meta } = await getRecentCases(
      rawCat as RecentCategory,
      limit,
      offset,
      getClientOptions(appOptions, safeExecutionCtx(c))
    );

    return c.json(data, 200, {
      "Cache-Control": `public, max-age=300, s-maxage=${SEARCH_S_MAXAGE}`,
      "X-Cache": meta.cacheStatus
    });
  });

  app.get("/v1/cases/:key", async (c) => {
    const rawKey = c.req.param("key");
    const overrideDetailType = parseDetailTypeParam(
      c.req.query("detailType") ?? c.req.query("detail"),
      c.req.query("type")
    );

    const { data, meta, wantsMarkdown } = await getCaseDetail(
      rawKey,
      overrideDetailType,
      getClientOptions(appOptions, safeExecutionCtx(c))
    );

    const accept = c.req.header("Accept") ?? "";
    const asMarkdown =
      wantsMarkdown ||
      c.req.query("format") === "markdown" ||
      accept.includes("text/markdown");

    if (asMarkdown) {
      return c.text(renderCaseMarkdown(data), 200, {
        "Content-Type": "text/markdown; charset=utf-8",
        "Cache-Control": `public, max-age=3600, s-maxage=${DETAIL_S_MAXAGE}`,
        "X-Cache": meta.cacheStatus
      });
    }

    return c.json(data, 200, {
      "Cache-Control": `public, max-age=3600, s-maxage=${DETAIL_S_MAXAGE}`,
      "X-Cache": meta.cacheStatus
    });
  });

  app.post("/mcp", async (c) => {
    return handleMcpPost(c, getClientOptions(appOptions, safeExecutionCtx(c)));
  });

  app.get("/mcp", (c) => {
    return c.json(
      {
        error: "Use POST /mcp with JSON-RPC 2.0 (Streamable HTTP MCP).",
        endpoint: "https://hanrei.2-38.com/mcp"
      },
      405,
      { Allow: "POST, OPTIONS, DELETE" }
    );
  });

  app.delete("/mcp", () => new Response(null, { status: 204 }));

  app.notFound((c) => {
    return c.json(
      {
        code: "not_found",
        message: `Route not found: ${c.req.method} ${c.req.path}`
      },
      404
    );
  });

  return app;
}

const app = createApp();

export default app;
