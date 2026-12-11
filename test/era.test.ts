import { describe, expect, it } from "vitest";
import {
  buildRecentUrl,
  buildSearchUrl,
  gregorianYearToEraDate,
  parseCaseKey
} from "../src/era.js";

describe("gregorianYearToEraDate", () => {
  it("converts Reiwa, Heisei, and Showa years accurately", () => {
    expect(gregorianYearToEraDate(2026, "from")).toEqual({
      gengo: "令和",
      year: 8,
      month: 1,
      day: 1
    });
    expect(gregorianYearToEraDate(2020, "to")).toEqual({
      gengo: "令和",
      year: 2,
      month: 12,
      day: 31
    });
    expect(gregorianYearToEraDate(2018, "from")).toEqual({
      gengo: "平成",
      year: 30,
      month: 1,
      day: 1
    });
    expect(gregorianYearToEraDate(1988, "to")).toEqual({
      gengo: "昭和",
      year: 63,
      month: 12,
      day: 31
    });
  });

  it("handles era transition years 2019 and 1989 inclusively", () => {
    expect(gregorianYearToEraDate(2019, "from")).toEqual({
      gengo: "平成",
      year: 31,
      month: 1,
      day: 1
    });
    expect(gregorianYearToEraDate(2019, "to")).toEqual({
      gengo: "令和",
      year: 1,
      month: 12,
      day: 31
    });
    expect(gregorianYearToEraDate(1989, "from")).toEqual({
      gengo: "昭和",
      year: 64,
      month: 1,
      day: 1
    });
    expect(gregorianYearToEraDate(1989, "to")).toEqual({
      gengo: "平成",
      year: 1,
      month: 12,
      day: 31
    });
  });

  it("rejects unsupported years", () => {
    expect(() => gregorianYearToEraDate(1925, "from")).toThrow(/out of supported range/i);
    expect(() => gregorianYearToEraDate(2101, "to")).toThrow(/out of supported range/i);
  });
});

describe("buildSearchUrl & buildRecentUrl", () => {
  it("builds search URL with category, query2, era range, sort, and offset", () => {
    const url = new URL(
      buildSearchUrl({
        q: "著作権侵害",
        q2: "氏名表示権",
        category: "supreme",
        yearFrom: 2020,
        yearTo: 2026,
        sort: "2",
        offset: 30
      })
    );

    expect(url.pathname).toBe("/hanrei/search2/index.html");
    expect(url.searchParams.get("courtCaseType")).toBe("1");
    expect(url.searchParams.get("query1")).toBe("著作権侵害");
    expect(url.searchParams.get("query2")).toBe("氏名表示権");
    expect(url.searchParams.get("filter[judgeDateMode]")).toBe("2");
    expect(url.searchParams.get("filter[judgeGengoFrom]")).toBe("令和");
    expect(url.searchParams.get("filter[judgeYearFrom]")).toBe("2");
    expect(url.searchParams.get("filter[judgeGengoTo]")).toBe("令和");
    expect(url.searchParams.get("filter[judgeYearTo]")).toBe("8");
    expect(url.searchParams.get("sort")).toBe("2");
    expect(url.searchParams.get("offset")).toBe("30");
  });

  it("builds IP recent URL with view=main and courtCaseType=6 7", () => {
    const url = new URL(buildRecentUrl("ip"));
    expect(url.pathname).toBe("/hanrei/search7/index.html");
    expect(url.searchParams.get("courtCaseType")).toBe("6 7");
    expect(url.searchParams.get("filter[recent]")).toBe("1");
    expect(url.searchParams.get("view")).toBe("main");
  });

  it("throws when yearFrom > yearTo", () => {
    expect(() =>
      buildSearchUrl({ q: "契約", yearFrom: 2025, yearTo: 2020 })
    ).toThrow(/yearFrom/);
  });

  it("splits multi-word query into query1 + query2 (AND) by default for ASCII and full-width spaces", () => {
    const asciiUrl = new URL(
      buildSearchUrl({ q: "著作権 プログラム", category: "supreme" })
    );
    expect(asciiUrl.searchParams.get("query1")).toBe("著作権");
    expect(asciiUrl.searchParams.get("query2")).toBe("プログラム");

    const fullWidthUrl = new URL(
      buildSearchUrl({ q: "著作権　プログラム", category: "supreme" })
    );
    expect(fullWidthUrl.searchParams.get("query1")).toBe("著作権");
    expect(fullWidthUrl.searchParams.get("query2")).toBe("プログラム");

    const threeTermsUrl = new URL(
      buildSearchUrl({ q: "著作権 プログラム　侵害" })
    );
    expect(threeTermsUrl.searchParams.get("query1")).toBe("著作権");
    expect(threeTermsUrl.searchParams.get("query2")).toBe("プログラム 侵害");
  });

  it("keeps multi-word query in query1 when matchMode is 'or' or when query2 is explicitly provided", () => {
    const orUrl = new URL(
      buildSearchUrl({ q: "著作権 プログラム", matchMode: "or" })
    );
    expect(orUrl.searchParams.get("query1")).toBe("著作権 プログラム");
    expect(orUrl.searchParams.get("query2")).toBeNull();

    const explicitQ2Url = new URL(
      buildSearchUrl({ q: "著作権 著作物", q2: "プログラム", matchMode: "and" })
    );
    expect(explicitQ2Url.searchParams.get("query1")).toBe("著作権 著作物");
    expect(explicitQ2Url.searchParams.get("query2")).toBe("プログラム");
  });
});

describe("parseCaseKey", () => {
  it("parses composite, detail-prefixed, bare numeric, and .md keys", () => {
    expect(parseCaseKey("2-89597")).toEqual({
      id: "89597",
      detailType: 2,
      caseKey: "2-89597",
      explicitType: true,
      wantsMarkdown: false
    });
    expect(parseCaseKey("detail8-97608.md")).toEqual({
      id: "97608",
      detailType: 8,
      caseKey: "8-97608",
      explicitType: true,
      wantsMarkdown: true
    });
    expect(parseCaseKey("89597")).toEqual({
      id: "89597",
      detailType: 2,
      caseKey: "2-89597",
      explicitType: false,
      wantsMarkdown: false
    });
    expect(parseCaseKey("97608", 8)).toEqual({
      id: "97608",
      detailType: 8,
      caseKey: "8-97608",
      explicitType: true,
      wantsMarkdown: false
    });
  });

  it("rejects malformed case keys", () => {
    expect(() => parseCaseKey("1-89597")).toThrow(/Invalid case key/);
    expect(() => parseCaseKey("abc")).toThrow(/Invalid case key/);
  });
});
