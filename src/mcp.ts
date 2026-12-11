import type { Context } from "hono";
import { FetchClientOptions, getCaseDetail, getRecentCases, searchCases } from "./client.js";
import {
  isRecentCategory,
  isSearchCategory,
  normalizeMatchMode,
  normalizeSortMode
} from "./era.js";
import { renderCaseMarkdown, renderSearchMarkdown } from "./parser.js";
import {
  getSkillEntry,
  SKILL_CACHE_SCOPE,
  SKILL_EXTENSION_ID,
  SKILL_FRONTMATTER,
  SKILL_MD,
  SKILL_MIME_TYPE,
  SKILL_NAME,
  SKILL_TTL_MS,
  SKILL_URI
} from "./skill.js";
import { HanreiError, RecentCategory, SearchCategory } from "./types.js";

export const SUPPORTED_MCP_PROTOCOLS = [
  "2024-11-05",
  "2025-03-26",
  "2025-06-18"
] as const;
export const DEFAULT_MCP_PROTOCOL = "2025-03-26";

export const MCP_CAPABILITIES = {
  tools: {},
  resources: {},
  extensions: {
    [SKILL_EXTENSION_ID]: {}
  }
};

export const MCP_INSTRUCTIONS =
  "Read-only Japanese court precedent search (courts.go.jp/hanrei/). See skill://hanrei-mcp/SKILL.md: use multi-word AND keywords/query2 if >2,000 hits, get_case_detail(case_key) for holdings, and pair referenced laws with hourei.2-38.com.";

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
      "Search courts.go.jp cases. Multi-word query splits as AND (query1+query2); set match_mode='or' for OR. Returns case_key.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Keywords (AND by default)"
        },
        query2: {
          type: "string",
          description: "Extra AND keyword (<2,000 cap)"
        },
        match_mode: {
          type: "string",
          enum: ["and", "or"],
          default: "and"
        },
        category: {
          type: "string",
          enum: ["all", "supreme", "high", "lower", "admin", "labor", "ip"],
          default: "all"
        },
        year_from: {
          type: "integer",
          description: "Start year"
        },
        year_to: {
          type: "integer",
          description: "End year"
        },
        sort: {
          type: "string",
          enum: ["newest", "oldest", "court"],
          default: "newest"
        },
        offset: {
          type: "integer"
        },
        limit: {
          type: "integer",
          default: 8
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
    description: "Recent courts.go.jp cases; returns case_key.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["supreme", "lower", "ip"],
          default: "supreme"
        },
        limit: {
          type: "integer",
          default: 8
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
    description: "Get case 判示事項, 裁判要旨, 参照法条 & PDF by case_key.",
    inputSchema: {
      type: "object",
      properties: {
        case_key: {
          type: "string",
          description: "e.g. '2-89597'"
        },
        format: {
          type: "string",
          enum: ["markdown", "json"],
          default: "markdown"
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
      const limit = readOptionalInt(args.limit, "limit") ?? 8;
      const sort =
        typeof args.sort === "string" ? normalizeSortMode(args.sort) : undefined;
      const matchMode =
        args.match_mode === undefined || args.match_mode === null || args.match_mode === ""
          ? "and"
          : typeof args.match_mode === "string"
            ? normalizeMatchMode(args.match_mode)
            : normalizeMatchMode(String(args.match_mode));

      const { data } = await searchCases(
        {
          q: query,
          q2: query2,
          matchMode,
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
      const limit = readOptionalInt(args.limit, "limit") ?? 8;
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
        capabilities: MCP_CAPABILITIES,
        serverInfo: {
          name: "hanrei.2-38.com",
          version: "1.0.0"
        },
        instructions: MCP_INSTRUCTIONS
      }),
      200,
      { "MCP-Protocol-Version": protocolVersion }
    );
  }

  if (method === "server/discover") {
    return c.json(
      jsonRpcResult(id, {
        supportedVersions: [...SUPPORTED_MCP_PROTOCOLS],
        capabilities: MCP_CAPABILITIES,
        instructions: MCP_INSTRUCTIONS,
        ttlMs: SKILL_TTL_MS,
        cacheScope: SKILL_CACHE_SCOPE
      }),
      200
    );
  }

  if (method === "ping") {
    return c.json(jsonRpcResult(id, {}), 200);
  }

  if (method === "skills/list") {
    const skill = await getSkillEntry();
    return c.json(
      jsonRpcResult(id, {
        resultType: "complete",
        skills: [skill],
        ttlMs: SKILL_TTL_MS,
        cacheScope: SKILL_CACHE_SCOPE
      }),
      200
    );
  }

  if (method === "skills/get") {
    const uri = typeof body.params?.uri === "string" ? body.params.uri : "";
    if (uri === SKILL_URI) {
      const skill = await getSkillEntry();
      return c.json(
        jsonRpcResult(id, {
          resultType: "complete",
          skill,
          ttlMs: SKILL_TTL_MS,
          cacheScope: SKILL_CACHE_SCOPE
        }),
        200
      );
    }
    return c.json(
      jsonRpcError(id, -32002, "Skill not found", {
        uri: body.params?.uri ?? ""
      }),
      200
    );
  }

  if (method === "resources/list") {
    return c.json(
      jsonRpcResult(id, {
        resources: [
          {
            uri: SKILL_URI,
            name: SKILL_NAME,
            description: SKILL_FRONTMATTER.description,
            mimeType: SKILL_MIME_TYPE
          }
        ],
        ttlMs: SKILL_TTL_MS,
        cacheScope: SKILL_CACHE_SCOPE
      }),
      200
    );
  }

  if (method === "resources/read") {
    const uri = typeof body.params?.uri === "string" ? body.params.uri : "";
    if (uri === SKILL_URI) {
      return c.json(
        jsonRpcResult(id, {
          contents: [
            {
              uri: SKILL_URI,
              mimeType: SKILL_MIME_TYPE,
              text: SKILL_MD
            }
          ],
          ttlMs: SKILL_TTL_MS,
          cacheScope: SKILL_CACHE_SCOPE
        }),
        200
      );
    }
    return c.json(
      jsonRpcError(id, -32002, "Resource not found", {
        uri: body.params?.uri ?? ""
      }),
      200
    );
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
