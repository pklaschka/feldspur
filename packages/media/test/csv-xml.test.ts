/**
 * Small helpers for export files: CSV for Excel (`packages/media/src/csv.ts`) and XML escaping
 * (`packages/media/src/xml.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { excelCsv } from "../src/csv.ts";
import { xmlEscape } from "../src/xml.ts";

describe("excelCsv", () => {
  it("writes BOM, semicolon and CRLF", () => {
    expect(
      excelCsv([
        ["a", "b"],
        [1, null],
      ]),
    ).toBe("﻿a;b\r\n1;\r\n");
  });

  it("puts cells with separators, quotes or line breaks in quotes", () => {
    expect(excelCsv([["x;y", 'sagt "hallo"', "zwei\nZeilen"]])).toBe('﻿"x;y";"sagt ""hallo""";"zwei\nZeilen"\r\n');
  });

  it.each`
    text                   | cell
    ${"- lacht"}           | ${"'- lacht"}
    ${'=HYPERLINK("x")'}   | ${'"\'=HYPERLINK(""x"")"'}
    ${"+0:03"}             | ${"'+0:03"}
    ${"@Ali"}              | ${"'@Ali"}
    ${"\tTab"}             | ${"'\tTab"}
    ${"Marktstand - Ecke"} | ${"Marktstand - Ecke"}
  `("text “$text” stays text in Excel: $cell", ({ text, cell }) => {
    expect(excelCsv([[text]])).toBe(`\uFEFF${cell}\r\n`);
  });

  it("leaves negative numbers as numbers", () => {
    expect(excelCsv([[-5, 1.5]])).toBe("\uFEFF-5;1.5\r\n");
  });

  it("writes objects as JSON", () => {
    expect(excelCsv([[{ a: 1 }, true]])).toBe('﻿"{""a"":1}";true\r\n');
  });
});

describe("xmlEscape", () => {
  it("escapes special characters", () => {
    expect(xmlEscape(`<a href="x">Tom & Jerry's</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;",
    );
  });

  it("removes control characters not allowed in XML 1.0, keeps tab and line break", () => {
    expect(xmlEscape("a\u0001b\u000bc\td\ne")).toBe("abc\td\ne");
  });
});
