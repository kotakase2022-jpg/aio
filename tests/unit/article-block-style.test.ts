import { describe, expect, test } from "vitest";
import { applyPortableBlockStyles } from "@/lib/article-block-style";

const boxStyle = "background-color:#eaeaea;padding:24px;margin:30px 0;border-radius:4px;";
const titleStyle = "font-size:18px;font-weight:bold;margin:0 0 12px;padding-bottom:10px;border-bottom:1px solid #cccccc;";
const listStyle = "background:transparent;margin:0;padding:0 0 0 20px;";
const items = "<li>支払日を先に確かめる</li><li>急ぐ度合いで相談先を選ぶ</li>";
const box = (title: string) =>
  `<section class="aio-key-takeaways" style="${boxStyle}"><p style="${titleStyle}">${title}</p><ul style="${listStyle}">${items}</ul></section>`;

describe("applyPortableBlockStyles", () => {
  test("puts the 要点 title and its list in one box, with a line under the title", () => {
    const html = `<p>導入</p><section class="aio-key-takeaways"><p>この記事の要点</p><ul>${items}</ul></section><h2>本題</h2>`;

    expect(applyPortableBlockStyles(html)).toBe(`<p>導入</p>${box("この記事の要点")}<h2>本題</h2>`);
  });

  test("turns the H2 title of an earlier article into the same box, without a heading", () => {
    const html = `<p>導入</p><section class="aio-key-takeaways"><h2>要点</h2><ul>${items}</ul></section><h2>本題</h2>`;

    expect(applyPortableBlockStyles(html)).toBe(`<p>導入</p>${box("この記事の要点")}<h2>本題</h2>`);
  });

  test.each([
    { name: "a heading with other words", title: "<h2>この記事のポイント</h2>", expected: "この記事のポイント" },
    { name: "a smaller heading", title: "<h3>先に<strong>押さえる</strong>点</h3>", expected: "先に<strong>押さえる</strong>点" },
    { name: "a paragraph shortened to 要点", title: "<p>要点</p>", expected: "要点" },
    {
      name: "a source linked from the former title",
      title: '<h2><a href="https://example.com/reference">要点</a></h2>',
      expected: '<a href="https://example.com/reference">要点</a>',
    },
  ])("keeps the words and links of a title the editor changed: $name", ({ title, expected }) => {
    const html = `<section class="aio-key-takeaways">${title}<ul>${items}</ul></section>`;

    expect(applyPortableBlockStyles(html)).toBe(box(expected));
  });

  test.each([
    {
      name: "no title",
      html: "<ol><li>一つ目</li></ol><p>補足です。</p>",
      expected: `<ol style="${listStyle}"><li>一つ目</li></ol><p>補足です。</p>`,
    },
    {
      name: "one paragraph instead of the title and the list",
      html: "<p>支払日を先に確かめます。</p>",
      expected: "<p>支払日を先に確かめます。</p>",
    },
    {
      name: "a paragraph instead of the list",
      html: "<h2>要点</h2><p>支払日を先に確かめます。</p>",
      expected: `<p style="${titleStyle}">この記事の要点</p><p>支払日を先に確かめます。</p>`,
    },
    {
      name: "a list in the list",
      html: "<p>この記事の要点</p><ul><li>外<ul><li>内</li></ul></li></ul>",
      expected: `<p style="${titleStyle}">この記事の要点</p><ul style="${listStyle}"><li>外<ul><li>内</li></ul></li></ul>`,
    },
  ])("styles a box the editor rewrote with $name", ({ html, expected }) => {
    expect(applyPortableBlockStyles(`<section class="aio-key-takeaways">${html}</section>`)).toBe(
      `<section class="aio-key-takeaways" style="${boxStyle}">${expected}</section>`,
    );
  });

  test("gives FAQ, author, and sources the space of a heading above them and leaves their content as it is", () => {
    const faq = '<h2>よくある質問（FAQ）</h2>\n<div class="aio-faq-item"><h3>質問は？</h3><p>回答です。</p></div>\n</section>';
    const author = "<h2>この記事の執筆者</h2><h3>編集部</h3></section>";
    const sources = "<h2>参考資料・出典</h2>\n<p>資料名</p>\n</section>";

    expect(
      applyPortableBlockStyles(
        `<h2>本題</h2><p>本文</p>\n<section class="aio-faq-block" aria-label="よくある質問（FAQ）">${faq}\n<section class="aio-author-block" aria-label="この記事の執筆者">${author}\n<section class="aio-source-block" aria-label="参考資料・出典">${sources}`,
      ),
    ).toBe(
      `<h2>本題</h2><p>本文</p>\n<section class="aio-faq-block" aria-label="よくある質問（FAQ）" style="margin-top:40px;">${faq}\n<section class="aio-author-block" aria-label="この記事の執筆者" style="margin-top:40px;">${author}\n<section class="aio-source-block" aria-label="参考資料・出典" style="margin-top:40px;">${sources}`,
    );
  });

  test("leaves the sections, headings, and lists of the body as they are", () => {
    const html =
      '<p>A &#038; B</p><section><h2>要点</h2><ul><li>本文の一覧</li></ul></section><section class="my-aio-key-takeaways-note"><h2>要点</h2></section>';

    expect(applyPortableBlockStyles(html)).toBe(html);
  });

  test("is idempotent and replaces the styles of HTML pasted back from a CMS", () => {
    const once = applyPortableBlockStyles(
      `<p>A &#038; B</p><section class="aio-key-takeaways"><h2>要点</h2><ul>${items}</ul></section><p>&nbsp;</p><section class="aio-source-block"><h2>参考資料・出典</h2></section>`,
    );
    const pastedBack = once.replace(new RegExp(' style="[^"]*"', "g"), ' style="color:red"');

    expect(once.startsWith("<p>A &#038; B</p>")).toBe(true);
    expect(once).toContain("</section><p>&nbsp;</p><section");
    expect(applyPortableBlockStyles(once)).toBe(once);
    expect(applyPortableBlockStyles(pastedBack)).toBe(once);
  });
});
