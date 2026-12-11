import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/index.js";
import {
  SKILL_EXTENSION_ID,
  SKILL_FRONTMATTER,
  SKILL_MD,
  SKILL_URI
} from "../src/skill.js";

async function postMcp(
  app: ReturnType<typeof createApp>,
  method: string,
  params?: Record<string, unknown>,
  id: number | string = 1
) {
  return app.request("/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      ...(params !== undefined ? { params } : {})
    })
  });
}

describe("Skills over MCP (SEP-2640) and HTTP discovery", () => {
  it("keeps src/skill.ts SKILL_MD byte-for-byte synced with skills/hanrei-mcp/SKILL.md", () => {
    const filePath = resolve(process.cwd(), "skills/hanrei-mcp/SKILL.md");
    const onDisk = readFileSync(filePath, "utf8");
    expect(SKILL_MD).toBe(onDisk);
    expect(Buffer.from(SKILL_MD, "utf8").equals(Buffer.from(onDisk, "utf8"))).toBe(true);

    expect(SKILL_FRONTMATTER).toEqual({
      name: "hanrei-mcp",
      description:
        "Search and inspect official Japanese court precedents (courts.go.jp/hanrei/) via the hanrei.2-38.com read-only MCP server, and cross-reference cited statutes with hourei.2-38.com.",
      license: "MIT",
      metadata: {
        version: "1.0.0",
        author: "Kan Ninomiya / kandotrun"
      }
    });
  });

  it("advertises resources and io.modelcontextprotocol/skills in initialize and server/discover", async () => {
    const app = createApp({ disableEdgeCache: true });

    const initRes = await postMcp(app, "initialize", { protocolVersion: "2025-06-18" }, 1);
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as {
      result: {
        protocolVersion: string;
        capabilities: {
          tools: Record<string, unknown>;
          resources: Record<string, unknown>;
          extensions: Record<string, unknown>;
        };
        instructions: string;
      };
    };

    expect(initJson.result.capabilities).toEqual({
      tools: {},
      resources: {},
      extensions: {
        [SKILL_EXTENSION_ID]: {}
      }
    });
    expect(initJson.result.instructions).not.toContain("\n");
    expect(initJson.result.instructions).toContain(SKILL_URI);
    expect(initJson.result.instructions).toContain("query2");
    expect(initJson.result.instructions).toContain("hourei.2-38.com");

    const discoverRes = await postMcp(app, "server/discover", undefined, 2);
    expect(discoverRes.status).toBe(200);
    const discoverJson = (await discoverRes.json()) as {
      result: {
        supportedVersions: string[];
        capabilities: Record<string, unknown>;
        instructions: string;
        ttlMs: number;
        cacheScope: string;
      };
    };

    expect(discoverJson.result.supportedVersions).toEqual([
      "2024-11-05",
      "2025-03-26",
      "2025-06-18"
    ]);
    expect(discoverJson.result.capabilities).toEqual(initJson.result.capabilities);
    expect(discoverJson.result.instructions).toBe(initJson.result.instructions);
    expect(discoverJson.result.ttlMs).toBe(3600000);
    expect(discoverJson.result.cacheScope).toBe("public");
  });

  it("serves skills/list, skills/get (hit + -32002 miss), resources/list, and resources/read (hit + -32002 miss) with matching SHA-256 & byte size", async () => {
    const app = createApp({ disableEdgeCache: true });

    // skills/list
    const listRes = await postMcp(app, "skills/list", undefined, 10);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      result: {
        resultType: string;
        skills: Array<{
          uri: string;
          frontmatter: Record<string, unknown>;
          resources: Array<{ uri: string; digest: string; size: number }>;
        }>;
        ttlMs: number;
        cacheScope: string;
      };
    };

    expect(listJson.result.resultType).toBe("complete");
    expect(listJson.result.ttlMs).toBe(3600000);
    expect(listJson.result.cacheScope).toBe("public");
    expect(listJson.result.skills).toHaveLength(1);

    const skillEntry = listJson.result.skills[0];
    expect(skillEntry.uri).toBe(SKILL_URI);
    expect(skillEntry.frontmatter).toEqual(SKILL_FRONTMATTER);
    expect(skillEntry.resources).toHaveLength(1);
    expect(skillEntry.resources[0].uri).toBe(SKILL_URI);
    expect(skillEntry.resources[0].digest).toMatch(/^sha256:[0-9a-f]{64}$/);

    // skills/get hit
    const getHitRes = await postMcp(app, "skills/get", { uri: SKILL_URI }, 11);
    expect(getHitRes.status).toBe(200);
    const getHitJson = (await getHitRes.json()) as {
      result: {
        resultType: string;
        skill: typeof skillEntry;
        ttlMs: number;
        cacheScope: string;
      };
    };
    expect(getHitJson.result).toEqual({
      resultType: "complete",
      skill: skillEntry,
      ttlMs: 3600000,
      cacheScope: "public"
    });

    // skills/get miss -> -32002
    const unknownSkillUri = "skill://unknown/SKILL.md";
    const getMissRes = await postMcp(app, "skills/get", { uri: unknownSkillUri }, 12);
    expect(getMissRes.status).toBe(200);
    const getMissJson = (await getMissRes.json()) as {
      error: { code: number; message: string; data: { uri: string } };
    };
    expect(getMissJson.error.code).toBe(-32002);
    expect(getMissJson.error.data).toEqual({ uri: unknownSkillUri });

    // resources/list
    const resListRes = await postMcp(app, "resources/list", undefined, 13);
    expect(resListRes.status).toBe(200);
    const resListJson = (await resListRes.json()) as {
      result: {
        resources: Array<{
          uri: string;
          name: string;
          description: string;
          mimeType: string;
        }>;
        ttlMs: number;
        cacheScope: string;
      };
    };
    expect(resListJson.result).toEqual({
      resources: [
        {
          uri: SKILL_URI,
          name: "hanrei-mcp",
          description: SKILL_FRONTMATTER.description,
          mimeType: "text/markdown"
        }
      ],
      ttlMs: 3600000,
      cacheScope: "public"
    });

    // resources/read hit
    const readHitRes = await postMcp(app, "resources/read", { uri: SKILL_URI }, 14);
    expect(readHitRes.status).toBe(200);
    const readHitJson = (await readHitRes.json()) as {
      result: {
        contents: Array<{ uri: string; mimeType: string; text: string }>;
        ttlMs: number;
        cacheScope: string;
      };
    };
    expect(readHitJson.result.ttlMs).toBe(3600000);
    expect(readHitJson.result.cacheScope).toBe("public");
    expect(readHitJson.result.contents).toEqual([
      {
        uri: SKILL_URI,
        mimeType: "text/markdown",
        text: SKILL_MD
      }
    ]);

    // Verify SHA-256 digest & byte size match actual resources/read bytes
    const readBytes = Buffer.from(readHitJson.result.contents[0].text, "utf8");
    const expectedDigest = `sha256:${createHash("sha256").update(readBytes).digest("hex")}`;
    expect(skillEntry.resources[0].digest).toBe(expectedDigest);
    expect(skillEntry.resources[0].size).toBe(readBytes.byteLength);

    // resources/read miss -> -32002
    const unknownResUri = "skill://missing/SKILL.md";
    const readMissRes = await postMcp(app, "resources/read", { uri: unknownResUri }, 15);
    expect(readMissRes.status).toBe(200);
    const readMissJson = (await readMissRes.json()) as {
      error: { code: number; message: string; data: { uri: string } };
    };
    expect(readMissJson.error.code).toBe(-32002);
    expect(readMissJson.error.data).toEqual({ uri: unknownResUri });
  });

  it("serves GET /skill.md, GET /SKILL.md, and GET /.well-known/mcp.json with exact content and headers", async () => {
    const app = createApp({ disableEdgeCache: true });

    for (const path of ["/skill.md", "/SKILL.md"]) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
      expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=86400");
      expect(await res.text()).toBe(SKILL_MD);
    }

    const wellKnownRes = await app.request("/.well-known/mcp.json");
    expect(wellKnownRes.status).toBe(200);
    expect(wellKnownRes.headers.get("Content-Type")).toContain("application/json");
    expect(wellKnownRes.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=86400");

    const discovery = (await wellKnownRes.json()) as Record<string, unknown>;
    expect(discovery).toEqual({
      name: "hanrei-mcp",
      description: SKILL_FRONTMATTER.description,
      endpoint: "https://hanrei.2-38.com/mcp",
      transport: "streamable-http",
      auth: "none",
      readOnly: true,
      extensions: ["io.modelcontextprotocol/skills"],
      skills: [
        {
          name: "hanrei-mcp",
          uri: "skill://hanrei-mcp/SKILL.md",
          url: "https://hanrei.2-38.com/skill.md"
        }
      ],
      repository: "https://github.com/kandotrun/hanrei",
      tools: ["search_cases", "get_recent_cases", "get_case_detail"]
    });

    const docsRes = await app.request("/");
    expect(docsRes.status).toBe(200);
    const html = await docsRes.text();
    expect(html).toContain("SEP-2640");
    expect(html).toContain("io.modelcontextprotocol/skills");
    expect(html).toContain("/skill.md");
    expect(html).toContain("/.well-known/mcp.json");
    expect(html).toContain("npx skills add kandotrun/hanrei");
  });
});
