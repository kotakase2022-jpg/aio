import {
  qualityRegenerationAction,
  UNKNOWN_QUALITY_REGENERATION_ACTION,
} from "@/lib/quality-regeneration-action";
import { describe, expect, test } from "vitest";
import { extractQualityCheckIds } from "../helpers/quality-check-ids";

function duplicateIds(ids: string[]) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const id of ids) {
    if (seen.has(id)) {
      duplicates.add(id);
    }
    seen.add(id);
  }

  return Array.from(duplicates);
}

function idsWithoutActions(ids: string[]) {
  return ids.filter((id) => !qualityRegenerationAction(id).trim());
}

function idsUsingFallback(ids: string[]) {
  return ids.filter((id) => qualityRegenerationAction(id) === UNKNOWN_QUALITY_REGENERATION_ACTION);
}

function currentQualityCheckIds() {
  return [
    ...extractQualityCheckIds("src/lib/article-quality.ts"),
    ...extractQualityCheckIds("src/lib/title-quality.ts"),
    ...extractQualityCheckIds("src/lib/faq-quality.ts"),
    ...extractQualityCheckIds("src/lib/meta-description-quality.ts"),
    ...extractQualityCheckIds("src/lib/image-alt-quality.ts"),
  ];
}

describe("quality regeneration action coverage", () => {
  test("extracts non-empty unique quality check IDs from every quality evaluator", () => {
    const idsByFile = {
      "src/lib/article-quality.ts": extractQualityCheckIds("src/lib/article-quality.ts"),
      "src/lib/title-quality.ts": extractQualityCheckIds("src/lib/title-quality.ts"),
      "src/lib/faq-quality.ts": extractQualityCheckIds("src/lib/faq-quality.ts"),
      "src/lib/meta-description-quality.ts": extractQualityCheckIds(
        "src/lib/meta-description-quality.ts",
      ),
      "src/lib/image-alt-quality.ts": extractQualityCheckIds("src/lib/image-alt-quality.ts"),
    };

    for (const [path, ids] of Object.entries(idsByFile)) {
      expect(ids, `${path} should expose quality check IDs`).not.toHaveLength(0);
      expect(duplicateIds(ids), `${path} should not contain duplicate quality check IDs`).toEqual(
        [],
      );
    }
  });

  test("ignores unrelated id properties outside quality-check objects", () => {
    const ids = extractQualityCheckIds("src/lib/server/article-generation.ts");

    expect(ids).toEqual([]);
  });

  test("covers every article quality check with a concrete regeneration action", () => {
    const articleQualityIds = extractQualityCheckIds("src/lib/article-quality.ts");

    expect(idsWithoutActions(articleQualityIds)).toEqual([]);
  });

  test("covers title, meta description, image alt, and FAQ quality checks through their regeneration action prefixes", () => {
    const titleQualityIds = extractQualityCheckIds("src/lib/title-quality.ts");
    const metaQualityIds = extractQualityCheckIds("src/lib/meta-description-quality.ts");
    const imageAltQualityIds = extractQualityCheckIds("src/lib/image-alt-quality.ts");
    const faqQualityIds = extractQualityCheckIds("src/lib/faq-quality.ts");

    expect(idsWithoutActions(titleQualityIds)).toEqual([]);
    expect(idsWithoutActions(metaQualityIds)).toEqual([]);
    expect(idsWithoutActions(imageAltQualityIds)).toEqual([]);
    expect(idsWithoutActions(faqQualityIds)).toEqual([]);
  });

  test("keeps meta description regeneration focused on search-result usefulness", () => {
    const action = qualityRegenerationAction("meta-description-specificity");

    expect(action).toContain("メタディスクリプション");
    expect(action).toContain("50〜160文字");
    expect(action).toContain("記事固有の判断軸");
  });

  test("keeps image alt regeneration focused on concrete article context", () => {
    const action = qualityRegenerationAction("image-alt-specificity");

    expect(action).toContain("画像alt");
    expect(action).toContain("hero image");
    expect(action).toContain("記事テーマ");
  });

  test("uses specialized regeneration actions for all current quality check IDs", () => {
    expect(idsUsingFallback(currentQualityCheckIds())).toEqual([]);
  });

  test("keeps generic phrase regeneration tied to concrete replacement material", () => {
    const action = qualityRegenerationAction("generic-phrases");

    expect(action).toContain("わかりやすく解説");
    expect(action).toContain("today's fast-paced digital landscape");
    expect(action).toContain("today's rapidly evolving landscape");
    expect(action).toContain("comprehensive guide");
    expect(action).toContain("delve into");
    expect(action).toContain("navigate the complexities");
    expect(action).toContain("unlock the potential");
    expect(action).toContain("in conclusion");
    expect(action).toContain("it is worth noting that");
    expect(action).toContain("at the end of the day");
    expect(action).toContain("参照元の事実");
    expect(action).toContain("一次情報");
    expect(action).toContain("判断基準");
  });

  test("keeps generic opening density regeneration focused on first-party context", () => {
    const action = qualityRegenerationAction("generic-opening-density");

    expect(action).toContain("冒頭400字以内");
    expect(action).toContain("一次情報");
    expect(action).toContain("現場で見た条件");
  });

  test("keeps generic opening frame regeneration focused away from English boilerplate", () => {
    const action = qualityRegenerationAction("generic-opening-frame");

    expect(action).toContain("結論");
    expect(action).toContain("入力で確認できる具体的な経験");
    expect(action).not.toContain("現場観察");
    expect(action).toContain("today's fast-paced digital landscape");
    expect(action).toContain("ever-evolving landscape");
  });

  test("asks the model for an intro and fuller sections, not for keyword quotas or stock verbs", () => {
    const answerFirst = qualityRegenerationAction("answer-first");
    const sections = qualityRegenerationAction("section-specificity");
    const verbose = qualityRegenerationAction("verbose-ai-phrasing");

    expect(answerFirst).toContain("最初の見出しの前に、読者がまず知りたい答えや最初に判断することを2〜3文の導入として書き");
    expect(answerFirst).toContain("背景説明や前置きから始めない");
    expect(answerFirst).not.toContain("結論、定義");
    expect(sections).toContain("本文が短いH2/H3に、その見出しで読者が知りたい説明や具体例を、自然な文で書き足す");
    expect(sections).not.toContain("2つ以上");
    expect(verbose).toContain("「〜できます」のように文に合った短い述語に直し");
    expect(verbose).not.toMatch(/確認します|分けます|判断します/);
  });

  test("keeps an explicit non-empty fallback action for future quality checks", () => {
    const fallback = qualityRegenerationAction("future-quality-check");

    expect(fallback).toBe(UNKNOWN_QUALITY_REGENERATION_ACTION);
    expect(fallback).not.toBe("");
  });
});
