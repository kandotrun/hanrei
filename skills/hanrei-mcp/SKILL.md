---
name: hanrei-mcp
description: Search and inspect official Japanese court precedents (courts.go.jp/hanrei/) via the hanrei.2-38.com read-only MCP server, and cross-reference cited statutes with hourei.2-38.com.
---

# hanrei-mcp — Japanese Court Precedent Research

Use the `hanrei` MCP server (`https://hanrei.2-38.com/mcp`) to search official Japanese Supreme Court, High Court, Lower Court, Administrative, Labor, and Intellectual Property decisions published on `courts.go.jp/hanrei/`.

## Recommended Workflow

1. **Discover candidate cases**:
   - Call `search_cases` with a focused `query` (e.g. `"著作権侵害"`, `"著作権 プログラム"`, `"発信者情報開示"`).
   - Narrow scope using:
     - Multi-word `query`: automatically split into `query1` + `query2` (AND) by default; pass `match_mode: "or"` if you want OR.
     - `query2`: explicit extra AND narrowing keyword.
     - `category`: `"supreme"` (最高裁), `"high"` (高裁), `"lower"` (下級裁), `"admin"` (行政), `"labor"` (労働), `"ip"` (知財), or `"all"`.
     - `year_from` / `year_to`: Gregorian years (automatically converted to 令和/平成/昭和).
   - Or call `get_recent_cases` (`category: "supreme" | "lower" | "ip"`) for newly published rulings.

2. **Handle `too_many_results` (> 2,000 hits)**:
   - `courts.go.jp` checks the 2,000-hit limit on full-text keywords **globally across all courts before applying category filters**.
   - If `search_cases` returns `too_many_results`, narrow with `query2` (AND keyword) or a more specific keyword first, or add `year_from`/`year_to`.

3. **Fetch full precedent metadata & holdings**:
   - Pass the exact `caseKey` from search results (e.g. `"2-89597"` for Supreme Court or `"8-97608"` for IP High Court) to `get_case_detail`.
   - `get_case_detail` returns `判示事項` (holdings), `裁判要旨` (summary), `参照法条` (referenced statutes), lower-court history, and the official full-text PDF URL (`https://www.courts.go.jp/assets/hanrei/hanrei-pdf-{id}.pdf`).

4. **Cross-reference cited statutes with `hourei.2-38.com`**:
   - When `参照法条` cites specific statutory provisions (e.g. `民法709条`, `著作権法19条1項`), pair this tool with the `hourei` MCP / API (`https://hourei.2-38.com`) to fetch the exact current statutory text before answering legal questions.

## Citation Guidelines

- Always cite the **事件番号** (case number), **裁判年月日** (judgment date), **裁判所・法廷** (court), and official `courts.go.jp` detail or PDF link.
- Attribute the source as: 出典: 裁判所ウェブサイト (`courts.go.jp`).
