import type { Context } from "hono";
import { FetchClientOptions, getCaseDetail, getRecentCases, searchCases } from "./client.js";
import { isRecentCategory, isSearchCategory, normalizeSortMode } from "./era.js";
import { renderCaseMarkdown, renderSearchMarkdown } from "./parser.js";
import { HanreiError, RecentCategory, SearchCategory } from "./types.js";

export const SUPPORTED_MCP_PROTOCOLS = [
  "2024-11-05",
  "2025-03-26",
  "2025-06-18"
] as const;
export const DEFAULT_MCP_PROTOCOL = "2025-03-26";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "search_cases",
    description:
      "Search official Japanese court cases on courts.go.jp/hanrei/. Returns a compact list with caseKey (e.g. '2-89597'), case number, case name, judgment date, court, and official PDF URL. Pass caseKey to get_case_detail to retrieve 判示事項 (holdings), 裁判要旨 (summary), and 参照法条 (referenced statutes).",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "Primary search keyword(s) (mapped to courts.go.jp query1; space-separated terms act as OR on courts.go.jp)."
        },
        query2: {
          type: "string",
          description:
            "Narrowing keyword(s) (AND filter mapped to courts.go.jp query2). Use this when a query exceeds 2,000 hits."
        },
        category: {
          type: "string",
          enum: ["all", "supreme", "high", "lower", "admin", "labor", "ip"],
          default: "all",
          description:
            "Court database to search: all (統合検索), supreme (最高裁判例), high (高裁判例), lower (下級裁判例), admin (行政事件), labor (労働事件), ip (知的財産)."
        },
        year_from: {
          type: "integer",
          minimum: 1926,
          maximum: 2100,
          description: "Start judgment year in Gregorian calendar (e.g. 2020)."
        },
        year_to: {
          type: "integer",
          minimum: 1926,
          maximum: 2100,
          description: "End judgment year in Gregorian calendar (e.g. 2026)."
        },
        sort: {
          type: "string",
          enum: ["newest", "oldest", "court"],
          default: "newest",
          description: "Result sort order: newest (裁判年月日降順), oldest (昇順), or court (裁判所建制順)."
        },
        offset: {
          type: "integer",
          minimum: 0,
          default: 0,
          description: "Pagination offset (0, 30, 60...)."
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 30,
          default: 15,
          description: "Maximum number of cases to return (1-30, default 15)."
        }
      },
      required: ["query"]
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true
    }
  },
  {
    name: "get_recent_cases",
    description:
      "Get recently published Japanese court decisions from the Supreme Court (supreme), lower courts (lower), or IP courts (ip) on courts.go.jp/hanrei/.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["supreme", "lower", "ip"],
          default: "supreme",
          description: "Recent cases feed: supreme (最高裁判例), lower (下級裁判例), or ip (知財裁判例)."
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 30,
          default: 15,
          description: "Maximum number of cases to return (1-30, default 15)."
        }
      }
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true
    }
  },
  {
    name: "get_case_detail",
    description:
      "Fetch full case metadata, 判示事項 (holdings), 裁判要旨 (summary), 参照法条 (referenced laws), and official full-text PDF URL for a Japanese court case. Prefer passing the exact caseKey (e.g. '2-89597' or '8-97608') from search_cases or get_recent_cases.",
    inputSchema: {
      type: "object",
      properties: {
        case_key: {
          type: "string",
          description:
            "Case key from search results such as '2-89597' or '8-97608', or bare numeric ID such as '89597'."
        },
        format: {
          type: "string",
          enum: ["markdown", "json"],
          default: "markdown",
          description: "Output format: 'markdown' (default, readable) or 'json' (structured object)."
        }
      },
      required: ["case_key"]
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true
    }
  }
];

function jsonRpcResult(id: string | number | null, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown
) {
  return {
    jsonrpc: "2.0",
    id,
    error: data !== undefined ? { code, message, data } : { code, message }
  };
}

function readOptionalInt(value: unknown, name: string): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    return Number.parseInt(value.trim(), 10);
  }
  throw new HanreiError(400, {
    code: "invalid_request",
    message: `Parameter "${name}" must be an integer.`,
    retryable: false
  });
}

async function callMcpTool(
  name: string,
  args: Record<string, unknown>,
  clientOptions: FetchClientOptions
): Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean }> {
  try {
    if (name === "search_cases") {
      const query = typeof args.query === "string" ? args.query.trim() : "";
      const query2 = typeof args.query2 === "string" ? args.query2.trim() : undefined;
      const rawCat = typeof args.category === "string" ? args.category.trim() : "all";
      if (!isSearchCategory(rawCat)) {
        throw new HanreiError(400, {
          code: "invalid_request",
          message: `Invalid category "${rawCat}". Expected one of: all, supreme, high, lower, admin, labor, ip.`,
          retryable: false
        });
      }
      const yearFrom = readOptionalInt(args.year_from, "year_from");
      const yearTo = readOptionalInt(args.year_to, "year_to");
      const offset = readOptionalInt(args.offset, "offset") ?? 0;
      const limit = readOptionalInt(args.limit, "limit") ?? 15;
      const sort =
        typeof args.sort === "string" ? normalizeSortMode(args.sort) : undefined;

      const { data } = await searchCases(
        {
          q: query,
          q2: query2,
          category: rawCat as SearchCategory,
          yearFrom,
          yearTo,
          offset,
          limit,
          sort
        },
        clientOptions
      );

      return {
        content: [
          {
            type: "text",
            text: renderSearchMarkdown(data, `裁判例検索結果 (${rawCat})`)
          }
        ]
      };
    }

    if (name === "get_recent_cases") {
      const rawCat = typeof args.category === "string" ? args.category.trim() : "supreme";
      if (!isRecentCategory(rawCat)) {
        throw new HanreiError(400, {
          code: "invalid_request",
          message: `Invalid category "${rawCat}". Expected one of: supreme, lower, ip.`,
          retryable: false
        });
      }
      const limit = readOptionalInt(args.limit, "limit") ?? 15;
      const { data } = await getRecentCases(
        rawCat as RecentCategory,
        limit,
        0,
        clientOptions
      );

      const labelMap: Record<RecentCategory, string> = {
        supreme: "最近の最高裁判例",
        lower: "最近の下級裁判例",
        ip: "最近の知財裁判例"
      };
      return {
        content: [
          {
            type: "text",
            text: renderSearchMarkdown(data, labelMap[rawCat])
          }
        ]
      };
    }

    if (name === "get_case_detail") {
      const caseKey = typeof args.case_key === "string" ? args.case_key.trim() : "";
      if (!caseKey) {
        throw new HanreiError(400, {
          code: "invalid_case_key",
          message: 'Parameter "case_key" is required (e.g. "2-89597").',
          retryable: false
        });
      }
      const format = args.format === "json" ? "json" : "markdown";
      const { data } = await getCaseDetail(caseKey, undefined, clientOptions);
      const text =
        format === "json"
          ? JSON.stringify(data, null, 2)
          : renderCaseMarkdown(data);
      return {
        content: [{ type: "text", text }]
      };
    }

    return {
      isError: true,
      content: [{ type: "text", text: `Unknown tool: ${name}` }]
    };
  } catch (err) {
    if (err instanceof HanreiError) {
      const lines = [`Error (${err.code}): ${err.message}`];
      if (err.totalCount !== undefined && err.totalCount !== null) {
        lines.push(`Matched total: ${err.totalCount} cases`);
      }
      if (err.hint) {
        lines.push(`Hint: ${err.hint}`);
      }
      return {
        isError: true,
        content: [{ type: "text", text: lines.join("\n") }]
      };
    }
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Internal error: ${err instanceof Error ? err.message : String(err)}`
        }
      ]
    };
  }
}

export async function handleMcpPost(
  c: Context,
  clientOptions: FetchClientOptions
): Promise<Response> {
  let body: JsonRpcRequest;
  try {
    body = (await c.req.json()) as JsonRpcRequest;
  } catch {
    return c.json(jsonRpcError(null, -32700, "Parse error: invalid JSON body"), 400);
  }

  if (!body || typeof body !== "object" || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return c.json(jsonRpcError(body?.id ?? null, -32600, "Invalid Request"), 400);
  }

  const method = body.method;
  const hasId = Object.prototype.hasOwnProperty.call(body, "id") && body.id !== undefined;
  const id = body.id ?? null;

  // Notifications (no id) -> 202 Accepted
  if (!hasId || method === "notifications/initialized" || method.startsWith("notifications/")) {
    return new Response(null, { status: 202 });
  }

  if (method === "initialize") {
    const requestedVersion =
      typeof body.params?.protocolVersion === "string"
        ? body.params.protocolVersion
        : DEFAULT_MCP_PROTOCOL;
    const protocolVersion = (SUPPORTED_MCP_PROTOCOLS as readonly string[]).includes(
      requestedVersion
    )
      ? requestedVersion
      : DEFAULT_MCP_PROTOCOL;

    return c.json(
      jsonRpcResult(id, {
        protocolVersion,
        capabilities: {
          tools: { listChanged: false }
        },
        serverInfo: {
          name: "hanrei.2-38.com",
          version: "1.0.0"
        },
        instructions:
          "Read-only Japanese court precedent search wrapping courts.go.jp/hanrei/. Use search_cases or get_recent_cases first to obtain a caseKey (e.g. '2-89597'), then call get_case_detail for 判示事項, 裁判要旨, 参照法条, and official PDF links. Pair referenced statutes with hourei.2-38.com when looking up statutory text."
      }),
      200,
      { "MCP-Protocol-Version": protocolVersion }
    );
  }

  if (method === "ping") {
    return c.json(jsonRpcResult(id, {}), 200);
  }

  if (method === "tools/list") {
    return c.json(jsonRpcResult(id, { tools: MCP_TOOLS }), 200);
  }

  if (method === "tools/call") {
    const toolName = typeof body.params?.name === "string" ? body.params.name : "";
    const toolArgs =
      body.params?.arguments && typeof body.params.arguments === "object"
        ? (body.params.arguments as Record<string, unknown>)
        : {};

    if (!toolName) {
      return c.json(jsonRpcError(id, -32602, "Invalid params: missing tool name"), 400);
    }

    const result = await callMcpTool(toolName, toolArgs, clientOptions);
    return c.json(jsonRpcResult(id, result), 200);
  }

  return c.json(jsonRpcError(id, -32601, `Method not found: ${method}`), 200);
}
