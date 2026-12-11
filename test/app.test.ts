import { describe, expect, it } from "vitest";
import { createApp } from "../src/index.js";
import {
  DETAIL2_HTML,
  DETAIL8_HTML,
  SEARCH_IP_RECENT_HTML,
  SEARCH_SUPREME_HTML,
  SEARCH_TOO_MANY_HTML
} from "./fixtures.js";

function createMockFetch() {
  const calls: Array<{ url: string; userAgent: string | null }> = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init?.headers);
    calls.push({ url, userAgent: headers.get("User-Agent") });

    if (url.includes("/hanrei/89597/detail2/index.html")) {
      return new Response(DETAIL2_HTML, { status: 200 });
    }
    if (url.includes("/hanrei/97608/detail8/index.html")) {
      return new Response(DETAIL8_HTML, { status: 200 });
    }
    if (url.includes("/hanrei/99999999/")) {
      return new Response("Not Found", { status: 404 });
    }
    if (url.includes("query1=%E6%B0%91%E6%B3%95")) {
      return new Response(SEARCH_TOO_MANY_HTML, { status: 200 });
    }
    if (url.includes("/hanrei/search7/index.html")) {
      return new Response(SEARCH_IP_RECENT_HTML, { status: 200 });
    }
    if (url.includes("/hanrei/search2/index.html") || url.includes("/hanrei/search1/index.html")) {
      return new Response(SEARCH_SUPREME_HTML, { status: 200 });
    }
    return new Response("Not Found", { status: 404 });
  };

  return { fetchFn, calls };
}

describe("REST API endpoints", () => {
  it("serves HTML docs on GET / and JSON directory when Accept: application/json", async () => {
    const { fetchFn } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const htmlRes = await app.request("/");
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("Content-Type")).toContain("text/html");
    const html = await htmlRes.text();
    expect(html).toContain("https://hanrei.2-38.com/mcp");
    expect(html).toContain("orca bot tools add https://hanrei.2-38.com/mcp");

    const jsonRes = await app.request("/", {
      headers: { Accept: "application/json" }
    });
    expect(jsonRes.status).toBe(200);
    const dir = (await jsonRes.json()) as { service: string; mcp: { endpoint: string } };
    expect(dir.service).toBe("hanrei.2-38.com");
    expect(dir.mcp.endpoint).toBe("https://hanrei.2-38.com/mcp");
  });

  it("returns health check and open CORS headers", async () => {
    const { fetchFn } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const healthRes = await app.request("/health");
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({
      ok: true,
      service: "hanrei.2-38.com",
      upstream: "https://www.courts.go.jp/hanrei/"
    });

    const optRes = await app.request("/mcp", {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type, MCP-Protocol-Version"
      }
    });
    expect(optRes.status).toBe(204);
    expect(optRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("searches cases with polite User-Agent and Gregorian->Era mapping", async () => {
    const { fetchFn, calls } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const res = await app.request(
      "/v1/search?q=%E8%91%97%E4%BD%9C%E6%A8%A9%E4%BE%B5%E5%AE%B3&category=supreme&yearFrom=2020&yearTo=2026&limit=1"
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");

    const body = (await res.json()) as {
      totalCount: number;
      count: number;
      cases: Array<{ caseKey: string }>;
    };
    expect(body.totalCount).toBe(11);
    expect(body.count).toBe(1);
    expect(body.cases[0].caseKey).toBe("2-89597");

    expect(calls).toHaveLength(1);
    expect(calls[0].userAgent).toBe("hanrei.2-38.com/1.0");
    expect(calls[0].url).toContain("filter%5BjudgeDateMode%5D=2");
    expect(calls[0].url).toContain("filter%5BjudgeYearFrom%5D=2");
  });

  it("returns 422 too_many_results on broad queries exceeding 2,000 hits", async () => {
    const { fetchFn } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const res = await app.request("/v1/search?q=%E6%B0%91%E6%B3%95&category=supreme");
    expect(res.status).toBe(422);
    const body = (await res.json()) as {
      code: string;
      totalCount: number;
      retryable: boolean;
      hint: string;
    };
    expect(body.code).toBe("too_many_results");
    expect(body.totalCount).toBe(2486);
    expect(body.retryable).toBe(false);
    expect(body.hint).toBeTruthy();
  });

  it("returns 400 when /v1/search has no query criteria", async () => {
    const { fetchFn } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const res = await app.request("/v1/search");
    expect(res.status).toBe(400);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe("invalid_request");
  });

  it("fetches recent cases for supreme and ip", async () => {
    const { fetchFn } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const res = await app.request("/v1/recent?category=ip&limit=5");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      totalCount: number;
      cases: Array<{ caseKey: string }>;
    };
    expect(body.totalCount).toBe(54);
    expect(body.cases[0].caseKey).toBe("8-97608");
  });

  it("fetches case detail as JSON or Markdown in 1 upstream request", async () => {
    const { fetchFn, calls } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const jsonRes = await app.request("/v1/cases/2-89597");
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers.get("Cache-Control")).toContain("s-maxage=86400");
    const detail = (await jsonRes.json()) as { caseKey: string; holdings: string };
    expect(detail.caseKey).toBe("2-89597");
    expect(detail.holdings).toContain("氏名表示権侵害");
    expect(calls).toHaveLength(1);

    const mdDotRes = await app.request("/v1/cases/2-89597.md");
    expect(mdDotRes.status).toBe(200);
    expect(mdDotRes.headers.get("Content-Type")).toContain("text/markdown");
    expect(await mdDotRes.text()).toContain("## 裁判要旨");

    const mdAcceptRes = await app.request("/v1/cases/8-97608", {
      headers: { Accept: "text/markdown" }
    });
    expect(mdAcceptRes.status).toBe(200);
    expect(await mdAcceptRes.text()).toContain("**権利種別**: 特許権");

    const notFoundRes = await app.request("/v1/cases/2-99999999");
    expect(notFoundRes.status).toBe(404);
  });
});

describe("Streamable HTTP MCP endpoint (/mcp)", () => {
  it("handles initialize, notifications/initialized, ping, and tools/list", async () => {
    const { fetchFn } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const initRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18" }
      })
    });
    expect(initRes.status).toBe(200);
    expect(initRes.headers.get("MCP-Protocol-Version")).toBe("2025-06-18");
    const initJson = (await initRes.json()) as {
      result: { protocolVersion: string; serverInfo: { name: string } };
    };
    expect(initJson.result.protocolVersion).toBe("2025-06-18");
    expect(initJson.result.serverInfo.name).toBe("hanrei.2-38.com");

    const notifRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/initialized"
      })
    });
    expect(notifRes.status).toBe(202);

    const pingRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" })
    });
    expect(pingRes.status).toBe(200);
    expect(await pingRes.json()).toEqual({ jsonrpc: "2.0", id: 2, result: {} });

    const listRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" })
    });
    const listJson = (await listRes.json()) as {
      result: { tools: Array<{ name: string; annotations: { readOnlyHint: boolean } }> };
    };
    expect(listJson.result.tools.map((t) => t.name)).toEqual([
      "search_cases",
      "get_recent_cases",
      "get_case_detail"
    ]);
    for (const tool of listJson.result.tools) {
      expect(tool.annotations.readOnlyHint).toBe(true);
    }
  });

  it("executes search_cases, get_recent_cases, get_case_detail, and returns helpful hint on >2000 results", async () => {
    const { fetchFn } = createMockFetch();
    const app = createApp({ fetchFn, disableEdgeCache: true });

    const searchRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 10,
        method: "tools/call",
        params: {
          name: "search_cases",
          arguments: { query: "著作権侵害", category: "supreme", limit: 2 }
        }
      })
    });
    const searchJson = (await searchRes.json()) as {
      result: { content: Array<{ text: string }>; isError?: boolean };
    };
    expect(searchJson.result.isError).toBeUndefined();
    expect(searchJson.result.content[0].text).toContain("caseKey: 2-89597");

    const recentRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 11,
        method: "tools/call",
        params: {
          name: "get_recent_cases",
          arguments: { category: "ip", limit: 5 }
        }
      })
    });
    const recentJson = (await recentRes.json()) as {
      result: { content: Array<{ text: string }> };
    };
    expect(recentJson.result.content[0].text).toContain("8-97608");

    const detailRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 12,
        method: "tools/call",
        params: {
          name: "get_case_detail",
          arguments: { case_key: "2-89597", format: "json" }
        }
      })
    });
    const detailJson = (await detailRes.json()) as {
      result: { content: Array<{ text: string }> };
    };
    const parsedDetail = JSON.parse(detailJson.result.content[0].text) as {
      caseNumber: string;
      referencedLaws: string;
    };
    expect(parsedDetail.caseNumber).toBe("平成30(受)1412");
    expect(parsedDetail.referencedLaws).toContain("著作権法19条1項");

    const tooManyRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 13,
        method: "tools/call",
        params: {
          name: "search_cases",
          arguments: { query: "民法", category: "supreme" }
        }
      })
    });
    const tooManyJson = (await tooManyRes.json()) as {
      result: { content: Array<{ text: string }>; isError?: boolean };
    };
    expect(tooManyJson.result.isError).toBe(true);
    expect(tooManyJson.result.content[0].text).toContain("too_many_results");
    expect(tooManyJson.result.content[0].text).toContain("2486");
  });
});
