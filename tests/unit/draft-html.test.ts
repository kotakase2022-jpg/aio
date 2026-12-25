import { describe, expect, test } from "vitest";
import {
  appendFaqBlockWhenNeeded,
  buildDraftArticleHtml,
  collectDraftSourceList,
} from "@/lib/draft-html";
import { updateDeclaredSourceLabel } from "@/lib/article-sources";
import { createSampleDraft } from "../fixtures/article";

describe("draft HTML rendering", () => {
  test("sanitizes edited HTML before preview and publication rendering", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          '<h2 onclick="alert(1)">Visible heading</h2><a href="javascript:alert(1)">Unsafe link</a><img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="><script>alert(1)</script>',
        faqItems: [],
        images: [],
        author: {},
      }),
    );

    expect(html).toContain("<h2>Visible heading</h2>");
    expect(html).not.toContain("data:image/svg+xml");
    expect(html).not.toMatch(/onclick|javascript:|<script/i);
  });

  test("appends edited FAQ items when the body does not already contain them", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<h2>Edited section</h2><p>Body only.</p>",
        faqItems: [
          {
            question: "What changes after editorial review?",
            answer: "The approved FAQ is carried into the final article body.",
          },
        ],
      }),
    );

    expect(html).toContain('class="aio-faq-block"');
    expect(html).toContain("What changes after editorial review?");
    expect(html).toContain("The approved FAQ is carried into the final article body.");
  });

  test("replaces a generated body FAQ with one canonical managed FAQ block", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<h2>FAQ</h2><h3>What is AIO?</h3><p>AIO means AI search optimization.</p>",
        faqItems: [{ question: "What is AIO?", answer: "AIO means AI search optimization." }],
      }),
    );

    expect(html.match(/aio-faq-block/g)).toHaveLength(1);
    expect(html.match(/What is AIO\?/g)).toHaveLength(1);
  });

  test("keeps edited FAQ answers when the question already exists in the body", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<h2>FAQ</h2><h3>What is AIO?</h3><p>Old generated answer.</p>",
        faqItems: [
          {
            question: "What is AIO?",
            answer: "Edited answer approved by the reviewer.",
          },
        ],
      }),
    );

    expect(html.match(/class="aio-faq-block"/g)).toHaveLength(1);
    expect(html.match(/What is AIO\?/g)).toHaveLength(1);
    expect(html).not.toContain("Old generated answer.");
    expect(html).toContain("Edited answer approved by the reviewer.");
  });

  test("preserves closing copy, CTA, and source notes after an unwrapped generated FAQ", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<h2>FAQ</h2>",
          "<h3>What is AIO?</h3><p>Old generated answer.</p>",
          '<p class="closing-copy">まずは自社の公開工程を確認してください。</p>',
          '<p><a href="/contact">お問い合わせはこちら</a></p>',
          '<p>出典注記: 編集者が確認した一次資料</p>',
        ].join(""),
        faqItems: [{ question: "What is AIO?", answer: "Edited and approved answer." }],
      }),
    );

    expect(html).not.toContain("Old generated answer.");
    expect(html).toContain("Edited and approved answer.");
    expect(html).toContain("まずは自社の公開工程を確認してください。");
    expect(html).toContain('href="/contact"');
    expect(html).toContain("出典注記: 編集者が確認した一次資料");
  });

  test("deduplicates equivalent FAQ questions across punctuation, width, and HTML differences", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<h2>よくある質問</h2><h3>２者間ファクタリングでは、取引先に通知されますか？</h3><p>古い回答です。</p><h2>次の章</h2><p>本文は残します。</p>",
        faqItems: [
          {
            question: "<strong>2者間ファクタリングでは取引先に通知されますか?</strong>",
            answer: "編集者が確定した回答です。",
          },
          {
            question: "2者間ファクタリングでは、取引先に通知されますか。",
            answer: "最後に確定した回答です。",
          },
          {
            question: "審査では何を確認しますか？",
            answer: "売掛先、請求内容、入金予定を確認します。",
          },
        ],
      }),
    );

    expect(html.match(/aio-faq-item/g)).toHaveLength(2);
    expect(html).not.toContain("古い回答です。");
    expect(html).not.toContain("編集者が確定した回答です。");
    expect(html).toContain("最後に確定した回答です。");
    expect(html).toContain("審査では何を確認しますか？");
    expect(html).toContain("<h2>次の章</h2>");
    expect(html).toContain("本文は残します。");
  });

  test("keeps FAQ rendering idempotent when final HTML is assembled repeatedly", () => {
    const draft = createSampleDraft({
      editedBodyHtml:
        "<h2>FAQ</h2><h3>同じ質問ですか？</h3><p>生成時の回答です。</p>",
      faqItems: [{ question: "同じ質問ですか?", answer: "編集後の回答です。" }],
      images: [],
      author: {},
      aiResult: {
        ...createSampleDraft().aiResult,
        sources: [],
      },
    });

    const once = buildDraftArticleHtml(draft);
    const twice = buildDraftArticleHtml({ ...draft, editedBodyHtml: once });

    expect(twice).toBe(once);
    expect(twice.match(/同じ質問ですか/g)).toHaveLength(1);
    expect(twice.match(/編集後の回答です/g)).toHaveLength(1);
  });

  test.each([
    ["Can I use C++?", "Can I use C#?"],
    ["Is 1.5% supported?", "Is 15% supported?"],
    ["Is -5 supported?", "Is 5 supported?"],
  ])("preserves distinct edited answers for %s and %s", (first, second) => {
    const html = buildDraftArticleHtml(createSampleDraft({
      editedBodyHtml: "<p>Body.</p>",
      faqItems: [
        { question: first, answer: "First approved answer." },
        { question: second, answer: "Second approved answer." },
      ],
      author: {},
    }));

    expect(html.match(/aio-faq-item/g)).toHaveLength(2);
    expect(html).toContain("First approved answer.");
    expect(html).toContain("Second approved answer.");
  });

  test.each([
    { faqItems: [] },
    { faqItems: [{ question: "Can I return it?", answer: "Returns need approval." }] },
  ])(
    "preserves edited body-only questions without a replacement: %j",
    ({ faqItems }) => {
      const body = "<h2>FAQ</h2><h3>Can I cancel?</h3><p>Cancellation is permitted before shipment.</p>";
      const draft = createSampleDraft({ editedBodyHtml: body, faqItems, author: {} });
      const once = buildDraftArticleHtml(draft);
      const twice = buildDraftArticleHtml({ ...draft, editedBodyHtml: once });

      expect(once).toContain(body);
      expect(twice).toBe(once);
    },
  );

  test("preserves unmatched body questions between replaced FAQ answers", () => {
    const html = buildDraftArticleHtml(createSampleDraft({
      editedBodyHtml: [
        "<h2>FAQ</h2><h3>Can I cancel?</h3><p>Old cancellation answer.</p>",
        "<h3>Can I exchange it?</h3><p>Editor-only exchange policy.</p>",
        "<h3>Can I return it?</h3><p>Old return answer.</p>",
        '<p><a href="/contact">Contact us.</a></p>',
      ].join(""),
      faqItems: [
        { question: "Can I cancel?", answer: "Approved cancellation answer." },
        { question: "Can I return it?", answer: "Approved return answer." },
      ],
      author: {},
    }));

    expect(html).toContain("<h3>Can I exchange it?</h3><p>Editor-only exchange policy.</p>");
    expect(html).not.toContain("Old cancellation answer.");
    expect(html).not.toContain("Old return answer.");
    expect(html).toContain("Approved cancellation answer.");
    expect(html).toContain("Approved return answer.");
    expect(html).toContain('href="/contact"');
  });

  test("replaces wrapped multi-paragraph answers without rewriting adjacent CTA or unrelated HTML", () => {
    const prefix = "<p data-note='keep'>Body &amp; context.</p><!-- keep this comment -->";
    const closing = "<p class='closing-copy'>Editorial closing.</p><p><a href='/contact'>Contact us.</a></p><p>Source note: verified.</p>";
    const unmatched = '<div class="faq-item"><h3>Can I exchange it?</h3><p>Editor-only exchange policy.</p></div>';
    const body = `${prefix}<section><h2>FAQ</h2><div class="faq-item"><h3>Can I cancel?</h3><p>Old first paragraph.</p><p>Old second paragraph.</p><div><p>Old nested paragraph.</p></div></div>${unmatched}</section>${closing}`;
    const items = [{ question: "Can I cancel?", answer: "Approved answer." }];
    const html = appendFaqBlockWhenNeeded(body, items, { preserveUnmatchedBodyFaq: true });

    expect(html).toContain(prefix);
    expect(html).toContain(closing);
    expect(html).toContain(unmatched);
    expect(html).not.toContain("Old first paragraph.");
    expect(html).not.toContain("Old second paragraph.");
    expect(html).not.toContain("Old nested paragraph.");
    expect(html.match(/Can I cancel\?/g)).toHaveLength(1);
    expect(html).toContain("Approved answer.");
    expect(appendFaqBlockWhenNeeded(html, items, { preserveUnmatchedBodyFaq: true })).toBe(html);
  });

  test("replaces all answer paragraphs before the next FAQ question and preserves the final tail", () => {
    const tail = '<p>Unmarked editorial closing.</p><p><a href="/contact">Contact us.</a></p><p>Source note: verified.</p>';
    const body = '<h2>FAQ</h2><h3>Can I cancel?</h3><p>Old first paragraph.</p><p>Old second paragraph.</p><ul><li>Old condition.</li></ul><h3>Can I return it?</h3><p>Old return answer.</p>' + tail;
    const html = appendFaqBlockWhenNeeded(body, [
      { question: "Can I cancel?", answer: "Approved cancellation answer." },
      { question: "Can I return it?", answer: "Approved return answer." },
    ], { preserveUnmatchedBodyFaq: true });

    expect(html).not.toContain("Old first paragraph.");
    expect(html).not.toContain("Old second paragraph.");
    expect(html).not.toContain("Old condition.");
    expect(html).not.toContain("Old return answer.");
    expect(html).toContain(tail);
    expect(html.match(/Can I return it\?/g)).toHaveLength(1);
  });

  test("keeps CTA blocks inside a question wrapper and questions outside the FAQ section", () => {
    const cta = '<p class="closing-copy">Editorial closing.</p><p><a href="/contact">Contact us.</a></p>';
    const outside = '<h3>Can I cancel?</h3><p>This is an unrelated later section.</p>';
    const html = appendFaqBlockWhenNeeded(
      `<section><h2>FAQ</h2><div><h3>Can I cancel?</h3><p>Old answer.</p>${cta}</div></section>${outside}`,
      [{ question: "Can I cancel?", answer: "Approved answer." }],
      { preserveUnmatchedBodyFaq: true },
    );

    expect(html).not.toContain("Old answer.");
    expect(html).toContain(cta);
    expect(html).toContain(outside);
  });

  test("does not extend an unwrapped FAQ into a later independent section", () => {
    const outside = '<section><h3>Can I cancel?</h3><p>Independent section copy.</p></section>';
    const html = appendFaqBlockWhenNeeded(
      '<h2>FAQ</h2><div><h3>Can I cancel?</h3><p>Old answer.</p></div>' + outside,
      [{ question: "Can I cancel?", answer: "Approved answer." }],
      { preserveUnmatchedBodyFaq: true },
    );

    expect(html).not.toContain("Old answer.");
    expect(html).toContain(outside);
  });

  test("stops answer removal at bare editorial text between elements", () => {
    const tail = 'Editorial note outside paragraphs.<p>Closing copy.</p>';
    const html = appendFaqBlockWhenNeeded(
      `<h2>FAQ</h2><div><h3>Can I cancel?</h3><p>Old answer.</p>${tail}</div>`,
      [{ question: "Can I cancel?", answer: "Approved answer." }],
      { preserveUnmatchedBodyFaq: true },
    );

    expect(html).not.toContain("Old answer.");
    expect(html).toContain(tail);
  });

  test("does not treat a shared FAQ wrapper as the final answer's boundary", () => {
    const tail = '<p>Unmarked editorial closing.</p><p><a href="/contact">Contact us.</a></p>';
    const html = appendFaqBlockWhenNeeded(
      `<h2>FAQ</h2><div><h3>Can I cancel?</h3><p>Old cancellation answer.</p><h3>Can I return it?</h3><p>Old return answer.</p>${tail}</div>`,
      [
        { question: "Can I cancel?", answer: "Approved cancellation answer." },
        { question: "Can I return it?", answer: "Approved return answer." },
      ],
      { preserveUnmatchedBodyFaq: true },
    );

    expect(html).not.toContain("Old cancellation answer.");
    expect(html).not.toContain("Old return answer.");
    expect(html).toContain(tail);
  });

  test("replaces a stale managed FAQ block with the current edited FAQ items", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<h2>Main body</h2><p>Editorially approved body.</p>",
          '<section class="aio-faq-block" aria-label="FAQ"><h2>FAQ</h2>',
          '<div class="aio-faq-item"><h3>Old managed question?</h3><p>Old managed answer.</p></div>',
          "</section>",
        ].join("\n"),
        faqItems: [
          {
            question: "Which FAQ answer should be published?",
            answer: "The current edited answer should replace the stale managed block.",
          },
        ],
      }),
    );

    expect(html.match(/class="aio-faq-block"/g)).toHaveLength(1);
    expect(html).toContain("Editorially approved body.");
    expect(html).not.toContain("Old managed question?");
    expect(html).not.toContain("Old managed answer.");
    expect(html).toContain("Which FAQ answer should be published?");
    expect(html).toContain("The current edited answer should replace the stale managed block.");
  });

  test("replaces a stale managed FAQ block that contains nested sections", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<h2>Main body</h2><p>Editorially approved body.</p>",
          '<section class="aio-faq-block" aria-label="FAQ"><h2>FAQ</h2>',
          '<section class="legacy-faq-layout"><p>Old nested FAQ answer.</p></section>',
          "</section>",
          "<h2>Next body section</h2><p>Body continues after FAQ.</p>",
        ].join("\n"),
        faqItems: [
          {
            question: "Which nested FAQ answer should be published?",
            answer: "The current edited nested answer should replace the stale managed block.",
          },
        ],
      }),
    );

    expect(html.match(/class="aio-faq-block"/g)).toHaveLength(1);
    expect(html).toContain("Editorially approved body.");
    expect(html).toContain("Body continues after FAQ.");
    expect(html).not.toContain("Old nested FAQ answer.");
    expect(html).toContain("Which nested FAQ answer should be published?");
    expect(html).toContain("The current edited nested answer should replace the stale managed block.");
  });

  test("replaces an unclosed stale managed FAQ block without removing the next body heading", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<h2>Main body</h2><p>Editorially approved body.</p>",
          '<section class="aio-faq-block" aria-label="FAQ"><h2>FAQ</h2>',
          "<p>Old unclosed FAQ answer.</p>",
          "<h2>Next body section</h2><p>Body continues after FAQ.</p>",
        ].join("\n"),
        faqItems: [
          {
            question: "Which recovered FAQ answer should be published?",
            answer: "The current edited answer should replace the unclosed stale block.",
          },
        ],
      }),
    );

    expect(html.match(/class="aio-faq-block"/g)).toHaveLength(1);
    expect(html).toContain("Editorially approved body.");
    expect(html).toContain("<h2>Next body section</h2>");
    expect(html).toContain("Body continues after FAQ.");
    expect(html).not.toContain("Old unclosed FAQ answer.");
    expect(html).toContain("Which recovered FAQ answer should be published?");
  });

  test("resolves placeholder and relative image URLs through the supplied resolver", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          '<p><img src="aio-image:inline-1" alt="Inline"></p><p><img src="/uploads/inline.png" alt="Relative"></p>',
        images: [
          {
            id: "inline-1",
            slot: "inline-1",
            url: "/uploads/inline.png",
            path: "uploads/inline.png",
            prompt: "Inline image",
            altText: "Inline image",
            source: "generated",
          },
        ],
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain('src="https://app.example.com/uploads/inline.png"');
    expect(html).not.toContain("aio-image:inline-1");
  });

  test("syncs edited image alt text when replacing image references", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          '<p><img src="aio-image:inline-1" alt="Old generated alt"></p><p><img src="/uploads/inline.png"></p>',
        images: [
          {
            id: "inline-1",
            slot: "inline-1",
            url: "/uploads/inline.png",
            path: "uploads/inline.png",
            prompt: "Inline image",
            altText: 'Current "reviewed" alt <safe>',
            source: "generated",
          },
        ],
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain('src="https://app.example.com/uploads/inline.png"');
    expect(html).toContain('alt="Current &quot;reviewed&quot; alt &lt;safe&gt;"');
    expect(html).not.toContain("Old generated alt");
    expect(html).not.toContain("aio-image:inline-1");
  });

  test("escapes FAQ text before appending it to the article", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        faqItems: [
          {
            question: 'Can "unsafe" HTML appear?',
            answer: "<script>alert('x')</script>",
          },
        ],
      }),
    );

    expect(html).toContain("Can &quot;unsafe&quot; HTML appear?");
    expect(html).toContain("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert");
  });

  test("keeps answer-only FAQ edits visible in the rendered article", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        faqItems: [{ question: "", answer: "Answer-only editorial note." }],
      }),
    );

    expect(html).toContain("Answer-only editorial note.");
  });

  test("appends author information when the edited body no longer contains an author block", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        author: {
          name: "山田 太郎",
          title: "AIO編集責任者",
          bio: "BtoB記事の編集とAI検索最適化を担当しています。",
          imageUrl: "/uploads/authors/yamada.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain('class="aio-author-block"');
    expect(html).toContain('aria-label="この記事の執筆者"');
    expect(html).toContain("山田 太郎");
    expect(html).toContain("AIO編集責任者");
    expect(html).toContain("BtoB記事の編集とAI検索最適化を担当しています。");
    expect(html).toContain('src="https://app.example.com/uploads/authors/yamada.png"');
  });

  test("does not duplicate author information already present in the edited body", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<h2>この記事の執筆者</h2><p>Test Author</p>",
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "",
        },
      }),
    );

    expect(html.match(/この記事の執筆者/g)).toHaveLength(1);
    expect(html).not.toContain('class="aio-author-block"');
  });

  test("replaces an AI-written author section when an uploaded portrait must be preserved", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<h2>この記事の執筆者</h2><p>Test Author</p><p>Content Strategist</p><p>[uploaded author image]</p><h2>Next section</h2><p>Body continues.</p>",
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain('class="aio-author-block"');
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
    expect(html).not.toContain("[uploaded author image]");
    expect(html).toContain("<h2>Next section</h2>");
    expect(html.match(/この記事の執筆者/g)).toHaveLength(2);
  });

  test("preserves h3 article sections after replacing an AI-written author section", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<h2>この記事の執筆者</h2><p>Test Author</p><p>Content Strategist</p><p>[uploaded author image]</p><h3>Next detail</h3><p>Body continues under an h3 heading.</p>",
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain('class="aio-author-block"');
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
    expect(html).not.toContain("[uploaded author image]");
    expect(html).toContain("<h3>Next detail</h3>");
    expect(html).toContain("Body continues under an h3 heading.");
  });

  test("replaces an AI-written author section without removing the 要点 list and the body before it", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<p>導入の段落です。</p>",
          '<section class="aio-key-takeaways"><h2>要点</h2><ul><li>導入の要点</li></ul></section>',
          "<h2>本題</h2><p>保持する本文です。</p>",
          "<section><h2>この記事の執筆者</h2><p>Test Author</p><p>Content Strategist</p></section>",
        ].join(""),
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toMatch(new RegExp('<section class="aio-key-takeaways"[^>]*><p[^>]*>この記事の要点</p><ul[^>]*><li>導入の要点</li></ul></section>'));
    expect(html).toContain("<h2>本題</h2><p>保持する本文です。</p>");
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
    expect(html.match(/この記事の執筆者/g)).toHaveLength(2);
  });

  test.each([
    {
      name: "a child section before its heading",
      body: '<p>保持する本文です。</p><section class="author"><section><p>[old author image]</p></section><h2>この記事の執筆者</h2><p>Test Author</p><p>Content Strategist</p></section>',
      removed: "[old author image]",
    },
    {
      name: "a section that wraps the whole article",
      body: "<section><p>導入の段落です。</p><h2>本題</h2><p>保持する本文です。</p><h2>この記事の執筆者</h2><p>Test Author</p><p>[old author image]</p></section>",
      removed: "[old author image]",
    },
    {
      name: "a section that wraps the article, with text after it",
      body: "<section><p>導入の段落です。</p><h2>本題</h2><p>保持する本文です。</p><h2>この記事の執筆者</h2><p>Test Author</p><p>[old author image]</p></section><p>お問い合わせはこちら</p>",
      removed: "[old author image]",
      kept: "<p>保持する本文です。</p></section><p>お問い合わせはこちら</p>",
    },
    {
      name: "a section that wraps the article and begins with the author heading",
      body: "<section><h2>この記事の執筆者</h2><p>Test Author</p><p>[old author image]</p><h2>本題</h2><p>保持する本文です。</p></section>",
      removed: "[old author image]",
      kept: "<h2>本題</h2><p>保持する本文です。</p></section>",
    },
    {
      name: "a section that wraps the intro and the 要点 list, with no other heading",
      body: '<section><p>保持する本文です。</p><section class="aio-key-takeaways"><p>この記事の要点</p><ul><li>導入の要点</li></ul></section><h2>この記事の執筆者</h2><p>Test Author</p><p>[old author image]</p></section>',
      removed: "[old author image]",
      kept: "<li>導入の要点</li></ul></section></section>",
    },
  ])("replaces an AI-written author section in $name and keeps the body", ({ body, removed, kept }) => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: body,
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain("保持する本文です。");
    if (kept) {
      expect(html).toContain(kept);
    }
    expect(html).not.toContain(removed);
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
    expect(html.match(/この記事の執筆者/g)).toHaveLength(2);
  });

  test("keeps the article around an author heading that has a section of its own", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<section><p>保持する本文です。</p><section><h2>この記事の執筆者</h2></section><p>Test Author</p><p>Content Strategist</p></section>",
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain("<section><p>保持する本文です。</p>");
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
  });

  test("replaces a manual author profile section without removing nearby article sections", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<section><h2>Author profile</h2><p>Test Author</p>",
          "<p>Content Strategist</p><p>Old profile copy.</p></section>",
          "<section><h2>Next section</h2><p>Body continues.</p></section>",
        ].join(""),
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain('class="aio-author-block"');
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
    expect(html).not.toContain("Old profile copy.");
    expect(html).toContain("<h2>Next section</h2>");
    expect(html).toContain("Body continues.");
  });

  test("preserves article sections when the author name is only mentioned incidentally", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<section><h2>Interview evidence</h2>",
          "<p>Test Author explained the approval pattern during a field interview, ",
          "so this article evidence must stay.</p></section>",
          "<section><h2>Team role</h2>",
          "<p>A Content Strategist reviews the article operations workflow before publication.</p>",
          "</section>",
        ].join(""),
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html).toContain("Test Author explained the approval pattern");
    expect(html).toContain("A Content Strategist reviews the article operations workflow");
    expect(html).toContain('class="aio-author-block"');
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
  });

  test("supplements a bare author heading that has no author identity with the managed block", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<h2>本題</h2><p>Real content here.</p><h2>この記事の執筆者</h2>",
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "",
        },
      }),
    );

    expect(html).toContain('class="aio-author-block"');
    expect(html).toContain("Test Author");
    expect(html).toContain("Content Strategist");
    expect(html).toContain("Writes practical B2B content operations guides.");
    expect(html).toContain("<h2>本題</h2>");
    expect(html).toContain("Real content here.");
    // The orphan heading is replaced by the managed block (aria-label + h2), not duplicated.
    expect(html.match(/この記事の執筆者/g)).toHaveLength(2);
  });

  test("preserves body text after a bare author heading when adding the managed block", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<h2>本文セクション</h2><p>First paragraph.</p><h2>この記事の執筆者</h2><p>Unrelated closing note that must stay.</p>",
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "",
        },
      }),
    );

    expect(html).toContain("<p>Unrelated closing note that must stay.</p>");
    expect(html).toContain('class="aio-author-block"');
    expect(html).toContain("Test Author");
    expect(html.match(/この記事の執筆者/g)).toHaveLength(2);
  });

  test("appends the author block when the author name appears only incidentally", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<p>Test Author explained this approval pattern in an interview, but the article has no author profile yet.</p>",
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "",
        },
      }),
    );

    expect(html).toContain('class="aio-author-block"');
    expect(html.match(/Test Author/g)).toHaveLength(2);
  });

  test("does not duplicate a manually written author profile without the managed heading", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<section><p>Test Author</p><p>Content Strategist</p><p>Writes practical B2B content operations guides.</p></section>",
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "",
        },
      }),
    );

    expect(html).not.toContain('class="aio-author-block"');
    expect(html.match(/Test Author/g)).toHaveLength(1);
  });

  test("escapes author information before appending it", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        author: {
          name: 'Editor "quoted" <unsafe>',
          title: "Lead <Strategist>",
          bio: "<script>alert('author')</script>",
          imageUrl: "https://example.com/author.png?x=1&y=2",
        },
      }),
    );

    expect(html).toContain("Editor &quot;quoted&quot; &lt;unsafe&gt;");
    expect(html).toContain("Lead &lt;Strategist&gt;");
    expect(html).toContain("&lt;script&gt;alert(&#39;author&#39;)&lt;/script&gt;");
    expect(html).toContain("https://example.com/author.png?x=1&amp;y=2");
    expect(html).not.toContain("<script>alert");
  });

  test("replaces a managed author block that contains nested sections", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<h2>Main body</h2><p>Editorially approved body.</p>",
          '<section class="aio-author-block" aria-label="Author"><h2>Author</h2>',
          '<section class="legacy-author-layout"><p>Old nested author copy.</p></section>',
          "</section>",
          "<h2>Next body section</h2><p>Body continues after author.</p>",
        ].join("\n"),
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html.match(/class="aio-author-block"/g)).toHaveLength(1);
    expect(html).toContain("Editorially approved body.");
    expect(html).toContain("Body continues after author.");
    expect(html).not.toContain("Old nested author copy.");
    expect(html).toContain("Test Author");
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
  });

  test("replaces an unclosed managed author block without removing the next body heading", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<h2>Main body</h2><p>Editorially approved body.</p>",
          '<section class="aio-author-block" aria-label="Author"><h2>Author</h2>',
          "<p>Old unclosed author copy.</p>",
          "<h2>Next body section</h2><p>Body continues after author.</p>",
        ].join("\n"),
        author: {
          name: "Test Author",
          title: "Content Strategist",
          bio: "Writes practical B2B content operations guides.",
          imageUrl: "/uploads/authors/test-author.png",
        },
      }),
      {
        imageUrlResolver: (url) => `https://app.example.com${url}`,
      },
    );

    expect(html.match(/class="aio-author-block"/g)).toHaveLength(1);
    expect(html).toContain("Editorially approved body.");
    expect(html).toContain("<h2>Next body section</h2>");
    expect(html).toContain("Body continues after author.");
    expect(html).not.toContain("Old unclosed author copy.");
    expect(html).toContain('src="https://app.example.com/uploads/authors/test-author.png"');
  });

  test("appends the AI sources as a 参考資料・出典 block at the end of the article", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
      }),
    );

    expect(html).toContain('class="aio-source-block"');
    expect(html).toContain('aria-label="参考資料・出典" style="margin-top:40px;"><h2>参考資料・出典</h2>');
    expect(html).toContain(
      '<p>Reference page<br />（<a href="https://example.com/reference" target="_blank" rel="noopener noreferrer">参照ページ</a>）</p>',
    );
    // usage_notes is an editor-facing note; the published list shows only the label and link.
    expect(html).not.toContain("Used for workflow framing.");
    expect(html.trim().endsWith("</section>")).toBe(true);
    expect(html.lastIndexOf("aio-source-block")).toBeGreaterThan(html.lastIndexOf("aio-author-block"));
  });

  test("prints publisher and title as 機関名「資料名」 in the source block", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/reference",
              publisher: "中小企業庁",
              title: "経営改善計画策定支援",
              usage_notes: "制度の対象者の説明に使用",
            },
          ],
        },
      }),
    );

    expect(html).toContain(
      '<p>中小企業庁「経営改善計画策定支援」<br />（<a href="https://example.com/reference" target="_blank" rel="noopener noreferrer">参照ページ</a>）</p>',
    );
    expect(html).not.toContain("制度の対象者の説明に使用");
  });

  test("does not duplicate source URLs that are already visible in the body", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: '<p>出典: <a href="https://example.com/reference">Reference page</a></p>',
      }),
    );

    expect(html.match(/https:\/\/example\.com\/reference/g)).toHaveLength(1);
    expect(html).not.toContain('class="aio-source-block"');
  });

  test("adds a publishable source link when the body contains only a plain URL", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>出典: https://example.com/reference</p>",
      }),
    );

    expect(html).toContain('class="aio-source-block"');
    expect(html).toContain('href="https://example.com/reference"');
  });

  test("does not duplicate source URLs when the saved source keeps a leading www prefix", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: '<p>Source: <a href="https://example.com/reference">Reference page</a></p>',
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://www.example.com/reference/",
              title: "Reference page",
              usage_notes: "Used for workflow framing.",
            },
          ],
        },
        fetchedReferences: [],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
        },
      }),
    );

    expect(html.match(/https:\/\/example\.com\/reference/g)).toHaveLength(1);
    expect(html).not.toContain("https://www.example.com/reference");
    expect(html).not.toContain('class="aio-source-block"');
  });

  test("escapes source titles before appending them and never prints usage notes", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/unsafe?x=1&y=2",
              title: 'Reference "quoted" <unsafe>',
              usage_notes: "<script>alert('x')</script>",
            },
          ],
        },
      }),
    );

    expect(html).toContain("https://example.com/unsafe?x=1&amp;y=2");
    expect(html).toContain("Reference &quot;quoted&quot; &lt;unsafe&gt;");
    expect(html).not.toContain("alert(");
    expect(html).not.toContain("<script>alert");
  });

  test("replaces a managed source block that contains nested sections", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<h2>Main body</h2><p>Editorially approved body.</p>",
          '<section class="aio-source-block" aria-label="Sources"><h2>Sources</h2>',
          '<section class="legacy-source-layout"><p>Old nested source note.</p></section>',
          "</section>",
          "<h2>Next body section</h2><p>Body continues after sources.</p>",
        ].join("\n"),
      }),
    );

    expect(html.match(/class="aio-source-block"/g)).toHaveLength(1);
    expect(html).toContain("Editorially approved body.");
    expect(html).toContain("Body continues after sources.");
    expect(html).not.toContain("Old nested source note.");
    expect(html).toContain('href="https://example.com/reference"');
  });

  test("replaces an unclosed managed source block without removing the next body heading", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: [
          "<h2>Main body</h2><p>Editorially approved body.</p>",
          '<section class="aio-source-block" aria-label="Sources"><h2>Sources</h2>',
          "<p>Old unclosed source note.</p>",
          "<h2>Next body section</h2><p>Body continues after sources.</p>",
        ].join("\n"),
      }),
    );

    expect(html.match(/class="aio-source-block"/g)).toHaveLength(1);
    expect(html).toContain("Editorially approved body.");
    expect(html).toContain("<h2>Next body section</h2>");
    expect(html).toContain("Body continues after sources.");
    expect(html).not.toContain("Old unclosed source note.");
    expect(html).toContain('href="https://example.com/reference"');
  });

  test("keeps fallback reference links without exposing acquisition notes", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [],
        },
        fetchedReferences: [
          {
            url: "https://example.com/fetched/",
            title: "Fetched reference",
            text: "Fetched reference text",
            ok: true,
            sourceType: "url",
          },
        ],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [
            {
              id: "input-ref",
              url: "https://example.com/input",
              text: "Manual reference note",
            },
          ],
        },
      }),
    );

    expect(html).toContain('class="aio-source-block"');
    expect(html).toContain('href="https://example.com/fetched"');
    expect(html).toContain("Fetched reference");
    expect(html).toContain('href="https://example.com/input"');
    expect(html).not.toContain("参照URLから本文を取得しました。");
    expect(html).not.toContain("入力フォームの参照情報です。");
  });

  test("does not list registered competitor articles in 参考資料・出典", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [],
        },
        fetchedReferences: [],
        fetchedCompetitors: [
          {
            url: "https://competitor.example.com/fetched/",
            title: "Fetched competitor",
            text: "Fetched competitor text",
            ok: true,
            sourceType: "url",
          },
        ],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
          competitors: [
            {
              id: "input-competitor",
              url: "https://competitor.example.com/input",
              text: "Manual competitor note",
            },
          ],
        },
        competitorResearch: {
          summary: "Competitor research summary",
          queries: ["aio competitor"],
          insights: [
            {
              url: "https://competitor.example.com/researched",
              title: "Researched competitor",
              majorPoints: ["Point"],
              differentiationPoints: ["Difference"],
              recommendations: ["Recommendation"],
            },
          ],
        },
      }),
    );

    // Competitor articles inform comparison axes but are not sources of the article.
    expect(html).not.toContain('class="aio-source-block"');
    expect(html).not.toContain("competitor.example.com");
    expect(html).not.toContain("Fetched competitor");
    expect(html).not.toContain("Researched competitor");
    expect(html).not.toContain("競合URLから本文を取得しました。");
    expect(html).not.toContain("入力フォームの競合情報です。");
    expect(html).not.toContain("AI競合調査で参照した競合情報です。");
  });

  test("removes exact acquisition-process notes from the public body without deleting reader content", () => {
    const draft = createSampleDraft({
      editedBodyHtml:
        "<p>参照URLから本文を取得しました。</p><p>読者が判断するための条件は本文に残します。競合URLから本文を取得しました。</p>",
      images: [],
      author: { name: "", title: "", bio: "", imageUrl: "" },
      faqItems: [],
    });

    const html = buildDraftArticleHtml(draft);

    expect(html).not.toMatch(/参照URLから本文を取得|競合URLから本文を取得/);
    expect(html).toContain("読者が判断するための条件は本文に残します。");
  });

  test("publishes only explicitly used AI sources when that list is available", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        fetchedReferences: [
          {
            url: "https://example.com/fetched-but-unused",
            title: "Fetched but unused",
            text: "Fetched text",
            ok: true,
            evidenceUsable: true,
            sourceType: "url",
          },
        ],
        fetchedCompetitors: [
          {
            url: "https://example.com/competitor-but-unused",
            title: "Competitor but unused",
            text: "Competitor text",
            ok: true,
            evidenceUsable: true,
            sourceType: "url",
          },
        ],
      }),
    );

    expect(html).toContain('href="https://example.com/reference"');
    expect(html).not.toContain("https://example.com/fetched-but-unused");
    expect(html).not.toContain("https://example.com/competitor-but-unused");
  });

  test("does not restore failed or unusable fetched URLs through the legacy input fallback", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Legacy body.</p>",
        aiResult: { ...createSampleDraft().aiResult, sources: [] },
        fetchedReferences: [
          {
            url: "https://example.com/mojibake",
            title: "Broken source",
            ok: true,
            evidenceUsable: false,
            reason: "文字化けのため記事根拠には使用しません。",
            sourceType: "url",
          },
        ],
        fetchedCompetitors: [
          {
            url: "https://example.com/failed",
            ok: false,
            reason: "取得失敗",
            sourceType: "url",
          },
        ],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [{ id: "ref", url: "https://example.com/mojibake", text: "" }],
          competitors: [{ id: "comp", url: "https://example.com/failed", text: "" }],
        },
      }),
    );

    expect(html).not.toContain("https://example.com/mojibake");
    expect(html).not.toContain("https://example.com/failed");
    expect(html).not.toContain('class="aio-source-block"');
  });

  test("does not publish an AI-declared source that the fetch result marked unusable", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/mojibake",
              title: "Broken source",
              usage_notes: "The model declared this despite the failed evidence check.",
            },
          ],
        },
        fetchedReferences: [
          {
            url: "https://example.com/mojibake",
            title: "Broken source",
            ok: true,
            evidenceUsable: false,
            reason: "文字化けのため記事根拠には使用しません。",
            sourceType: "url",
          },
        ],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [{ id: "ref", url: "https://example.com/mojibake", text: "" }],
        },
      }),
    );

    expect(html).not.toContain("https://example.com/mojibake");
    expect(html).not.toContain('class="aio-source-block"');
  });

  test.each([
    { declared: false, ok: false },
    { declared: false, ok: true },
    { declared: true, ok: false },
    { declared: true, ok: true },
  ])("excludes canonical source conflicts from either fetched list: %j", ({ declared, ok }) => {
    const successful = { url: "https://example.com/reference", ok: true, evidenceUsable: true, sourceType: "url" as const };
    const unusable = { url: "http://www.example.com/reference/?utm_source=review", ok, evidenceUsable: false, sourceType: "url" as const };
    const safe = { url: "https://example.com/safe", ok: true, sourceType: "url" as const };
    for (const [reference, competitor] of [[successful, unusable], [unusable, successful]]) {
      const draft = createSampleDraft({
        editedBodyHtml: "<p>Body.</p>",
        faqItems: [],
        author: {},
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: declared ? [
            { url: successful.url, title: "Conflicted source", usage_notes: "" },
            { url: safe.url, title: "Safe source", usage_notes: "" },
          ] : [],
        },
        fetchedReferences: [reference, safe],
        fetchedCompetitors: [competitor],
        inputPayload: { ...createSampleDraft().inputPayload, references: [], competitors: [] },
      });
      const html = buildDraftArticleHtml(draft);

      expect(html).not.toContain(successful.url);
      expect(html).not.toContain(unusable.url);
      expect(html).toContain('href="https://example.com/safe"');
    }
  });

  test.each([
    '<!-- <a href="https://example.com/reference">Source</a> -->',
    '<a href="/contact" data-href="https://example.com/reference">Contact us.</a>',
  ])("appends a real source link when the edited body only has a false match: %s", (body) => {
    const html = buildDraftArticleHtml(createSampleDraft({ editedBodyHtml: body, faqItems: [], author: {} }));

    expect(html).toContain('class="aio-source-block"');
    expect(html).toContain('href="https://example.com/reference"');
  });

  test("deduplicates AI, fetched, input, and competitor source URLs after normalization", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        fetchedReferences: [
          {
            url: "https://www.example.com/reference/?utm_source=newsletter&utm_campaign=aio",
            title: "Fetched www duplicate",
            text: "Fetched reference text",
            ok: true,
            sourceType: "url",
          },
        ],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [
            {
              id: "input-ref",
              url: "http://example.com/reference",
              text: "Manual reference note",
            },
          ],
          competitors: [
            {
              id: "input-competitor",
              url: "https://www.example.com/reference/?gclid=tracking-value",
              text: "Manual competitor note",
            },
          ],
        },
        fetchedCompetitors: [
          {
            url: "https://www.example.com/reference/?fbclid=tracking-value",
            title: "Fetched competitor www duplicate",
            text: "Fetched competitor text",
            ok: true,
            sourceType: "url",
          },
        ],
        competitorResearch: {
          summary: "Competitor research summary",
          queries: ["aio competitor"],
          insights: [
            {
              url: "https://www.example.com/reference/?msclkid=tracking-value",
              title: "Researched www duplicate",
              majorPoints: ["Point"],
              differentiationPoints: ["Difference"],
              recommendations: ["Recommendation"],
            },
          ],
        },
      }),
    );

    expect(html.match(/https:\/\/example\.com\/reference/g)).toHaveLength(1);
    expect(html).toContain("Reference page");
    expect(html).not.toContain("http://example.com/reference");
    expect(html).not.toContain("https://www.example.com/reference");
    expect(html).not.toContain("utm_source");
    expect(html).not.toContain("gclid");
    expect(html).not.toContain("fbclid");
    expect(html).not.toContain("msclkid");
    expect(html).not.toContain("Fetched www duplicate");
    expect(html).not.toContain("Fetched competitor www duplicate");
    expect(html).not.toContain("Researched www duplicate");
  });

  test("keeps source URLs with meaningful query parameters separate", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml: "<p>Body only.</p>",
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/reference?id=primary&utm_source=newsletter",
              title: "Primary reference",
              usage_notes: "Used for the primary source.",
            },
            {
              url: "https://example.com/reference?id=secondary&utm_source=newsletter",
              title: "Secondary reference",
              usage_notes: "Used for the secondary source.",
            },
          ],
        },
        fetchedReferences: [],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
        },
      }),
    );

    expect(html).toContain('href="https://example.com/reference?id=primary&amp;utm_source=newsletter"');
    expect(html).toContain(
      'href="https://example.com/reference?id=secondary&amp;utm_source=newsletter"',
    );
    expect(html).toContain("Primary reference");
    expect(html).toContain("Secondary reference");
  });

  test("does not duplicate a visible meaningful source URL when only tracking parameters differ", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          '<p>Source: <a href="https://example.com/reference?id=primary">Primary reference</a></p>',
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/reference?id=primary&utm_source=newsletter",
              title: "Primary reference",
              usage_notes: "Used for the primary source.",
            },
          ],
        },
        fetchedReferences: [],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
        },
      }),
    );

    expect(html.match(/https:\/\/example\.com\/reference\?id=primary/g)).toHaveLength(1);
    expect(html).not.toContain("utm_source");
    expect(html).not.toContain('class="aio-source-block"');
  });

  test("does not duplicate a visible source URL when meaningful query parameters are reordered", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          '<p>Source: <a href="https://example.com/reference?page=1&id=primary">Primary reference</a></p>',
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/reference?id=primary&page=1&utm_source=newsletter",
              title: "Primary reference",
              usage_notes: "Used for the primary source.",
            },
          ],
        },
        fetchedReferences: [],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
        },
      }),
    );

    expect(html.match(/https:\/\/example\.com\/reference\?page=1&amp;id=primary/g)).toHaveLength(1);
    expect(html).not.toContain("utm_source");
    expect(html).not.toContain('class="aio-source-block"');
  });

  test("does not duplicate an escaped visible source URL when meaningful query parameters are reordered", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          '<p>Source: <a href="https://example.com/reference?page=1&amp;id=primary">Primary reference</a></p>',
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/reference?id=primary&page=1&utm_source=newsletter",
              title: "Primary reference",
              usage_notes: "Used for the primary source.",
            },
          ],
        },
        fetchedReferences: [],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
        },
      }),
    );

    expect(html.match(/https:\/\/example\.com\/reference\?page=1&amp;id=primary/g)).toHaveLength(1);
    expect(html).not.toContain("utm_source");
    expect(html).not.toContain('class="aio-source-block"');
  });

  test("does not duplicate a numeric-escaped visible source URL when meaningful query parameters are reordered", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          '<p>Source: <a href="https://example.com/reference?page=1&#038;id=primary">Primary reference</a></p>',
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/reference?id=primary&page=1&utm_source=newsletter",
              title: "Primary reference",
              usage_notes: "Used for the primary source.",
            },
          ],
        },
        fetchedReferences: [],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
        },
      }),
    );

    expect(html.match(/https:\/\/example\.com\/reference\?page=1&#038;id=primary/g)).toHaveLength(1);
    expect(html).not.toContain("utm_source");
    expect(html).not.toContain('class="aio-source-block"');
  });

  test("appends a real source link when the URL appears only inside escaped markup", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          "<p>Source: &lt;a href=&quot;https://example.com/reference?page=1&amp;id=primary&quot;&gt;Primary reference&lt;/a&gt;</p>",
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "https://example.com/reference?id=primary&page=1&utm_source=newsletter",
              title: "Primary reference",
              usage_notes: "Used for the primary source.",
            },
          ],
        },
        fetchedReferences: [],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
        },
      }),
    );

    expect(html).toContain(
      "&lt;a href=&quot;https://example.com/reference?page=1&amp;id=primary&quot;&gt;",
    );
    expect(html).toContain('class="aio-source-block"');
    expect(html).toContain(
      'href="https://example.com/reference?id=primary&amp;page=1&amp;utm_source=newsletter"',
    );
  });

  test("normalizes escaped quote decorations in source URL values before source block dedupe", () => {
    const html = buildDraftArticleHtml(
      createSampleDraft({
        editedBodyHtml:
          '<p>Source: <a href="https://example.com/reference?page=1&id=primary">Primary reference</a></p>',
        aiResult: {
          ...createSampleDraft().aiResult,
          sources: [
            {
              url: "&quot;https://example.com/reference?id=primary&amp;page=1&utm_source=newsletter&quot;",
              title: "Primary reference",
              usage_notes: "Used for the primary source.",
            },
          ],
        },
        fetchedReferences: [],
        inputPayload: {
          ...createSampleDraft().inputPayload,
          references: [],
        },
      }),
    );

    expect(html.match(/https:\/\/example\.com\/reference\?page=1&amp;id=primary/g)).toHaveLength(1);
    expect(html).not.toContain("utm_source");
    expect(html).not.toContain("&quot;");
    expect(html).not.toContain('class="aio-source-block"');
  });

  describe("12/14 paste format", () => {
    const referenceUrl = "https://example.com/reference";
    const declaredSource = {
      url: referenceUrl,
      publisher: "中小企業庁",
      title: "経営改善計画策定支援",
      usage_notes: "計画策定の条件を確認した。",
    };

    test("orders the export as body, よくある質問（FAQ）, author, and 参考資料・出典", () => {
      const draft = createSampleDraft({
        editedBodyHtml: "<h2>資金繰りの確認</h2><p>計画を先に作ります。</p>",
        faqItems: [{ question: "計画はいつ作りますか？", answer: "申し込みの前に作ります。" }],
        images: [],
        author: { name: "編集部", bio: "資金調達の記事を担当しています。" },
      });
      draft.aiResult = { ...draft.aiResult, sources: [declaredSource] };

      const html = buildDraftArticleHtml(draft);
      const body = html.indexOf("<h2>資金繰りの確認</h2>");
      const faq = html.indexOf('<section class="aio-faq-block" aria-label="よくある質問（FAQ）" style="margin-top:40px;"><h2>よくある質問（FAQ）</h2>');
      const author = html.indexOf('<section class="aio-author-block" aria-label="この記事の執筆者" style="margin-top:40px;"><h2>この記事の執筆者</h2>');
      const sources = html.indexOf('<section class="aio-source-block" aria-label="参考資料・出典" style="margin-top:40px;"><h2>参考資料・出典</h2>');

      expect(body).toBe(0);
      expect(faq).toBeGreaterThan(body);
      expect(author).toBeGreaterThan(faq);
      expect(sources).toBeGreaterThan(author);
      expect(html).toContain("<h3>計画はいつ作りますか？</h3>");
      expect(html).toContain("<p>申し込みの前に作ります。</p>");
      expect(html.trimEnd().endsWith("</section>")).toBe(true);
      expect(html).toContain(
        `<p>中小企業庁「経営改善計画策定支援」<br />（<a href="${referenceUrl}" target="_blank" rel="noopener noreferrer">参照ページ</a>）</p>`,
      );
      expect(html).not.toContain("計画策定の条件を確認した。");
    });

    test("exports tables with portable inline styles that survive sanitizing", () => {
      const html = buildDraftArticleHtml(
        createSampleDraft({
          editedBodyHtml:
            '<h2>比較</h2><table style="color:red"><thead><tr><th>比較軸</th><th>融資</th><th>ファクタリング</th></tr></thead><tbody><tr><td>入金時期</td><td>審査後</td><td>早い</td></tr><tr><td>返済</td><td>あり</td><td>なし</td></tr></tbody></table>',
          faqItems: [],
          images: [],
          author: {},
        }),
      );

      expect(html).toContain('<div class="aio-table-scroll" style="overflow:auto;margin:0 0 1.5em;"><table style="width:100%;border-collapse:collapse;margin:0;min-width:420px;">');
      expect(html).toMatch(/<th style="[^"]*background-color:#1e3a5f;color:#ffffff;font-weight:bold;[^"]*">比較軸<\/th>/);
      expect(html).toMatch(/<td style="[^"]*background-color:#ffffff;[^"]*">入金時期<\/td>/);
      expect(html).toMatch(/<td style="[^"]*background-color:#f1f5f9;[^"]*">返済<\/td>/);
      expect(html).not.toContain("color:red");
      expect(buildDraftArticleHtml(createSampleDraft({ editedBodyHtml: html, faqItems: [], images: [], author: {} })))
        .toBe(html);
    });

    test.each([
      { name: "an earlier article", title: "<h2>要点</h2>" },
      { name: "a new article", title: "<p>この記事の要点</p>" },
    ])("exports the 要点 list of $name as a box that no theme numbers as a heading", ({ title }) => {
      const draft = createSampleDraft({
        editedBodyHtml: `<p>計画を先に作ります。</p><section class="aio-key-takeaways">${title}<ul><li>資金繰り表を用意する</li></ul></section><h2>資金繰りの確認</h2><p>入金日を並べます。</p>`,
        faqItems: [{ question: "計画はいつ作りますか？", answer: "申し込みの前に作ります。" }],
        images: [],
        author: {},
      });
      draft.aiResult = { ...draft.aiResult, sources: [declaredSource] };

      const html = buildDraftArticleHtml(draft);

      expect(html).toContain(
        '<section class="aio-key-takeaways" style="background-color:#eaeaea;padding:24px;margin:30px 0;border-radius:4px;"><p style="font-size:18px;font-weight:bold;margin:0 0 12px;padding-bottom:10px;border-bottom:1px solid #cccccc;">この記事の要点</p><ul style="background:transparent;margin:0;padding:0 0 0 20px;"><li>資金繰り表を用意する</li></ul></section>',
      );
      expect([...html.matchAll(/<h2>(.*?)<\/h2>/g)].map((match) => match[1])).toEqual([
        "資金繰りの確認",
        "よくある質問（FAQ）",
        "参考資料・出典",
      ]);
      expect(buildDraftArticleHtml({ ...draft, editedBodyHtml: html })).toBe(html);
    });

    test("moves a 参考資料 section written in the body into the end-of-article block", () => {
      const draft = createSampleDraft({
        editedBodyHtml:
          `<h2>資金繰りの確認</h2><p>計画を先に作ります。</p><h2>参考資料</h2><ul><li><a href="${referenceUrl}">中小企業庁「経営改善計画策定支援」</a></li></ul>`,
        faqItems: [],
        images: [],
        author: {},
      });
      draft.aiResult = { ...draft.aiResult, sources: [] };

      const html = buildDraftArticleHtml(draft);

      expect(html).not.toContain("<h2>参考資料</h2>");
      expect(html.match(new RegExp(`href="${referenceUrl}"`, "g"))).toHaveLength(1);
      expect(html).toContain("<p>中小企業庁「経営改善計画策定支援」<br />（<a");
      expect(html.indexOf("<h2>参考資料・出典</h2>")).toBeGreaterThan(html.indexOf("計画を先に作ります。"));
    });

    test("drops a registered competitor article from a body source section", () => {
      const competitorUrl = "https://competitor.example.com/article";
      const draft = createSampleDraft({
        editedBodyHtml: `<h2>本文</h2><p>計画を先に作ります。</p><h2>出典</h2><ul><li><a href="${competitorUrl}">競合「比較記事」</a></li><li><a href="${referenceUrl}">中小企業庁「経営改善計画策定支援」</a></li></ul>`,
        faqItems: [],
        images: [],
        author: {},
      });
      draft.aiResult = { ...draft.aiResult, sources: [] };
      draft.inputPayload = {
        ...draft.inputPayload,
        competitors: [{ id: "competitor-1", url: competitorUrl, text: "" }],
      };

      const html = buildDraftArticleHtml(draft);

      expect(html).not.toContain(competitorUrl);
      expect(html).not.toContain("<h2>出典</h2>");
      expect(html).toContain("中小企業庁「経営改善計画策定支援」");
    });

    test("does not list a body source whose fetch was unusable and keeps the usable one", () => {
      const unusableUrl = "https://example.com/broken";
      const draft = createSampleDraft({
        editedBodyHtml: `<h2>本文</h2><p>計画を先に作ります。</p><h2>出典</h2><ul><li><a href="${unusableUrl}">機関「読めなかった資料」</a></li><li><a href="${referenceUrl}">中小企業庁「経営改善計画策定支援」</a></li></ul>`,
        faqItems: [],
        images: [],
        author: {},
        fetchedReferences: [
          { url: referenceUrl, title: "Reference page", text: "AIO reference text", ok: true, sourceType: "url" },
          { url: unusableUrl, title: "Broken", text: "", ok: true, evidenceUsable: false, sourceType: "url" },
        ],
      });
      draft.aiResult = { ...draft.aiResult, sources: [] };

      const html = buildDraftArticleHtml(draft);

      expect(html).not.toContain(unusableUrl);
      expect(html).not.toContain("読めなかった資料");
      expect(html).not.toContain("<h2>出典</h2>");
      expect(html).toContain("中小企業庁「経営改善計画策定支援」");
    });

    test("keeps a ninth source from the body and its edited label", () => {
      const declared = Array.from({ length: 8 }, (_, index) => ({
        url: `https://example.com/source-${index + 1}`,
        publisher: "機関",
        title: `資料${index + 1}`,
        usage_notes: "",
      }));
      const ninthUrl = "https://example.org/ninth";
      const draft = createSampleDraft({
        editedBodyHtml: `<h2>本文</h2><p>計画を先に作ります。</p><h2>参考資料</h2><ul><li><a href="${ninthUrl}">金融庁「資金繰り支援」</a></li></ul>`,
        faqItems: [],
        images: [],
        author: {},
      });
      draft.aiResult = { ...draft.aiResult, sources: declared };

      const listed = collectDraftSourceList(draft);
      expect(listed.map((source) => source.url)).toEqual([...declared.map((source) => source.url), ninthUrl]);

      draft.aiResult = {
        ...draft.aiResult,
        sources: updateDeclaredSourceLabel(declared, listed, listed[8], { title: "資金繰り支援の概要" }),
      };
      const html = buildDraftArticleHtml(draft);

      expect(html).toContain(`href="${ninthUrl}"`);
      expect(html).toContain("金融庁「資金繰り支援の概要」");
      expect(html).not.toContain("金融庁「資金繰り支援」<br");
    });

    test("lists the export's sources and marks one the body already links", () => {
      const draft = createSampleDraft({
        editedBodyHtml: `<h2>本文</h2><p><a href="${referenceUrl}">策定支援の案内</a>を確認します。</p>`,
        faqItems: [],
        images: [],
        author: {},
      });
      draft.aiResult = {
        ...draft.aiResult,
        sources: [declaredSource, { url: "https://example.org/guide", publisher: "金融庁", title: "資金繰り支援", usage_notes: "" }],
      };

      const list = collectDraftSourceList(draft);

      expect(list.map((source) => [source.url, source.linkedInBody])).toEqual([
        [referenceUrl, true],
        ["https://example.org/guide", false],
      ]);
      expect(buildDraftArticleHtml(draft)).toContain("金融庁「資金繰り支援」");
      expect(buildDraftArticleHtml(draft)).not.toContain("中小企業庁「経営改善計画策定支援」");
    });
  });
});
