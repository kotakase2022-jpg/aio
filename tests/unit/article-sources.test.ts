import { describe, expect, test } from "vitest";
import {
  absorbBodySourceSections,
  buildSourceBlockHtml,
  collectRenderableSources,
  findSourceNameMentions,
  formatSourceLabel,
  isSourceSectionHeading,
  mergeAbsorbedSources,
  normalizeSourceLabelParts,
  splitSourceLabel,
  updateDeclaredSourceLabel,
  type RenderableSource,
} from "@/lib/article-sources";
import { canonicalSourceUrlKey } from "@/lib/source-url";
import { createSampleDraft, sampleArticleResult, sampleFormPayload } from "../fixtures/article";

describe("source labels", () => {
  test("formats sources as 機関名「資料名」 and falls back to the title, publisher, then URL", () => {
    expect(formatSourceLabel({ publisher: "中小企業庁", title: "経営改善計画策定支援", url: "https://example.com/a" })).toBe(
      "中小企業庁「経営改善計画策定支援」",
    );
    expect(formatSourceLabel({ publisher: "", title: "経営改善計画策定支援", url: "https://example.com/a" })).toBe(
      "経営改善計画策定支援",
    );
    expect(formatSourceLabel({ publisher: "中小企業庁", title: "", url: "https://example.com/a" })).toBe("中小企業庁");
    expect(formatSourceLabel({ url: "https://example.com/a" })).toBe("https://example.com/a");
    expect(formatSourceLabel({ publisher: "中小企業庁", title: "「経営改善計画」の手引き", url: "https://example.com/a" })).toBe(
      "中小企業庁「『経営改善計画』の手引き」",
    );
  });

  test("splits page titles into publisher and title without splitting ordinary colons or URLs", () => {
    expect(splitSourceLabel("経営改善計画策定支援｜中小企業庁")).toEqual({
      publisher: "中小企業庁",
      title: "経営改善計画策定支援",
    });
    expect(splitSourceLabel("国の教育ローン | 個人のお客さま | 日本政策金融公庫")).toEqual({
      publisher: "日本政策金融公庫",
      title: "国の教育ローン 個人のお客さま",
    });
    expect(splitSourceLabel("中小企業庁「経営改善計画策定支援」")).toEqual({
      publisher: "中小企業庁",
      title: "経営改善計画策定支援",
    });
    expect(splitSourceLabel("Q&A：資金繰り支援")).toEqual({ publisher: "", title: "Q&A：資金繰り支援" });
    expect(splitSourceLabel("中小企業庁：経営改善計画策定支援", { allowColon: true })).toEqual({
      publisher: "中小企業庁",
      title: "経営改善計画策定支援",
    });
    expect(splitSourceLabel("https://example.com/a|b")).toEqual({ publisher: "", title: "https://example.com/a|b" });
  });

  test("keeps an explicit publisher and removes it from the title", () => {
    expect(normalizeSourceLabelParts("中小企業庁", "経営改善計画策定支援 | 中小企業庁")).toEqual({
      publisher: "中小企業庁",
      title: "経営改善計画策定支援",
    });
    expect(normalizeSourceLabelParts("", "経営改善計画策定支援｜中小企業庁")).toEqual({
      publisher: "中小企業庁",
      title: "経営改善計画策定支援",
    });
    expect(normalizeSourceLabelParts(undefined, "「経営改善計画策定支援」")).toEqual({
      publisher: "",
      title: "経営改善計画策定支援",
    });
  });

  test("builds the managed block with the label on one line and the link on the next", () => {
    expect(
      buildSourceBlockHtml([
        { url: "https://example.go.jp/plan?a=1&b=2", publisher: "中小企業庁", title: "経営改善計画策定支援" },
      ]),
    ).toBe(
      '<section class="aio-source-block" aria-label="参考資料・出典"><h2>参考資料・出典</h2>\n<p>中小企業庁「経営改善計画策定支援」<br>（<a href="https://example.go.jp/plan?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">参照ページ</a>）</p>\n</section>',
    );
  });

  test("escapes source labels in the managed block", () => {
    const html = buildSourceBlockHtml([
      { url: "https://example.com/a", publisher: "<b>機関</b>", title: '資料"<script>' },
    ]);

    expect(html).toContain("&lt;b&gt;機関&lt;/b&gt;「資料&quot;&lt;script&gt;」");
    expect(html).not.toContain("<script>");
  });
});

describe("collectRenderableSources", () => {
  test("lists declared sources and leaves out URLs registered only as competitors", () => {
    const draft = createSampleDraft({
      inputPayload: {
        ...sampleFormPayload,
        competitors: [{ id: "c-1", url: "https://competitor.example.com/article" }],
      },
      fetchedCompetitors: [
        { url: "https://competitor.example.com/article", title: "競合記事", text: "競合", ok: true, sourceType: "url" },
      ],
      aiResult: {
        ...sampleArticleResult,
        sources: [
          { url: "https://example.com/reference", publisher: "参照機関", title: "参照資料", usage_notes: "定義" },
          { url: "https://competitor.example.com/article/", publisher: "競合社", title: "競合記事", usage_notes: "比較" },
          { url: "https://www.example.go.jp/guide", publisher: "", title: "制度ガイド｜中小企業庁", usage_notes: "" },
        ],
      },
    });

    expect(collectRenderableSources(draft).map(({ url, publisher, title, declaredIndex }) => ({ url, publisher, title, declaredIndex }))).toEqual([
      { url: "https://example.com/reference", publisher: "参照機関", title: "参照資料", declaredIndex: 0 },
      // An explicit empty publisher is the editor's or the generator's decision; it is not guessed again.
      { url: "https://www.example.go.jp/guide", publisher: "", title: "制度ガイド｜中小企業庁", declaredIndex: 2 },
    ]);
  });

  test("keeps a URL registered as both a reference and a competitor", () => {
    const draft = createSampleDraft({
      inputPayload: {
        ...sampleFormPayload,
        competitors: [{ id: "c-1", url: "https://example.com/reference" }],
      },
    });

    expect(collectRenderableSources(draft).map((source) => source.url)).toEqual(["https://example.com/reference"]);
  });

  test("splits legacy titles without a publisher field", () => {
    const draft = createSampleDraft({
      aiResult: {
        ...sampleArticleResult,
        sources: [{ url: "https://example.com/reference", title: "経営改善計画策定支援｜中小企業庁", usage_notes: "" }],
      },
    });

    expect(collectRenderableSources(draft)[0]).toMatchObject({
      publisher: "中小企業庁",
      title: "経営改善計画策定支援",
      explicitLabel: false,
    });
  });

  test("keeps every declared source beyond eight and caps only the guessed fallback list", () => {
    const sources = Array.from({ length: 10 }, (_, index) => ({
      url: `https://example.com/source-${index + 1}`,
      publisher: "機関",
      title: `資料${index + 1}`,
      usage_notes: "",
    }));
    const declaredDraft = createSampleDraft({ aiResult: { ...sampleArticleResult, sources } });
    const fallbackDraft = createSampleDraft({
      aiResult: { ...sampleArticleResult, sources: [] },
      inputPayload: {
        ...sampleFormPayload,
        references: Array.from({ length: 10 }, (_, index) => ({ id: `r-${index + 1}`, url: `https://example.com/ref-${index + 1}` })),
      },
    });

    expect(collectRenderableSources(declaredDraft).map((source) => source.url)).toEqual(sources.map((source) => source.url));
    expect(collectRenderableSources(fallbackDraft)).toHaveLength(8);
  });

  test("falls back to registered references only, never to competitor URLs", () => {
    const draft = createSampleDraft({
      inputPayload: {
        ...sampleFormPayload,
        references: [{ id: "r-1", url: "https://example.com/reference" }],
        competitors: [{ id: "c-1", url: "https://competitor.example.com/input" }],
      },
      fetchedReferences: [
        { url: "https://example.com/reference", title: "参照資料｜参照機関", text: "参照", ok: true, sourceType: "url" },
      ],
      fetchedCompetitors: [
        { url: "https://competitor.example.com/fetched", title: "競合", text: "競合", ok: true, sourceType: "url" },
      ],
      competitorResearch: {
        summary: "",
        insights: [
          {
            url: "https://competitor.example.com/research",
            title: "競合調査",
            majorPoints: [],
            differentiationPoints: [],
            recommendations: [],
          },
        ],
      } as unknown as NonNullable<ReturnType<typeof createSampleDraft>["competitorResearch"]>,
      aiResult: { ...sampleArticleResult, sources: [] },
    });

    expect(collectRenderableSources(draft).map(({ url, publisher, title }) => ({ url, publisher, title }))).toEqual([
      { url: "https://example.com/reference", publisher: "参照機関", title: "参照資料" },
    ]);
  });
});

describe("absorbBodySourceSections", () => {
  test("moves a body source list out of the body and keeps its labels", () => {
    const html = [
      "<h2>資金繰りの確認手順</h2><p>支払いがいつ発生するかを確認します。</p>",
      "<h2>参考資料</h2>",
      '<ul><li><a href="https://example.go.jp/plan">中小企業庁「経営改善計画策定支援」</a></li>',
      '<li>中小機構：資金繰りQ&amp;A（<a href="https://example.or.jp/qa">参照ページ</a>）</li></ul>',
      "<p>ご相談はお問い合わせフォームから受け付けています。</p>",
    ].join("");

    const result = absorbBodySourceSections(html);

    expect(result.html).toBe(
      "<h2>資金繰りの確認手順</h2><p>支払いがいつ発生するかを確認します。</p><p>ご相談はお問い合わせフォームから受け付けています。</p>",
    );
    expect(result.items).toEqual([
      { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
      // Labels are plain text; the managed block escapes them again.
      { url: "https://example.or.jp/qa", publisher: "中小機構", title: "資金繰りQ&A" },
    ]);
  });

  test("reads the tool's own two-line format and removes an otherwise empty wrapper", () => {
    const html =
      '<p>本文です。</p><section><h2>出典・参考URL</h2><p>出典は以下のとおりです。</p><p>中小企業庁「経営改善計画策定支援」<br>（<a href="https://example.go.jp/plan">参照ページ</a>）</p></section>';

    const result = absorbBodySourceSections(html);

    expect(result.html).toBe("<p>本文です。</p>");
    expect(result.items).toEqual([
      { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
    ]);
  });

  test("leaves sections that are more than a source list in the body", () => {
    const withUnlinkedItem =
      '<h2>参考資料</h2><ul><li><a href="https://example.com/a">資料A</a></li><li>社内の相談記録</li></ul>';
    const withSubheading =
      '<h2>参考情報</h2><h3>公的機関</h3><ul><li><a href="https://example.com/a">資料A</a></li></ul>';
    const withLongIntro = `<h2>出典</h2><p>${"本文として読ませる長い説明です。".repeat(12)}</p><ul><li><a href="https://example.com/a">資料A</a></li></ul>`;
    const notASourceHeading =
      '<h2>参考にしたい資金繰りの考え方</h2><ul><li><a href="https://example.com/a">資料A</a></li></ul>';

    for (const html of [withUnlinkedItem, withSubheading, withLongIntro, notASourceHeading]) {
      expect(absorbBodySourceSections(html)).toEqual({ html, items: [] });
    }
  });

  test("keeps a paragraph whose link sits inside a sentence after the source list", () => {
    const closing = '<p>個別の相談は<a href="https://example.com/contact">お問い合わせ</a>から受け付けています。</p>';
    const html = [
      "<p>本文です。</p><h2>参考資料</h2>",
      '<ul><li><a href="https://example.go.jp/plan">中小企業庁「経営改善計画策定支援」</a></li></ul>',
      closing,
    ].join("");

    const result = absorbBodySourceSections(html);

    expect(result.html).toBe(`<p>本文です。</p>${closing}`);
    expect(result.items).toEqual([
      { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
    ]);
  });

  test("leaves a source heading followed by prose with links in the body", () => {
    const inlineCitation =
      '<h2>参考資料</h2><p>制度の詳細は<a href="https://example.go.jp/plan">中小企業庁のページ</a>をご覧ください。</p><ul><li><a href="https://example.com/a">資料A</a></li></ul>';
    const linkedProseItem =
      '<h2>参考</h2><ul><li>申請は<a href="https://example.go.jp/apply">申請ページ</a>から行えます。</li></ul>';
    const proseLineBeforeLabel =
      '<h2>出典</h2><p>ご相談は窓口で受け付けています。<br>中小企業庁「経営改善計画策定支援」<br>（<a href="https://example.go.jp/plan">参照ページ</a>）</p>';
    const linkedNote =
      '<h2>参考資料</h2><p>参考資料は<a href="https://example.go.jp/plan">こちら</a>からご覧いただけます。</p>';

    for (const html of [inlineCitation, linkedProseItem, proseLineBeforeLabel, linkedNote]) {
      expect(absorbBodySourceSections(html)).toEqual({ html, items: [] });
    }
  });

  test("keeps a paragraph or list item with a sentence after the link in the body", () => {
    const paragraph = '<h2>参考資料</h2><p><a href="https://example.com/a">資料A</a>は2026年度分だけが対象です。</p>';
    const listItem = '<h2>参考資料</h2><ul><li><a href="https://example.com/a">資料A</a>は2026年度分だけが対象です。</li></ul>';
    const sentenceNote = '<h2>参考資料</h2><ul><li><a href="https://example.com/a">資料A</a>：2026年度分だけが対象です。</li></ul>';

    for (const html of [paragraph, listItem, sentenceNote]) {
      expect(absorbBodySourceSections(html)).toEqual({ html, items: [] });
    }
  });

  test("keeps text between two links, or before a linked label, in the body", () => {
    const paragraph =
      '<h2>参考資料</h2><p><a href="https://example.com/a">資料A</a>は2026年度分のみ対象、<a href="https://example.com/b">資料B</a></p>';
    const listItem =
      '<h2>参考資料</h2><ul><li><a href="https://example.com/a">資料A</a>は2026年度分のみ対象、<a href="https://example.com/b">資料B</a></li></ul>';
    const genericSecondLink =
      '<h2>参考資料</h2><p><a href="https://example.com/a">資料A</a>は2026年度分のみ対象、詳しくは<a href="https://example.com/b">こちら</a></p>';
    const conditionAfterSeparator =
      '<h2>参考資料</h2><ul><li><a href="https://example.com/a">資料A</a>、2026年度分のみ対象の<a href="https://example.com/b">資料B</a></li></ul>';
    const conditionBeforeFirstLink = '<h2>参考資料</h2><p>2026年度分は<a href="https://example.com/a">資料A</a></p>';
    const sentenceIntoGenericLink = '<h2>参考資料</h2><p>詳しくは<a href="https://example.com/a">こちら</a></p>';

    for (const html of [
      paragraph,
      listItem,
      genericSecondLink,
      conditionAfterSeparator,
      conditionBeforeFirstLink,
      sentenceIntoGenericLink,
    ]) {
      expect(absorbBodySourceSections(html)).toEqual({ html, items: [] });
    }
  });

  test("still reads a name before a quoted linked title and a label that ends right before 参照ページ", () => {
    const html = [
      "<h2>参考資料</h2>",
      '<ul><li>中小企業庁「<a href="https://example.go.jp/plan">経営改善計画策定支援</a>」</li>',
      '<li>金融庁「資金繰り支援」<a href="https://example.go.jp/fsa">参照ページ</a></li></ul>',
    ].join("");

    const result = absorbBodySourceSections(html);

    expect(result.html).toBe("");
    expect(result.items).toEqual([
      { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
      { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
    ]);
  });

  test("keeps the publisher written before a linked title, but not a lead-in such as 出典", () => {
    const html = [
      "<h2>参考資料</h2>",
      '<ul><li>中小企業庁：<a href="https://example.go.jp/guide">経営改善計画策定支援</a></li>',
      '<li>・中小機構「<a href="https://example.or.jp/qa">資金繰りQ&amp;A</a>」</li>',
      '<li>出典：<a href="https://example.go.jp/fsa">資金繰り支援</a></li></ul>',
    ].join("");

    const result = absorbBodySourceSections(html);

    expect(result.html).toBe("");
    expect(result.items).toEqual([
      { url: "https://example.go.jp/guide", publisher: "中小企業庁", title: "経営改善計画策定支援" },
      { url: "https://example.or.jp/qa", publisher: "中小機構", title: "資金繰りQ&A" },
      { url: "https://example.go.jp/fsa", publisher: "", title: "資金繰り支援" },
    ]);
  });

  test("keeps an entry with a line that no link takes as its label in the body", () => {
    const lineAfterLink = '<h2>参考資料</h2><ul><li><a href="https://example.com/a">資料A</a><br>2026年度分のみ対象</li></ul>';
    const extraLineBeforeLabel =
      '<h2>出典</h2><p>中小企業庁「経営改善計画策定支援」<br>補足：2026年度分のみ<br>（<a href="https://example.go.jp/plan">参照ページ</a>）</p>';
    const lineBeforeLinkedTitle =
      '<h2>参考資料</h2><p>中小企業庁<br><a href="https://example.go.jp/plan">経営改善計画策定支援</a></p>';

    for (const html of [lineAfterLink, extraLineBeforeLabel, lineBeforeLinkedTitle]) {
      expect(absorbBodySourceSections(html)).toEqual({ html, items: [] });
    }
  });

  test("keeps a condition between a link and a following こちら or 参照ページ link in the body", () => {
    const paragraph =
      '<h2>参考資料</h2><p><a href="https://example.com/a">資料A</a>、対象は2026年度分のみ（<a href="https://example.com/b">こちら</a>）</p>';
    const listItem =
      '<h2>参考資料</h2><ul><li><a href="https://example.com/a">資料A</a>、対象は2026年度分のみ（<a href="https://example.com/b">参照ページ</a>）</li></ul>';
    const quotedCondition =
      '<h2>参考資料</h2><p><a href="https://example.com/a">資料A</a>、対象は「2026年度分」のみ（<a href="https://example.com/b">参照ページ</a>）</p>';
    const sentenceBeforeKochira = '<h2>参考資料</h2><p>対象は2026年度分のみ（<a href="https://example.com/a">こちら</a>）</p>';

    for (const html of [paragraph, listItem, quotedCondition, sentenceBeforeKochira]) {
      expect(absorbBodySourceSections(html)).toEqual({ html, items: [] });
    }

    const labeled = absorbBodySourceSections(
      '<h2>参考資料</h2><p><a href="https://example.com/a">資料A</a>、金融庁「資金繰り支援」（<a href="https://example.go.jp/fsa">こちら</a>）</p>',
    );
    expect(labeled.html).toBe("");
    expect(labeled.items).toEqual([
      { url: "https://example.com/a", publisher: "", title: "資料A" },
      { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
    ]);
  });

  test("still reads linked sources on one line with separators or short notes between them", () => {
    const html = [
      "<h2>参考資料</h2>",
      '<p>参考：<a href="https://example.go.jp/plan">中小企業庁「経営改善計画策定支援」</a>：計画策定の支援／<a href="https://example.or.jp/qa">中小機構「資金繰りQ&amp;A」</a></p>',
      '<ul><li><a href="https://example.go.jp/fsa">金融庁「資金繰り支援」</a>（2024年3月時点）、<a href="https://example.go.jp/jfc">日本政策金融公庫「融資制度」</a>：融資の概要</li></ul>',
    ].join("");

    const result = absorbBodySourceSections(html);

    expect(result.html).toBe("");
    expect(result.items).toEqual([
      { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
      { url: "https://example.or.jp/qa", publisher: "中小機構", title: "資金繰りQ&A" },
      { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
      { url: "https://example.go.jp/jfc", publisher: "日本政策金融公庫", title: "融資制度" },
    ]);
  });

  test("still reads entries with a note after the link and several sources on one line", () => {
    const html = [
      "<h2>参考資料</h2>",
      '<ul><li><a href="https://example.go.jp/plan">中小企業庁「経営改善計画策定支援」</a>：計画策定の支援制度の概要</li>',
      '<li>出典：<a href="https://example.or.jp/qa">中小機構「資金繰りQ&amp;A」</a>（2024年3月時点）</li></ul>',
      '<p>金融庁「資金繰り支援」（<a href="https://example.go.jp/fsa">参照ページ</a>）、日本政策金融公庫「融資制度」（<a href="https://example.go.jp/jfc">参照ページ</a>）</p>',
    ].join("");

    const result = absorbBodySourceSections(html);

    expect(result.html).toBe("");
    expect(result.items).toEqual([
      { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
      { url: "https://example.or.jp/qa", publisher: "中小機構", title: "資金繰りQ&A" },
      { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
      { url: "https://example.go.jp/jfc", publisher: "日本政策金融公庫", title: "融資制度" },
    ]);
  });

  test("returns the sources of a removed section only", () => {
    const keptList =
      '<h2>出典</h2><ul><li>中小企業庁「資料A」（<a href="https://example.go.jp/a">参照ページ</a>）</li></ul><h3>補足</h3><p>本文の補足です。</p>';
    const keptParagraph =
      '<h2>出典</h2><p>中小企業庁「資料A」（<a href="https://example.go.jp/a">参照ページ</a>）</p><h3>補足</h3><p>本文の補足です。</p>';
    const removed = '<h2>参考資料</h2><p>金融庁「資料B」（<a href="https://example.go.jp/b">参照ページ</a>）</p>';

    for (const kept of [keptList, keptParagraph]) {
      expect(absorbBodySourceSections(`${kept}${removed}`)).toEqual({
        html: kept,
        items: [{ url: "https://example.go.jp/b", publisher: "金融庁", title: "資料B" }],
      });
    }
  });

  test("removes a stock line that introduces the list, but not a short line about the sources", () => {
    const entry = '<p>中小企業庁「経営改善計画策定支援」（<a href="https://example.go.jp/plan">参照ページ</a>）</p>';
    for (const line of ["参考資料は申請時に提出しないでください。", "出典の情報は2026年4月時点のものです。"]) {
      const html = `<h2>出典</h2><p>${line}</p>${entry}`;
      expect(absorbBodySourceSections(html), line).toEqual({ html, items: [] });
    }

    for (const note of [
      "出典は以下のとおりです。",
      "本記事で参考にした資料は次のとおりです。",
      "本記事の作成にあたり、以下の資料を参考にしました。",
      "本記事は以下の公的資料をもとに作成しています。",
      "以下は本記事で参照した資料です。",
    ]) {
      const result = absorbBodySourceSections(`<p>本文です。</p><h2>出典</h2><p>${note}</p>${entry}`);
      expect(result.html, note).toBe("<p>本文です。</p>");
      expect(result.items, note).toHaveLength(1);
    }
  });

  test("reads paragraphs inside one entry as lines, and line breaks in the HTML source as spaces", () => {
    const paragraphs =
      '<h2>参考資料</h2><div><p><a href="https://example.com/a">資料A</a>（2024年3月時点）</p><p>金融庁「資金繰り支援」（<a href="https://example.go.jp/fsa">参照ページ</a>）</p></div>';
    expect(absorbBodySourceSections(paragraphs).items).toEqual([
      { url: "https://example.com/a", publisher: "", title: "資料A" },
      { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
    ]);

    const formatted = [
      "<h2>参考資料</h2>",
      "<ul>",
      "  <li>",
      "    中小企業庁：",
      '    <a href="https://example.go.jp/plan">経営改善計画策定支援</a>',
      "  </li>",
      "  <li>",
      "    金融庁",
      '    「資金繰り支援」（<a href="https://example.go.jp/fsa">参照ページ</a>）',
      "  </li>",
      "</ul>",
    ].join("\n");
    expect(absorbBodySourceSections(formatted)).toEqual({
      html: "",
      items: [
        { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
        { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
      ],
    });
  });

  test("keeps text before a 参照ページ link or a URL in the body unless it reads as a source label", () => {
    const paragraph = '<h2>参考資料</h2><p>対象は2026年度分のみ（<a href="https://example.com/a">参照ページ</a>）</p>';
    const listItem = '<h2>参考資料</h2><ul><li>対象は2026年度分のみ（<a href="https://example.com/a">参照ページ</a>）</li></ul>';
    const urlLink = '<h2>参考資料</h2><p>対象は2026年度分のみ <a href="https://example.com/a">https://example.com/a</a></p>';
    for (const html of [paragraph, listItem, urlLink]) {
      expect(absorbBodySourceSections(html), html).toEqual({ html, items: [] });
    }

    const labels = [
      '<h2>参考資料</h2><ul><li>中小企業庁「経営改善計画策定支援」（<a href="https://example.go.jp/plan">参照ページ</a>）</li>',
      '<li>中小機構：資金繰りQ&amp;A（<a href="https://example.or.jp/qa">参照ページ</a>）</li>',
      '<li>資金繰り支援｜金融庁 <a href="https://example.go.jp/fsa">https://example.go.jp/fsa</a></li></ul>',
    ].join("");
    expect(absorbBodySourceSections(labels)).toEqual({
      html: "",
      items: [
        { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
        { url: "https://example.or.jp/qa", publisher: "中小機構", title: "資金繰りQ&A" },
        { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
      ],
    });
  });

  test("drops the separator between two sources on one line from the second label", () => {
    for (const separator of ["／", "｜", "、"]) {
      const html = `<h2>参考資料</h2><p><a href="https://example.com/a">資料A</a>${separator}金融庁「資金繰り支援」（<a href="https://example.go.jp/fsa">参照ページ</a>）</p>`;
      expect(absorbBodySourceSections(html).items, separator).toEqual([
        { url: "https://example.com/a", publisher: "", title: "資料A" },
        { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
      ]);
    }
  });

  test("drops list numbers written before labels, but not numbers that start a title", () => {
    const html = [
      "<h2>参考資料</h2><p>",
      '1. 中小企業庁「経営改善計画策定支援」（<a href="https://example.go.jp/plan">参照ページ</a>）<br>',
      '2) 金融庁：資金繰り支援（<a href="https://example.go.jp/fsa">参照ページ</a>）<br>',
      '「2024年版 中小企業白書」（<a href="https://example.go.jp/white">参照ページ</a>）',
      "</p>",
    ].join("");

    expect(absorbBodySourceSections(html)).toEqual({
      html: "",
      items: [
        { url: "https://example.go.jp/plan", publisher: "中小企業庁", title: "経営改善計画策定支援" },
        { url: "https://example.go.jp/fsa", publisher: "金融庁", title: "資金繰り支援" },
        { url: "https://example.go.jp/white", publisher: "", title: "2024年版 中小企業白書" },
      ],
    });
  });

  test("does not touch the managed blocks", () => {
    const html =
      '<p>本文</p><section class="aio-source-block" aria-label="参照元"><h2>参照元</h2><ul><li><a href="https://example.com/a">https://example.com/a</a></li></ul></section>';

    expect(absorbBodySourceSections(html)).toEqual({ html, items: [] });
  });

  test("recognizes common source headings", () => {
    for (const heading of ["参考資料・出典", "出典", "参考文献", "参照元一覧", "【参考】", "References", "出典・参考URL"]) {
      expect(isSourceSectionHeading(heading), heading).toBe(true);
    }
    for (const heading of ["参考にしたい考え方", "出典の書き方", "よくある質問（FAQ）"]) {
      expect(isSourceSectionHeading(heading), heading).toBe(false);
    }
  });
});

describe("findSourceNameMentions", () => {
  test("finds publisher and document names in the body with a snippet", () => {
    const html =
      "<h2>資金繰りの確認手順</h2><p>中小企業基盤整備機構の資金繰りQ&amp;Aでも、支払い予定の確認を勧めています。</p>" +
      '<section class="aio-source-block"><h2>参考資料・出典</h2><p>中小企業基盤整備機構「資金繰りQ&amp;A」</p></section>';

    expect(
      findSourceNameMentions(html, [
        { publisher: "中小企業基盤整備機構", title: "資金繰りQ&A" },
        { publisher: "中小企業庁", title: "経営改善計画策定支援" },
      ]),
    ).toEqual([
      {
        name: "中小企業基盤整備機構",
        snippet: "中小企業基盤整備機構の資金繰りQ&Aでも、支払い予定の確認を勧めています。",
      },
      { name: "資金繰りQ&A", snippet: "中小企業基盤整備機構の資金繰りQ&Aでも、支払い予定の確認を勧めています。" },
    ]);
  });

  test("checks extra texts such as FAQ answers and ignores short names", () => {
    expect(
      findSourceNameMentions("<p>本文</p>", [{ publisher: "庁", title: "手引" }, { publisher: "中小企業庁", title: "" }], [
        "相談先は中小企業庁の窓口です。",
      ]),
    ).toEqual([{ name: "中小企業庁", snippet: "相談先は中小企業庁の窓口です。" }]);
  });
});

describe("mergeAbsorbedSources", () => {
  const fallback: RenderableSource = {
    url: "https://example.com/reference",
    publisher: "",
    title: "Reference page",
    usageNotes: "",
    origin: "fallback",
    declaredIndex: null,
    explicitLabel: false,
  };

  test("takes a body label as a pair instead of mixing it with a guessed page title", () => {
    const [merged] = mergeAbsorbedSources([fallback], [
      { url: "https://example.com/reference", publisher: "中小企業庁", title: "経営改善計画策定支援" },
    ]);
    expect(formatSourceLabel(merged)).toBe("中小企業庁「経営改善計画策定支援」");
  });

  test("keeps a label the editor or the AI set explicitly", () => {
    const declared = { ...fallback, origin: "declared" as const, declaredIndex: 0, explicitLabel: true, publisher: "金融庁", title: "資金繰り支援" };
    const [merged] = mergeAbsorbedSources([declared], [
      { url: "https://example.com/reference", publisher: "中小企業庁", title: "経営改善計画策定支援" },
    ]);
    expect(formatSourceLabel(merged)).toBe("金融庁「資金繰り支援」");
  });

  test("adds new body sources after the listed ones and skips excluded URLs", () => {
    const merged = mergeAbsorbedSources(
      [fallback],
      [
        { url: "https://competitor.example.com/a", publisher: "", title: "比較記事" },
        { url: "https://example.org/guide", publisher: "金融庁", title: "資金繰り支援" },
      ],
      new Set([canonicalSourceUrlKey("https://competitor.example.com/a")]),
    );
    expect(merged.map((source) => [source.url, source.origin])).toEqual([
      ["https://example.com/reference", "fallback"],
      ["https://example.org/guide", "absorbed"],
    ]);
  });
});

describe("updateDeclaredSourceLabel", () => {
  const declaredSources = [
    { url: "https://example.com/a", publisher: "中小企業庁", title: "経営改善計画策定支援", usage_notes: "条件" },
    { url: "https://example.com/b", title: "旧タイトル", usage_notes: "" },
  ];
  const listed: RenderableSource[] = [
    { url: "https://example.com/a", publisher: "中小企業庁", title: "経営改善計画策定支援", usageNotes: "条件", origin: "declared", declaredIndex: 0, explicitLabel: true },
    { url: "https://example.com/b", publisher: "", title: "旧タイトル", usageNotes: "", origin: "declared", declaredIndex: 1, explicitLabel: false },
  ];

  test("changes only the edited declaration and stores the publisher as typed", () => {
    const next = updateDeclaredSourceLabel(declaredSources, listed, listed[1], { publisher: "金融庁 " });
    expect(next).toEqual([
      declaredSources[0],
      { url: "https://example.com/b", publisher: "金融庁 ", title: "旧タイトル", usage_notes: "" },
    ]);
    expect(declaredSources[1]).not.toHaveProperty("publisher");
  });

  test("keeps the stored text of the field the editor did not touch", () => {
    const stored = [{ url: "https://example.com/a", publisher: "中小企業庁", title: "中小企業庁 経営改善計画策定支援", usage_notes: "" }];
    const shown: RenderableSource[] = [
      { url: "https://example.com/a", publisher: "中小企業庁", title: "経営改善計画策定支援", usageNotes: "", origin: "declared", declaredIndex: 0, explicitLabel: true },
    ];
    expect(updateDeclaredSourceLabel(stored, shown, shown[0], { publisher: "中小企業庁 " })).toEqual([
      { url: "https://example.com/a", publisher: "中小企業庁 ", title: "中小企業庁 経営改善計画策定支援", usage_notes: "" },
    ]);
  });

  test("turns the listed fallback and body sources into declarations so the list stays the same", () => {
    const fallbackList: RenderableSource[] = [
      { url: "https://example.com/ref", publisher: "", title: "Reference page", usageNotes: "", origin: "fallback", declaredIndex: null, explicitLabel: false },
      { url: "https://example.org/guide", publisher: "金融庁", title: "資金繰り支援", usageNotes: "", origin: "absorbed", declaredIndex: null, explicitLabel: false },
    ];
    const next = updateDeclaredSourceLabel([], fallbackList, fallbackList[0], { publisher: "中小企業庁", title: "経営改善計画策定支援" });
    expect(next).toEqual([
      { url: "https://example.com/ref", publisher: "中小企業庁", title: "経営改善計画策定支援", usage_notes: "" },
      { url: "https://example.org/guide", publisher: "金融庁", title: "資金繰り支援", usage_notes: "" },
    ]);
  });
});
