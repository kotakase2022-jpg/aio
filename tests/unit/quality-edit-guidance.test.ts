import { describe, expect, it } from "vitest";

import { qualityCheckEditGuidance } from "@/lib/quality-edit-guidance";
import { extractQualityCheckIds } from "../helpers/quality-check-ids";

describe("qualityCheckEditGuidance", () => {
  it("does not fall back to generic guidance for current quality check IDs", () => {
    const fallback = qualityCheckEditGuidance("future-quality-check");
    const currentIds = [
      ...extractQualityCheckIds("src/lib/article-quality.ts"),
      ...extractQualityCheckIds("src/lib/title-quality.ts"),
      ...extractQualityCheckIds("src/lib/faq-quality.ts"),
      ...extractQualityCheckIds("src/lib/meta-description-quality.ts"),
      ...extractQualityCheckIds("src/lib/image-alt-quality.ts"),
    ];

    expect(currentIds).not.toHaveLength(0);
    expect(currentIds.filter((id) => qualityCheckEditGuidance(id) === fallback)).toEqual([]);
  });

  it("gives specific guidance for article quality checks that need human editing", () => {
    const expectations = [
      ["concrete-detail", "数字、現場例、判断基準、失敗例"],
      ["editorial-evidence", "編集者が確認した記事"],
      ["structured-elements", "箇条書きとFAQ"],
      ["unsupported-claims", "強い断定"],
      ["source-awareness", "未確認の解釈"],
      ["theme-keyword-reflection", "入力テーマ・キーワード"],
      ["primary-info-reflection", "一次情報で確認できる経験"],
      ["cta-reflection", "記事末尾の自然な次アクション"],
      ["generic-opening-density", "冒頭400字以内の汎用句"],
    ] as const;

    for (const [checkId, expectedText] of expectations) {
      const guidance = qualityCheckEditGuidance(checkId);

      expect(guidance).toContain("修正先: 本文HTML");
      expect(guidance).toContain(expectedText);
      expect(guidance).not.toContain("一般論を減らし");
    }
  });

  it("asks editors for an intro and fuller sections, not for keyword quotas or stock verbs", () => {
    const answerFirst = qualityCheckEditGuidance("answer-first");
    const sections = qualityCheckEditGuidance("section-specificity");
    const verbose = qualityCheckEditGuidance("verbose-ai-phrasing");

    expect(answerFirst).toContain("最初の見出しの前に、読者がまず知りたい答えや最初に判断することを2〜3文で書きます");
    expect(answerFirst).toContain("「結論」「つまり」などの決まった語は要りません");
    expect(sections).toContain("本文が短いH2/H3に、その見出しで読者が知りたい説明や具体例を書き足します");
    expect(sections).not.toContain("2つ以上");
    expect(verbose).toContain("「〜できます」のように文に合った短い述語に直します");
    expect(verbose).not.toMatch(/確認します|分けます|判断します/);
  });

  it("gives specific guidance for meta description checks", () => {
    const guidance = qualityCheckEditGuidance("meta-description-specificity");

    expect(guidance).toContain("修正先: メタディスクリプション");
    expect(guidance).toContain("記事固有の判断軸");
    expect(guidance).not.toContain("本文HTML");
  });

  it("gives specific guidance for image alt checks", () => {
    const guidance = qualityCheckEditGuidance("image-alt-specificity");

    expect(guidance).toContain("修正先: 生成画像");
    expect(guidance).toContain("記事テーマ");
    expect(guidance).not.toContain("本文HTML");
  });
});
