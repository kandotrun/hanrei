import { describe, expect, it } from "vitest";
import {
  decodeHtmlEntities,
  parseDetailHtml,
  parseSearchHtml,
  renderCaseMarkdown,
  renderSearchMarkdown
} from "../src/parser.js";
import { HanreiError } from "../src/types.js";
import {
  DETAIL2_HTML,
  DETAIL8_HTML,
  SEARCH_EMPTY_HTML,
  SEARCH_IP_RECENT_HTML,
  SEARCH_SUPREME_HTML,
  SEARCH_TOO_MANY_HTML
} from "./fixtures.js";

describe("decodeHtmlEntities", () => {
  it("decodes named, decimal, and hexadecimal entities", () => {
    expect(
      decodeHtmlEntities("A &amp; B &lt;tag&gt; &quot;hi&quot; &#39;ok&#39; &#x3042; &#12356;&thinsp;")
    ).toBe(`A & B <tag> "hi" 'ok' あ い `);
  });
});

describe("parseSearchHtml", () => {
  it("parses Supreme Court search result rows cleanly", () => {
    const sourceUrl = "https://www.courts.go.jp/hanrei/search2/index.html?query1=%E8%91%97%E4%BD%9C%E6%A8%A9%E4%BE%B5%E5%AE%B3";
    const result = parseSearchHtml(SEARCH_SUPREME_HTML, sourceUrl, 0, 30);

    expect(result.totalCount).toBe(11);
    expect(result.count).toBe(2);
    expect(result.offset).toBe(0);
    expect(result.nextOffset).toBe(2);
    expect(result.cases[0]).toEqual({
      id: "89597",
      detailType: 2,
      caseKey: "2-89597",
      category: "最高裁判例",
      caseNumber: "平成30(受)1412",
      caseName: "発信者情報開示請求事件",
      date: "令和2年7月21日",
      court: "最高裁判所第三小法廷",
      decisionType: "判決",
      summaryLines: [
        "令和2年7月21日 / 最高裁判所第三小法廷 / 判決 / 棄却 / 知的財産高等裁判所 平成28(ネ)10101"
      ],
      detailUrl: "https://www.courts.go.jp/hanrei/89597/detail2/index.html",
      pdfUrl: "https://www.courts.go.jp/assets/hanrei/hanrei-pdf-89597.pdf"
    });
  });

  it("parses IP High Court detail8 rows and respects limit slicing", () => {
    const sourceUrl = "https://www.courts.go.jp/hanrei/search7/index.html?courtCaseType=6%207&filter[recent]=1&view=main";
    const result = parseSearchHtml(SEARCH_IP_RECENT_HTML, sourceUrl, 0, 1);

    expect(result.totalCount).toBe(54);
    expect(result.count).toBe(1);
    expect(result.nextOffset).toBe(1);
    expect(result.cases[0].detailType).toBe(8);
    expect(result.cases[0].caseKey).toBe("8-97608");
    expect(result.cases[0].court).toBe("知的財産高等裁判所 4部");
    expect(result.cases[0].decisionType).toBe("判決");
    expect(result.cases[0].pdfUrl).toBe(
      "https://www.courts.go.jp/assets/hanrei/hanrei-pdf-97608.pdf"
    );
  });

  it("detects > 2000 results error with totalCount and hint", () => {
    try {
      parseSearchHtml(
        SEARCH_TOO_MANY_HTML,
        "https://www.courts.go.jp/hanrei/search2/index.html?query1=%E8%91%97%E4%BD%9C%E6%A8%A9"
      );
      expect.unreachable("Expected HanreiError");
    } catch (err) {
      expect(err).toBeInstanceOf(HanreiError);
      const he = err as HanreiError;
      expect(he.status).toBe(422);
      expect(he.code).toBe("too_many_results");
      expect(he.totalCount).toBe(2486);
      expect(he.retryable).toBe(false);
      expect(he.hint).toContain("2000");
    }
  });

  it("returns empty results cleanly when table is absent", () => {
    const res = parseSearchHtml(
      SEARCH_EMPTY_HTML,
      "https://www.courts.go.jp/hanrei/search1/index.html?query1=nonexistent"
    );
    expect(res.totalCount).toBe(0);
    expect(res.count).toBe(0);
    expect(res.cases).toEqual([]);
    expect(res.nextOffset).toBeNull();
  });
});

describe("parseDetailHtml & Markdown rendering", () => {
  it("parses Supreme Court detail2 fields and renders Markdown", () => {
    const url = "https://www.courts.go.jp/hanrei/89597/detail2/index.html";
    const detail = parseDetailHtml(DETAIL2_HTML, "89597", 2, url);

    expect(detail.caseKey).toBe("2-89597");
    expect(detail.caseNumber).toBe("平成30(受)1412");
    expect(detail.caseName).toBe("発信者情報開示請求事件");
    expect(detail.date).toBe("令和2年7月21日");
    expect(detail.court).toBe("最高裁判所第三小法廷");
    expect(detail.decisionType).toBe("判決");
    expect(detail.result).toBe("棄却");
    expect(detail.reporter).toBe("民集 第74巻4号1407頁");
    expect(detail.lowerCourt).toBe("知的財産高等裁判所");
    expect(detail.lowerCaseNumber).toBe("平成28(ネ)10101");
    expect(detail.lowerDate).toBe("平成30年4月25日");
    expect(detail.holdings).toContain("リツイートによる氏名表示権侵害");
    expect(detail.summary).toContain("著作権法１９条１項");
    expect(detail.referencedLaws).toContain("著作権法19条1項");
    expect(detail.pdfUrl).toBe(
      "https://www.courts.go.jp/assets/hanrei/hanrei-pdf-89597.pdf"
    );

    const md = renderCaseMarkdown(detail);
    expect(md).toContain("# 発信者情報開示請求事件 — 平成30(受)1412");
    expect(md).toContain("## 判示事項");
    expect(md).toContain("## 裁判要旨");
    expect(md).toContain("## 参照法条");
    expect(md).toContain("hanrei-pdf-89597.pdf");
    expect(md).toContain("裁判所ウェブサイト");
  });

  it("parses IP High Court detail8 extra fields and ignores &thinsp;-only values", () => {
    const url = "https://www.courts.go.jp/hanrei/97608/detail8/index.html";
    const detail = parseDetailHtml(DETAIL8_HTML, "97608", 8, url);

    expect(detail.caseKey).toBe("8-97608");
    expect(detail.court).toBe("知的財産高等裁判所 ４部");
    expect(detail.decisionType).toBe("審決取消訴訟");
    expect(detail.result).toBe("請求棄却");
    expect(detail.fields["権利種別"]).toBe("特許権");
    expect(detail.fields["主な争点"]).toBe("進歩性（相違点の判断）");
    expect(detail.fields["上告審の結果"]).toBeUndefined();

    const md = renderCaseMarkdown(detail);
    expect(md).toContain("**権利種別**: 特許権");
    expect(md).toContain("**主な争点**: 進歩性（相違点の判断）");
  });

  it("renders search summary Markdown cleanly", () => {
    const parsed = parseSearchHtml(
      SEARCH_SUPREME_HTML,
      "https://www.courts.go.jp/hanrei/search2/index.html?query1=test"
    );
    const md = renderSearchMarkdown(parsed);
    expect(md).toContain("11件中 1〜2件を表示");
    expect(md).toContain("caseKey: 2-89597");
    expect(md).toContain("offset=2");
  });
});
