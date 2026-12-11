export const SKILL_NAME = "hanrei-mcp";
export const SKILL_URI = "skill://hanrei-mcp/SKILL.md";
export const SKILL_URL = "https://hanrei.2-38.com/skill.md";
export const SKILL_MIME_TYPE = "text/markdown";
export const SKILL_EXTENSION_ID = "io.modelcontextprotocol/skills";
export const SKILL_TTL_MS = 3600000;
export const SKILL_CACHE_SCOPE = "public" as const;

export const SKILL_MD = `---
name: hanrei-mcp
description: Search and inspect official Japanese court precedents (courts.go.jp/hanrei/) via the hanrei.2-38.com read-only MCP server, and cross-reference cited statutes with hourei.2-38.com.
license: MIT
metadata:
  version: "1.0.0"
  author: "Kan Ninomiya / kandotrun"
---

# hanrei-mcp — Japanese Court Precedent Research

Use the read-only \`hanrei\` MCP server to search and inspect official Japanese Supreme Court, High Court, Lower Court, Administrative, Labor, and Intellectual Property decisions published on \`courts.go.jp/hanrei/\`.

- **MCP Endpoint**: \`https://hanrei.2-38.com/mcp\` (Streamable HTTP, no auth, read-only, SEP-2640 \`io.modelcontextprotocol/skills\`)
- **Skill Markdown**: \`https://hanrei.2-38.com/skill.md\` (\`skill://hanrei-mcp/SKILL.md\`)
- **Discovery Metadata**: \`https://hanrei.2-38.com/.well-known/mcp.json\`

## Recommended Workflow

1. **Discover candidate cases (\`search_cases\` / \`get_recent_cases\`)**:
   - Call \`search_cases\` with a focused \`query\` (e.g. \`"著作権侵害"\`, \`"著作権 プログラム"\`, \`"発信者情報開示"\`).
   - Multi-word \`query\` is automatically split into \`query1\` + \`query2\` (**AND**) by default; pass \`match_mode: "or"\` only when you want OR matching.
   - Narrow or paginate using:
     - \`query2\`: explicit extra AND narrowing keyword.
     - \`category\`: \`"all"\` (default), \`"supreme"\` (最高裁), \`"high"\` (高裁), \`"lower"\` (下級裁), \`"admin"\` (行政), \`"labor"\` (労働), or \`"ip"\` (知財).
     - \`year_from\` / \`year_to\`: Gregorian years (automatically converted to 令和/平成/昭和).
     - \`sort\`: \`"newest"\` (default), \`"oldest"\`, or \`"court"\`.
     - \`limit\` (default \`8\`) and \`offset\` for paging.
   - Or call \`get_recent_cases\` (\`category: "supreme" | "lower" | "ip"\`, default \`limit: 8\`) for newly published rulings.

2. **Handle \`too_many_results\` (> 2,000 hits) — narrow keywords BEFORE \`category\`**:
   - \`courts.go.jp\` enforces its 2,000-hit cap on full-text keywords **globally across all courts before applying \`category\` filters**.
   - Changing \`category\` alone will not bypass \`too_many_results\`. Always narrow with \`query2\` (AND keyword) or a more specific multi-word \`query\` first, and optionally add \`year_from\`/\`year_to\`.

3. **Fetch full precedent metadata & holdings (\`get_case_detail\`)**:
   - Pass the exact \`case_key\` returned by search/recent results (e.g. \`"2-89597"\` for Supreme Court or \`"8-97608"\` for IP High Court) to \`get_case_detail(case_key)\` (\`format: "markdown"\` default, or \`"json"\`).
   - Returns \`判示事項\` (holdings), \`裁判要旨\` (summary), \`参照法条\` (referenced statutes), lower-court history, and the official full-text PDF URL (\`https://www.courts.go.jp/assets/hanrei/hanrei-pdf-{id}.pdf\`).

4. **Cross-reference cited statutes with \`hourei.2-38.com\`**:
   - When \`参照法条\` cites specific statutory provisions (e.g. \`民法709条\`, \`著作権法19条1項\`), pair \`hanrei\` with \`hourei.2-38.com\` (\`https://hourei.2-38.com\`) to inspect the exact current statutory text before answering legal questions.

## Citation Guidelines

- Always cite the **事件番号** (case number), **裁判年月日** (judgment date), **裁判所・法廷** (court), and official \`courts.go.jp\` detail or PDF link.
- Attribute the source as: 出典: 裁判所ウェブサイト (\`courts.go.jp\`).
`;

export interface SkillFrontmatter {
  name: string;
  description: string;
  license?: string;
  metadata?: Record<string, string>;
  [key: string]: unknown;
}

export interface SkillResourceRef {
  uri: string;
  digest: string;
  size: number;
}

export interface SkillEntry {
  uri: string;
  frontmatter: SkillFrontmatter;
  resources: SkillResourceRef[];
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseSkillFrontmatter(markdown: string): SkillFrontmatter {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    throw new Error("SKILL.md is missing YAML frontmatter");
  }

  const result: Record<string, unknown> = {};
  let currentMapKey: string | null = null;
  let currentMap: Record<string, string> | null = null;

  for (const rawLine of match[1].split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trimStart().startsWith("#")) {
      continue;
    }

    const nestedMatch = rawLine.match(/^[ \t]+([A-Za-z0-9_-]+):\s*(.*)$/);
    if (nestedMatch && currentMapKey && currentMap) {
      currentMap[nestedMatch[1]] = unquoteYamlScalar(nestedMatch[2]);
      continue;
    }

    currentMapKey = null;
    currentMap = null;

    const topMatch = rawLine.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!topMatch) continue;

    const key = topMatch[1];
    const value = topMatch[2].trim();
    if (value === "") {
      currentMapKey = key;
      currentMap = {};
      result[key] = currentMap;
    } else {
      result[key] = unquoteYamlScalar(value);
    }
  }

  return result as SkillFrontmatter;
}

export const SKILL_FRONTMATTER: SkillFrontmatter = parseSkillFrontmatter(SKILL_MD);

let cachedSkillEntryPromise: Promise<SkillEntry> | null = null;

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const digestBuffer = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function getSkillEntry(): Promise<SkillEntry> {
  if (!cachedSkillEntryPromise) {
    cachedSkillEntryPromise = (async () => {
      const bytes = new TextEncoder().encode(SKILL_MD);
      const hex = await computeSha256Hex(bytes);
      return {
        uri: SKILL_URI,
        frontmatter: SKILL_FRONTMATTER,
        resources: [
          {
            uri: SKILL_URI,
            digest: `sha256:${hex}`,
            size: bytes.byteLength
          }
        ]
      };
    })();
  }
  return cachedSkillEntryPromise;
}
