# hanrei (`hanrei.2-38.com`)

日本の裁判所公式 裁判例検索（[courts.go.jp/hanrei/](https://www.courts.go.jp/hanrei/)）を、エッジキャッシュ付きの JSON / Markdown REST API および読み取り専用 Streamable HTTP MCP サーバーとして提供する Cloudflare Workers + Hono アプリケーションです。

## 特徴

- **読み取り専用 Streamable HTTP MCP サーバー (`/mcp`)**: 認証不要・ステートレス（JSON-RPC 2.0、`2024-11-05` / `2025-03-26` / `2025-06-18`、公式 Skills over MCP `SEP-2640` / `io.modelcontextprotocol/skills` 対応）
- **エージェント向けスキル・ディスカバリ配信**: `GET /skill.md`（`GET /SKILL.md`）・`GET /.well-known/mcp.json`・`npx skills add kandotrun/hanrei` 対応
- **JSON / Markdown REST API (`/v1/*`)**: 検索・最近の判例・詳細取得（`.md` / `Accept: text/markdown` 対応）
- **西暦 → 和暦自動変換**: `yearFrom` / `yearTo` の西暦年を自動的に `令和` / `平成` / `昭和` のクエリパラメータへ変換
- **2,000件上限のハンドリング**: 裁判所ウェブサイトの 2,000件上限超過時に、ヒット件数と絞り込みヒントを含む構造化 `422` レスポンス（MCP ではガイダンス付きエラー）を返却
- **上流に優しい設計**: 明示的な `User-Agent: hanrei.2-38.com/1.0`、Cloudflare エッジキャッシュ（検索・最新 1時間 / 詳細 24時間）、キャッシュミス時も 1リクエストあたり上流 1回のみ（並列ファンアウトや一括クロールなし）

---

## MCP クライアント設定

エンドポイント: `https://hanrei.2-38.com/mcp`  
ディスカバリ: `https://hanrei.2-38.com/.well-known/mcp.json`  
スキル (Markdown): `https://hanrei.2-38.com/skill.md` (`skill://hanrei-mcp/SKILL.md`)

### AI エージェント用インストールプロンプト

お使いの AI エージェント（Claude Code / Codex / Gemini CLI / Cursor / Orca 等）にそのまま貼り付けて設定できます:

```text
Add the read-only Japanese court precedent MCP server https://hanrei.2-38.com/mcp (Streamable HTTP, no auth) to my MCP configuration, and load its agent skill from https://hanrei.2-38.com/skill.md (or via MCP SEP-2640 skills/list -> skill://hanrei-mcp/SKILL.md). Discovery metadata: https://hanrei.2-38.com/.well-known/mcp.json
```

### Skills over MCP (`SEP-2640`) / Skill CLI

本サーバーは MCP 拡張 `io.modelcontextprotocol/skills`（`SEP-2640`）に対応しており、`initialize` / `server/discover` / `skills/list` / `skills/get` / `resources/list` / `resources/read` 経由で `skill://hanrei-mcp/SKILL.md`（SHA-256 ダイジェスト付き）を自動配信します。ローカルにスキルを追加する場合は `skills` CLI も利用できます:

```bash
npx skills add kandotrun/hanrei
```

### Claude Code

```bash
claude mcp add --transport http hanrei https://hanrei.2-38.com/mcp
```

### Codex CLI

```bash
codex mcp add hanrei --url https://hanrei.2-38.com/mcp
```

### Gemini CLI (`~/.gemini/settings.json`)

```json
{
  "mcpServers": {
    "hanrei": {
      "httpUrl": "https://hanrei.2-38.com/mcp"
    }
  }
}
```

### Orca

```bash
orca bot tools add https://hanrei.2-38.com/mcp
```

### 提供 MCP ツール（すべて `readOnlyHint: true`）

| ツール名 | 概要 |
| --- | --- |
| `search_cases` | キーワード（`query`, `query2`）、裁判所区分（`category`）、西暦年範囲（`year_from`, `year_to`）、ソート、ページングで裁判例を検索 |
| `get_recent_cases` | 最近の最高裁判例（`supreme`）・下級裁判例（`lower`）・知財裁判例（`ip`）を取得 |
| `get_case_detail` | `case_key`（例: `2-89597`, `8-97608`）または数値 ID から判示事項・裁判要旨・参照法条・全文 PDF URL を取得（`markdown` / `json`） |

エージェント向け利用ガイドは [skills/hanrei-mcp/SKILL.md](skills/hanrei-mcp/SKILL.md) に同梱しています。`参照法条` の条文確認には [hourei.2-38.com](https://hourei.2-38.com/) との併用がおすすめです。

---

## REST API

| Method & Path | 概要 |
| --- | --- |
| `GET /` | 日本語ドキュメント HTML（`Accept: application/json` で API ディレクトリ JSON） |
| `GET /v1/search` | 裁判例検索（`q`, `q2`, `category`, `yearFrom`, `yearTo`, `offset`, `limit`, `sort`） |
| `GET /v1/recent` | 最近の裁判例（`category=supreme\|lower\|ip`, `limit`, `offset`） |
| `GET /v1/cases/:key` | 裁判例詳細 JSON（`:key.md` または `Accept: text/markdown` で Markdown） |
| `POST /mcp` | Streamable HTTP MCP エンドポイント（SEP-2640 `io.modelcontextprotocol/skills` 対応） |
| `GET /skill.md` | エージェント向け `SKILL.md`（`GET /SKILL.md` も同一内容を配信） |
| `GET /.well-known/mcp.json` | MCP / Skills ディスカバリメタデータ JSON |
| `GET /health` | ヘルスチェック |

### curl 例

```bash
# 最高裁判例をキーワード・西暦範囲で検索
curl "https://hanrei.2-38.com/v1/search?q=%E8%91%97%E4%BD%9C%E6%A8%A9%E4%BE%B5%E5%AE%B3&category=supreme&yearFrom=2012&yearTo=2026"

# 最近の最高裁判例
curl "https://hanrei.2-38.com/v1/recent?category=supreme&limit=10"

# 裁判例詳細（JSON）
curl "https://hanrei.2-38.com/v1/cases/2-89597"

# 裁判例詳細（Markdown）
curl "https://hanrei.2-38.com/v1/cases/2-89597.md"
```

---

## 開発・テスト

```bash
npm ci
npm run typecheck
npm test
npm run dev
```

`main` ブランチへのプッシュにより Cloudflare Workers Builds が自動で `npm ci` → `npm run typecheck && npm test` → `npx wrangler deploy` を実行します。

---

## 出典・著作権について

- **出典**: 裁判所ウェブサイト（[https://www.courts.go.jp/hanrei/](https://www.courts.go.jp/hanrei/)）
- 裁判所の判決・決定・命令等は、**著作権法第13条**により著作権の目的とならない著作物に該当します。
- `www.courts.go.jp/robots.txt` において `/hanrei/` は許可されています。本プロジェクトはエッジキャッシュの活用および 1 クエリあたり最小限のリクエスト送信により、裁判所ウェブサイトへの負荷を最小限に抑えています。
