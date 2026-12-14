import { describe, expect, test } from "vitest";
import { applyPortableTableStyles } from "@/lib/article-table-style";

const header = "border:1px solid #cbd5e1;padding:10px 12px;text-align:left;vertical-align:top;line-height:1.6;background-color:#1e3a5f;color:#ffffff;font-weight:bold;";
const oddRow = "border:1px solid #cbd5e1;padding:10px 12px;text-align:left;vertical-align:top;line-height:1.6;background-color:#ffffff;color:#1f2937;";
const evenRow = "border:1px solid #cbd5e1;padding:10px 12px;text-align:left;vertical-align:top;line-height:1.6;background-color:#f1f5f9;color:#1f2937;";
const rowHeader = "border:1px solid #cbd5e1;padding:10px 12px;text-align:left;vertical-align:top;line-height:1.6;background-color:#e8eef6;color:#1e3a5f;font-weight:bold;";

describe("applyPortableTableStyles", () => {
  test("adds a navy header, borders, striped rows, and a scroll wrapper", () => {
    const html =
      "<p>前</p><table><thead><tr><th>項目</th><th>融資</th><th>ファクタリング</th></tr></thead><tbody><tr><td>入金</td><td>審査後</td><td>最短即日</td></tr><tr><td>返済</td><td>あり</td><td>なし</td></tr></tbody></table><p>後</p>";

    expect(applyPortableTableStyles(html)).toBe(
      `<p>前</p><div class="aio-table-scroll" style="overflow:auto;margin:0 0 1.5em;"><table style="width:100%;border-collapse:collapse;margin:0;min-width:420px;"><thead><tr><th style="${header}">項目</th><th style="${header}">融資</th><th style="${header}">ファクタリング</th></tr></thead><tbody><tr><td style="${oddRow}">入金</td><td style="${oddRow}">審査後</td><td style="${oddRow}">最短即日</td></tr><tr><td style="${evenRow}">返済</td><td style="${evenRow}">あり</td><td style="${evenRow}">なし</td></tr></tbody></table></div><p>後</p>`,
    );
  });

  test("treats a first row of th cells as the header and styles row headers in body rows", () => {
    const html = "<table><tr><th>条件</th><th>判断</th></tr><tr><th>売掛金あり</th><td>検討できます</td></tr></table>";

    expect(applyPortableTableStyles(html)).toBe(
      `<div class="aio-table-scroll" style="overflow:auto;margin:0 0 1.5em;"><table style="width:100%;border-collapse:collapse;margin:0;"><tr><th style="${header}">条件</th><th style="${header}">判断</th></tr><tr><th style="${rowHeader}">売掛金あり</th><td style="${oddRow}">検討できます</td></tr></table></div>`,
    );
  });

  test("does not treat a key-value first row as a header row", () => {
    const styled = applyPortableTableStyles("<table><tr><th>判断基準</th><td>担当と期限</td></tr></table>");

    expect(styled).toContain(`<th style="${rowHeader}">判断基準</th>`);
    expect(styled).toContain(`<td style="${oddRow}">担当と期限</td>`);
  });

  test("is idempotent for an existing scroll wrapper and replaces old inline styles", () => {
    const once = applyPortableTableStyles("<table><tr><th>A</th></tr><tr><td>B</td></tr></table>");
    const styleAttribute = new RegExp(' style="[^"]*"', "g");
    const pastedBack = once.replace(styleAttribute, ' style="color:red"');

    expect(applyPortableTableStyles(once)).toBe(once);
    expect(applyPortableTableStyles(pastedBack)).toBe(once);
  });

  test("leaves HTML without tables untouched, including entity forms", () => {
    const html = '<p>A &#038; B</p><a href="https://example.com/?a=1&#038;b=2">link</a>';

    expect(applyPortableTableStyles(html)).toBe(html);
  });

  test("keeps bytes outside table tags unchanged", () => {
    const html = '<p>A &#038; B</p><table><tr><td>x &#038; y</td></tr></table><p>&nbsp;</p>';
    const styled = applyPortableTableStyles(html);

    expect(styled.startsWith("<p>A &#038; B</p>")).toBe(true);
    expect(styled).toContain(">x &#038; y</td>");
    expect(styled.endsWith("</table></div><p>&nbsp;</p>")).toBe(true);
  });

  test("styles adjacent and nested tables without mixing their rows", () => {
    const styled = applyPortableTableStyles(
      "<table><tr><td>外<table><tr><th>内</th></tr></table></td></tr></table><table><tr><td>次</td></tr></table>",
    );

    expect(styled.match(/class="aio-table-scroll"/g)).toHaveLength(3);
    expect(styled).toContain(`<th style="${header}">内</th>`);
    expect(styled).toContain(`</table></div></td></tr></table></div><div class="aio-table-scroll"`);
  });
});
