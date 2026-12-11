export const API_DIRECTORY_JSON = {
  service: "hanrei.2-38.com",
  description:
    "日本の裁判所公式 裁判例検索 (courts.go.jp/hanrei/) のエッジキャッシュ付き REST API ＆ 読み取り専用 Streamable HTTP MCP サーバー",
  upstream: "https://www.courts.go.jp/hanrei/",
  mcp: {
    endpoint: "https://hanrei.2-38.com/mcp",
    transport: "streamable-http",
    readOnly: true,
    extensions: ["io.modelcontextprotocol/skills"],
    discovery: "https://hanrei.2-38.com/.well-known/mcp.json",
    skills: [
      {
        name: "hanrei-mcp",
        uri: "skill://hanrei-mcp/SKILL.md",
        url: "https://hanrei.2-38.com/skill.md"
      }
    ],
    tools: ["search_cases", "get_recent_cases", "get_case_detail"]
  },
  endpoints: [
    {
      method: "GET",
      path: "/v1/search",
      description:
        "裁判例を検索します (?q=...&q2=...&match=and|or&category=all|supreme|high|lower|admin|labor|ip&yearFrom=2020&yearTo=2026&offset=0&limit=30&sort=1|2|3)"
    },
    {
      method: "GET",
      path: "/v1/recent",
      description: "最近の裁判例一覧を取得します (?category=supreme|lower|ip&limit=30)"
    },
    {
      method: "GET",
      path: "/v1/cases/:key",
      description:
        "裁判例詳細を取得します (例: /v1/cases/2-89597, /v1/cases/2-89597.md, または Accept: text/markdown)"
    },
    {
      method: "POST",
      path: "/mcp",
      description:
        "読み取り専用 Streamable HTTP MCP (JSON-RPC 2.0, SEP-2640 io.modelcontextprotocol/skills 対応) エンドポイント"
    },
    {
      method: "GET",
      path: "/skill.md",
      description: "エージェント向け SKILL.md（/SKILL.md でも配信）"
    },
    {
      method: "GET",
      path: "/.well-known/mcp.json",
      description: "MCP / Skills ディスカバリメタデータ JSON"
    },
    {
      method: "GET",
      path: "/health",
      description: "ヘルスチェック"
    }
  ],
  attribution:
    "出典: 裁判所ウェブサイト (https://www.courts.go.jp/hanrei/)。裁判所の判決・決定等は著作権法第13条により権利の目的とならない著作物です。"
};

export function renderDocsHtml(): string {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>hanrei.2-38.com — 日本の裁判例検索 API &amp; MCP</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #ffffff;
      --fg: #111827;
      --muted: #4b5563;
      --card: #f8fafc;
      --border: #e5e7eb;
      --code-bg: #0f172a;
      --code-fg: #e2e8f0;
      --accent: #2563eb;
      --accent-soft: #eff6ff;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0b0f19;
        --fg: #f3f4f6;
        --muted: #9ca3af;
        --card: #111827;
        --border: #1f2937;
        --code-bg: #020617;
        --code-fg: #e2e8f0;
        --accent: #60a5fa;
        --accent-soft: #172554;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif;
      background: var(--bg);
      color: var(--fg);
      line-height: 1.65;
    }
    main {
      max-width: 880px;
      margin: 0 auto;
      padding: 2.5rem 1.25rem 4rem;
    }
    header { margin-bottom: 2rem; }
    .badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 600;
      padding: 0.2rem 0.6rem;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
      margin-bottom: 0.75rem;
    }
    h1 { font-size: 1.9rem; margin: 0 0 0.5rem; letter-spacing: -0.02em; }
    h2 { font-size: 1.25rem; margin: 2.25rem 0 0.75rem; border-bottom: 1px solid var(--border); padding-bottom: 0.35rem; }
    h3 { font-size: 1rem; margin: 1.25rem 0 0.4rem; }
    p { margin: 0.5rem 0; color: var(--muted); }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1rem 1.2rem;
      margin: 0.9rem 0;
    }
    .code-wrap { position: relative; margin: 0.5rem 0 1rem; }
    pre {
      margin: 0;
      padding: 0.9rem 1rem;
      background: var(--code-bg);
      color: var(--code-fg);
      border-radius: 8px;
      overflow-x: auto;
      font-size: 0.85rem;
      line-height: 1.5;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.88em;
    }
    .copy-btn {
      position: absolute;
      top: 0.45rem;
      right: 0.45rem;
      background: rgba(255,255,255,0.12);
      color: #f8fafc;
      border: 1px solid rgba(255,255,255,0.18);
      border-radius: 6px;
      padding: 0.2rem 0.55rem;
      font-size: 0.72rem;
      cursor: pointer;
    }
    .copy-btn:hover { background: rgba(255,255,255,0.22); }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 0.75rem 0;
      font-size: 0.92rem;
    }
    th, td {
      text-align: left;
      padding: 0.55rem 0.65rem;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    th { font-weight: 600; color: var(--fg); }
    td { color: var(--muted); }
    footer {
      margin-top: 3rem;
      padding-top: 1.25rem;
      border-top: 1px solid var(--border);
      font-size: 0.85rem;
      color: var(--muted);
    }
  </style>
</head>
<body>
  <main>
    <header>
      <span class="badge">Cloudflare Workers · Read-Only MCP &amp; REST API</span>
      <h1>hanrei.2-38.com</h1>
      <p>裁判所公式 <a href="https://www.courts.go.jp/hanrei/" target="_blank" rel="noopener noreferrer">裁判例検索 (courts.go.jp/hanrei/)</a> を、エッジキャッシュ付きの軽量 JSON / Markdown API および読み取り専用 Streamable HTTP MCP サーバーとして提供します。</p>
    </header>

    <section>
      <h2>MCP セットアップ</h2>
      <p>認証不要・ステートレスな Streamable HTTP MCP エンドポイント <code>https://hanrei.2-38.com/mcp</code> を提供しています。提供ツール: <code>search_cases</code> / <code>get_recent_cases</code> / <code>get_case_detail</code>。公式 Skills over MCP (<code>SEP-2640</code> / <code>io.modelcontextprotocol/skills</code>) に対応しています。</p>

      <h3>AI エージェント用インストールプロンプト</h3>
      <p>お使いの AI エージェントにそのまま貼り付けて MCP サーバーとスキルを設定できます。</p>
      <div class="code-wrap">
        <button class="copy-btn" onclick="copyCode(this)">Copy</button>
        <pre><code>Add the read-only Japanese court precedent MCP server https://hanrei.2-38.com/mcp (Streamable HTTP, no auth) to my MCP configuration, and load its agent skill from https://hanrei.2-38.com/skill.md (or via MCP SEP-2640 skills/list -&gt; skill://hanrei-mcp/SKILL.md). Discovery metadata: https://hanrei.2-38.com/.well-known/mcp.json</code></pre>
      </div>

      <h3>Skills over MCP (SEP-2640) &amp; Skill CLI</h3>
      <p>MCP クライアントは <code>skills/list</code> / <code>skills/get</code> / <code>resources/read</code> (<code>skill://hanrei-mcp/SKILL.md</code>) で自動取得できます。直接参照する場合は <a href="/skill.md"><code>GET /skill.md</code></a> および <a href="/.well-known/mcp.json"><code>GET /.well-known/mcp.json</code></a> を利用できます。</p>
      <div class="code-wrap">
        <button class="copy-btn" onclick="copyCode(this)">Copy</button>
        <pre><code>npx skills add kandotrun/hanrei</code></pre>
      </div>

      <h3>Claude Code</h3>
      <div class="code-wrap">
        <button class="copy-btn" onclick="copyCode(this)">Copy</button>
        <pre><code>claude mcp add --transport http hanrei https://hanrei.2-38.com/mcp</code></pre>
      </div>

      <h3>Codex CLI</h3>
      <div class="code-wrap">
        <button class="copy-btn" onclick="copyCode(this)">Copy</button>
        <pre><code>codex mcp add hanrei --url https://hanrei.2-38.com/mcp</code></pre>
      </div>

      <h3>Gemini CLI (<code>~/.gemini/settings.json</code>)</h3>
      <div class="code-wrap">
        <button class="copy-btn" onclick="copyCode(this)">Copy</button>
        <pre><code>{
  "mcpServers": {
    "hanrei": {
      "httpUrl": "https://hanrei.2-38.com/mcp"
    }
  }
}</code></pre>
      </div>

      <h3>Orca</h3>
      <div class="code-wrap">
        <button class="copy-btn" onclick="copyCode(this)">Copy</button>
        <pre><code>orca bot tools add https://hanrei.2-38.com/mcp</code></pre>
      </div>
    </section>

    <section>
      <h2>REST API</h2>
      <table>
        <thead>
          <tr><th>Endpoint</th><th>概要</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><code>GET /v1/search</code></td>
            <td>キーワード・裁判所区分・西暦年範囲で検索 (<code>q</code>, <code>q2</code>, <code>match=and|or</code>, <code>category</code>, <code>yearFrom</code>, <code>yearTo</code>, <code>offset</code>, <code>limit</code>, <code>sort</code>)</td>
          </tr>
          <tr>
            <td><code>GET /v1/recent</code></td>
            <td>最近の裁判例一覧 (<code>category=supreme|lower|ip</code>, <code>limit</code>)</td>
          </tr>
          <tr>
            <td><code>GET /v1/cases/:key</code></td>
            <td>裁判例詳細 JSON（<code>:key.md</code> または <code>Accept: text/markdown</code> で Markdown）</td>
          </tr>
          <tr>
            <td><code>POST /mcp</code></td>
            <td>Streamable HTTP MCP (JSON-RPC 2.0, SEP-2640 <code>io.modelcontextprotocol/skills</code> 対応)</td>
          </tr>
          <tr>
            <td><code>GET /skill.md</code></td>
            <td>エージェント向け <code>SKILL.md</code>（<code>GET /SKILL.md</code> も同一内容を配信）</td>
          </tr>
          <tr>
            <td><code>GET /.well-known/mcp.json</code></td>
            <td>MCP / Skills ディスカバリメタデータ JSON</td>
          </tr>
          <tr>
            <td><code>GET /health</code></td>
            <td>ヘルスチェック JSON</td>
          </tr>
        </tbody>
      </table>

      <h3>curl 実行例</h3>
      <div class="code-wrap">
        <button class="copy-btn" onclick="copyCode(this)">Copy</button>
        <pre><code># 最高裁判例を検索（西暦 yearFrom / yearTo は自動で令和・平成・昭和に変換）
curl "https://hanrei.2-38.com/v1/search?q=%E8%91%97%E4%BD%9C%E6%A8%A9%E4%BE%B5%E5%AE%B3&amp;category=supreme&amp;yearFrom=2012&amp;yearTo=2026"

# 最近の最高裁判例
curl "https://hanrei.2-38.com/v1/recent?category=supreme&amp;limit=10"

# 裁判例詳細（JSON）
curl "https://hanrei.2-38.com/v1/cases/2-89597"

# 裁判例詳細（Markdown）
curl "https://hanrei.2-38.com/v1/cases/2-89597.md"</code></pre>
      </div>

      <div class="card">
        <strong>法令本文との連携:</strong> 裁判例詳細の <code>参照法条</code>（例: 民法709条、著作権法19条）の条文確認には <a href="https://hourei.2-38.com/" target="_blank" rel="noopener noreferrer">hourei.2-38.com</a> との併用が便利です。
      </div>
    </section>

    <footer>
      <p>出典: 裁判所ウェブサイト (<a href="https://www.courts.go.jp/hanrei/" target="_blank" rel="noopener noreferrer">https://www.courts.go.jp/hanrei/</a>)。裁判所の判決・決定等は著作権法第13条により権利の目的とならない著作物です。本サービスは Cloudflare エッジキャッシュ（検索 1時間 / 詳細 24時間）を用いて裁判所ウェブサイトへの負荷を抑えながら中継しています。</p>
    </footer>
  </main>
  <script>
    function copyCode(btn) {
      const code = btn.parentElement.querySelector('code').innerText;
      navigator.clipboard.writeText(code).then(() => {
        const old = btn.innerText;
        btn.innerText = 'Copied!';
        setTimeout(() => { btn.innerText = old; }, 1200);
      });
    }
  </script>
</body>
</html>`;
}
