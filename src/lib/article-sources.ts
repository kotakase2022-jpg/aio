import * as cheerio from "cheerio";
import type { ArticleDraft, SourceItem } from "@/types/aio";
import {
  canonicalSourceUrlKey,
  isUnusableFetchedSourceUrl,
  normalizeSourceUrl,
  unusableFetchedSourceUrlKeys,
} from "@/lib/source-url";

/** Heading of the tool-managed source list at the end of the article. */
export const SOURCE_SECTION_HEADING = "参考資料・出典";
/** Link text of each source. The URL itself is opened by the link. */
export const SOURCE_LINK_LABEL = "参照ページ";

const MAX_COLLECTED_SOURCES = 8;

export type RenderableSource = {
  url: string;
  publisher: string;
  title: string;
  usageNotes: string;
  /**
   * declared: aiResult.sources. fallback: registered references of a draft without usable
   * declarations. absorbed: a source list written in the body.
   */
  origin: "declared" | "fallback" | "absorbed";
  /** Index in aiResult.sources, or null for fallback and absorbed entries. */
  declaredIndex: number | null;
  /** True when publisher and title were set explicitly (AI output or editor), so no guessing applies. */
  explicitLabel: boolean;
};

export type AbsorbedSourceItem = {
  url: string;
  publisher: string;
  title: string;
};

type FetchedSourceLike = {
  url: string;
  title?: string;
  ok: boolean;
  evidenceUsable?: boolean;
};

export type SourceCollectionInput = {
  declaredSources: Array<Partial<SourceItem>>;
  fetchedReferences: FetchedSourceLike[];
  fetchedCompetitors: FetchedSourceLike[];
  inputReferenceUrls: string[];
  inputCompetitorUrls: string[];
  competitorResearchUrls: string[];
};

export function draftSourceInput(draft: ArticleDraft): SourceCollectionInput {
  return {
    declaredSources: draft.aiResult.sources ?? [],
    fetchedReferences: draft.fetchedReferences ?? [],
    fetchedCompetitors: draft.fetchedCompetitors ?? [],
    inputReferenceUrls: (draft.inputPayload.references ?? []).map((source) => source.url ?? ""),
    inputCompetitorUrls: (draft.inputPayload.competitors ?? []).map((source) => source.url ?? ""),
    competitorResearchUrls: (draft.competitorResearch?.insights ?? []).map((insight) => insight.url ?? ""),
  };
}

export function collectRenderableSources(draft: ArticleDraft) {
  return collectRenderableSourcesFromInput(draftSourceInput(draft));
}

/**
 * Sources listed in 参考資料・出典. Registered competitor articles are not sources of the
 * article, so a URL registered only as a competitor is never listed.
 */
export function collectRenderableSourcesFromInput(input: SourceCollectionInput): RenderableSource[] {
  const unusableKeys = unusableFetchedSourceKeys(input);
  const excludedKeys = excludedSourceUrlKeys(input);
  const isListable = (url: string) => Boolean(url) && !excludedKeys.has(canonicalSourceUrlKey(url));

  const declared = input.declaredSources
    .map((source, index) => declaredRenderableSource(source, index))
    .filter((source) => isListable(source.url));
  const legacyFallback = [
    ...input.fetchedReferences
      .filter((source) => source.ok && source.evidenceUsable !== false)
      .map((source) => fallbackRenderableSource(source.url, source.title ?? "")),
    ...input.inputReferenceUrls
      .filter((url) => !isUnusableFetchedSourceUrl(url, unusableKeys))
      .map((url) => fallbackRenderableSource(url, "")),
  ].filter((source) => isListable(source.url));

  // New drafts declare the sources that support the article. Every declaration is kept: it may
  // hold a list absorbed from the body or a label the editor changed, so dropping one would lose
  // its link or bring back the old label. Drafts without usable declarations keep the registered
  // reference URLs as their source list; only that guessed list is capped.
  return declared.length > 0
    ? uniqueSourcesByUrl(declared)
    : uniqueSourcesByUrl(legacyFallback).slice(0, MAX_COLLECTED_SOURCES);
}

/**
 * URLs that 参考資料・出典 never lists: fetched pages that failed or are unusable as evidence,
 * and URLs registered only as competitors.
 */
export function excludedSourceUrlKeys(input: SourceCollectionInput) {
  return new Set([...unusableFetchedSourceKeys(input), ...competitorOnlySourceKeys(input)]);
}

function unusableFetchedSourceKeys(input: SourceCollectionInput) {
  return unusableFetchedSourceUrlKeys([...input.fetchedReferences, ...input.fetchedCompetitors]);
}

export function competitorOnlySourceKeys(input: SourceCollectionInput) {
  const toKey = (url: string) => {
    const normalized = normalizeSourceUrl(url);
    return normalized ? canonicalSourceUrlKey(normalized) : "";
  };
  const referenceKeys = new Set(
    [...input.fetchedReferences.map((source) => source.url), ...input.inputReferenceUrls]
      .map(toKey)
      .filter(Boolean),
  );
  return new Set(
    [
      ...input.fetchedCompetitors.map((source) => source.url),
      ...input.inputCompetitorUrls,
      ...input.competitorResearchUrls,
    ]
      .map(toKey)
      .filter((key) => key && !referenceKeys.has(key)),
  );
}

/**
 * Adds sources found in a body section (such as an AI-written or pasted 参考資料 list) to the
 * canonical list. Canonical entries keep their position; an absorbed label replaces only a
 * guessed label, never one set explicitly.
 */
export function mergeAbsorbedSources(
  sources: RenderableSource[],
  absorbed: AbsorbedSourceItem[],
  excludedKeys: Set<string> = new Set(),
) {
  const merged = sources.map((source) => ({ ...source }));
  const indexByKey = new Map(merged.map((source, index) => [canonicalSourceUrlKey(source.url), index]));

  for (const item of absorbed) {
    const url = normalizeSourceUrl(item.url);
    const key = canonicalSourceUrlKey(url);
    if (!url || excludedKeys.has(key)) continue;

    const existingIndex = indexByKey.get(key);
    if (existingIndex === undefined) {
      indexByKey.set(key, merged.length);
      merged.push({
        url,
        publisher: item.publisher,
        title: item.title,
        usageNotes: "",
        origin: "absorbed",
        declaredIndex: null,
        explicitLabel: false,
      });
      continue;
    }

    // A label written in the body is what readers saw for that source, so it wins over a guessed
    // label (a fetched page title or a legacy title). Taking the title and publisher as a pair
    // keeps 中小企業庁「経営改善計画策定支援」 from turning into 中小企業庁「Reference page」.
    const existing = merged[existingIndex];
    if (existing.explicitLabel) continue;
    if (item.title) {
      merged[existingIndex] = { ...existing, publisher: item.publisher || existing.publisher, title: item.title };
    } else if (!existing.publisher && item.publisher) {
      merged[existingIndex] = { ...existing, publisher: item.publisher };
    }
  }

  return merged;
}

/** 機関名「資料名」. Falls back to the title, the publisher, then the URL. */
export function formatSourceLabel(source: { publisher?: string; title?: string; url: string }) {
  const publisher = cleanLabelPart(source.publisher ?? "");
  const title = cleanLabelPart(source.title ?? "").replace(/「/g, "『").replace(/」/g, "』");
  if (publisher && title) return `${publisher}「${title}」`;
  return title || publisher || source.url;
}

export function buildSourceBlockHtml(sources: Array<{ url: string; publisher?: string; title?: string }>) {
  const items = sources
    .map(
      (source) =>
        `<p>${escapeHtml(formatSourceLabel(source))}<br>（<a href="${escapeHtmlAttribute(
          source.url,
        )}" target="_blank" rel="noopener noreferrer">${SOURCE_LINK_LABEL}</a>）</p>`,
    )
    .join("\n");

  return `<section class="aio-source-block" aria-label="${SOURCE_SECTION_HEADING}"><h2>${SOURCE_SECTION_HEADING}</h2>\n${items}\n</section>`;
}

/**
 * Splits a page title such as 「経営改善計画策定支援｜中小企業庁」 or 「中小企業庁「経営改善計画策定支援」」
 * into publisher and title. The colon form (機関名：資料名) is accepted only where the text is
 * known to be a source label, because ordinary titles also contain colons.
 */
export function splitSourceLabel(value: string, options: { allowColon?: boolean } = {}) {
  const label = cleanLabelPart(value);
  if (!label || /^(?:https?:\/\/|www\.)/i.test(label)) {
    return { publisher: "", title: label };
  }

  const bracket = label.match(/^([^「『]{1,40}?)\s*[「『](.+)[」』]$/);
  if (bracket) {
    return { publisher: cleanLabelPart(bracket[1]), title: cleanLabelPart(bracket[2]) };
  }

  const segments = label.split(/\s*[|｜]\s*/).map(cleanLabelPart).filter(Boolean);
  if (segments.length >= 2) {
    const publisher = segments[segments.length - 1];
    if (publisher.length <= 30) {
      return { publisher, title: segments.slice(0, -1).join(" ") };
    }
  }

  if (options.allowColon) {
    const colon = label.match(/^([^：:]{2,30})\s*[：:]\s*(.+)$/);
    if (colon) {
      return { publisher: cleanLabelPart(colon[1]), title: cleanLabelPart(colon[2]) };
    }
  }

  return { publisher: "", title: label };
}

/** Publisher and title as stored by the generator: always strings, title without the site name. */
export function normalizeSourceLabelParts(publisher: string | undefined, title: string | undefined) {
  const cleanPublisher = cleanLabelPart(publisher ?? "");
  const cleanTitle = cleanLabelPart(title ?? "");
  if (!cleanPublisher) return splitSourceLabel(cleanTitle);
  return { publisher: cleanPublisher, title: stripPublisherFromTitle(cleanTitle, cleanPublisher) };
}

const sourceHeadingPattern =
  /^(?:参考資料|参考文献|参考情報|参考サイト|参考url|参考リンク|参考|出典元|出典|引用元|引用|参照元|参照資料|参照先|参照url|参照情報|参照|sources?|references?)+(?:一覧|リスト)?$/;

export function isSourceSectionHeading(text: string) {
  const normalized = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s・:：()（）【】\[\]「」『』/／|｜,、。.\-–—]+/g, "");
  return normalized.length > 0 && sourceHeadingPattern.test(normalized);
}

const managedBlockSelector = ".aio-source-block, .aio-faq-block, .aio-author-block";

/**
 * Removes body sections that only list sources (参考資料・出典・参照元 and similar headings) and
 * returns their links, so the tool can list them in the managed block at the end. A section is
 * absorbed only when its entries read as source entries and nothing but a stock line that
 * introduces the list (「出典は以下のとおりです。」) comes before them; anything else stays in the body
 * untouched and adds no sources.
 */
export function absorbBodySourceSections(html: string): { html: string; items: AbsorbedSourceItem[] } {
  const $ = cheerio.load(html, { sourceCodeLocationInfo: true }, false);
  const ranges: Array<{ start: number; end: number }> = [];
  const items: AbsorbedSourceItem[] = [];

  for (const heading of $("h1, h2, h3, h4").toArray()) {
    if (!isSourceSectionHeading($(heading).text()) || $(heading).closest(managedBlockSelector).length > 0) {
      continue;
    }
    const headingLocation = heading.sourceCodeLocation;
    const parent = heading.parent;
    if (!headingLocation || !parent) continue;

    const level = Number(heading.tagName.slice(1));
    const siblings = (parent.children ?? []).slice((parent.children ?? []).indexOf(heading) + 1);
    const absorbedBlocks = [];
    // Kept apart until the section is removed, so a section left in the body adds no sources.
    const sectionItems: AbsorbedSourceItem[] = [];
    let sawLink = false;
    let aborted = false;
    let stoppedEarly = false;

    for (const sibling of siblings) {
      if (sibling.type === "comment" || (sibling.type === "text" && !sibling.data.trim())) continue;
      if (sibling.type !== "tag") {
        aborted = true;
        break;
      }
      const tagName = sibling.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tagName)) {
        // A sub-heading means the section is more than a source list; leave it as is.
        if (Number(tagName.slice(1)) > level) aborted = true;
        stoppedEarly = true;
        break;
      }
      const block = $(sibling);
      if (
        !/^(?:ul|ol|p|div)$/.test(tagName) ||
        block.is(managedBlockSelector) ||
        block.find("img, table, figure, section, h1, h2, h3, h4, h5, h6").length > 0
      ) {
        if (sawLink) {
          stoppedEarly = true;
        } else {
          aborted = true;
        }
        break;
      }

      const links = block.find("a[href]").toArray().filter((link) => /^https?:\/\//i.test(($(link).attr("href") ?? "").trim()));
      if (tagName === "ul" || tagName === "ol") {
        const listItems = block.children("li").toArray();
        const everyItemLinked =
          listItems.length > 0 &&
          listItems.every(
            (item) =>
              $(item)
                .find("a[href]")
                .toArray()
                .some((link) => /^https?:\/\//i.test(($(link).attr("href") ?? "").trim())) && isSourceEntryNode(item),
          );
        if (!everyItemLinked) {
          if (sawLink) {
            stoppedEarly = true;
          } else {
            aborted = true;
          }
          break;
        }
        for (const item of listItems) sectionItems.push(...extractSourceItems(item));
        sawLink = true;
        absorbedBlocks.push(sibling);
        continue;
      }

      // A paragraph whose link sits inside a sentence (「ご相談は<a>お問い合わせ</a>から…。」) is
      // reader-facing text, not a source entry; it stays in the body.
      if (links.length > 0 && isSourceEntryNode(sibling)) {
        sectionItems.push(...extractSourceItems(sibling));
        sawLink = true;
        absorbedBlocks.push(sibling);
        continue;
      }

      const note = cleanText(block.text());
      if (!sawLink && links.length === 0 && isSourceNoteText(note)) {
        absorbedBlocks.push(sibling);
        continue;
      }
      if (sawLink) {
        stoppedEarly = true;
      } else {
        aborted = true;
      }
      break;
    }

    if (aborted || !sawLink) {
      continue;
    }

    const lastBlock = absorbedBlocks.at(-1);
    const end = lastBlock?.sourceCodeLocation?.endOffset;
    if (end === undefined) continue;

    // Remove a wrapper that holds nothing but this source list, so no empty section remains.
    const parentLocation = "sourceCodeLocation" in parent ? parent.sourceCodeLocation : undefined;
    const parentIsWrapper =
      parent.type === "tag" &&
      /^(?:section|div)$/.test(parent.tagName) &&
      !$(parent).is(managedBlockSelector) &&
      !stoppedEarly &&
      (parent.children ?? [])
        .slice(0, (parent.children ?? []).indexOf(heading))
        .every((node) => node.type === "comment" || (node.type === "text" && !node.data.trim()));
    if (parentIsWrapper && parentLocation) {
      ranges.push({ start: parentLocation.startOffset, end: parentLocation.endOffset });
    } else {
      ranges.push({ start: headingLocation.startOffset, end });
    }
    items.push(...sectionItems);
  }

  if (ranges.length === 0) {
    return { html, items: [] };
  }

  // Source offsets keep every byte outside the absorbed sections; never serialize the DOM.
  const nextHtml = ranges
    .sort((left, right) => right.start - left.start)
    .reduce((currentHtml, range) => {
      const leadingSpacing = currentHtml.slice(0, range.start).match(/\s*$/)?.[0].length ?? 0;
      return `${currentHtml.slice(0, range.start - leadingSpacing)}${currentHtml.slice(range.end)}`;
    }, html)
    .trim();

  return { html: nextHtml, items: uniqueAbsorbedItems(items) };
}

export type SourceNameMention = {
  name: string;
  snippet: string;
};

/**
 * Publisher and document names of the listed sources that also appear in the article body.
 * The managed FAQ/author/source blocks and absorbed source lists are not part of the body.
 */
export function findSourceNameMentions(
  html: string,
  sources: Array<{ publisher?: string; title?: string }>,
  extraTexts: string[] = [],
): SourceNameMention[] {
  const $ = cheerio.load(absorbBodySourceSections(html).html, null, false);
  $(`${managedBlockSelector}, script, style, noscript`).remove();
  $("br").replaceWith("\n");
  $("p, li, tr, th, td, h1, h2, h3, h4, h5, h6, div, section, blockquote, figcaption").append("\n");
  const text = [$.root().text(), ...extraTexts].join("\n").normalize("NFKC");

  const names = Array.from(
    new Set(
      sources.flatMap((source) => {
        const publisher = cleanLabelPart(source.publisher ?? "");
        const title = cleanLabelPart(source.title ?? "");
        return [publisher.length >= 2 ? publisher : "", title.length >= 4 ? title : ""].filter(Boolean);
      }),
    ),
  );

  return names.flatMap((name) => {
    const normalizedName = name.normalize("NFKC");
    const index = text.indexOf(normalizedName);
    if (index < 0) return [];
    const lineStart = text.lastIndexOf("\n", index) + 1;
    const lineEndIndex = text.indexOf("\n", index);
    const lineEnd = lineEndIndex < 0 ? text.length : lineEndIndex;
    const start = Math.max(lineStart, index - 30);
    const end = Math.min(lineEnd, index + normalizedName.length + 30);
    const snippet = `${start > lineStart ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < lineEnd ? "…" : ""}`;
    return [{ name, snippet }];
  });
}

function declaredRenderableSource(source: Partial<SourceItem>, index: number): RenderableSource {
  const explicitLabel = typeof source.publisher === "string";
  const parts = explicitLabel
    ? { publisher: cleanLabelPart(source.publisher ?? ""), title: stripPublisherFromTitle(cleanLabelPart(source.title ?? ""), cleanLabelPart(source.publisher ?? "")) }
    : splitSourceLabel(source.title ?? "");
  return {
    url: normalizeSourceUrl(source.url ?? ""),
    publisher: parts.publisher,
    title: parts.title,
    usageNotes: publicSourceNote(source.usage_notes ?? ""),
    origin: "declared",
    declaredIndex: index,
    explicitLabel,
  };
}

function fallbackRenderableSource(url: string, title: string): RenderableSource {
  const parts = splitSourceLabel(title);
  return {
    url: normalizeSourceUrl(url),
    publisher: parts.publisher,
    title: parts.title,
    usageNotes: "",
    origin: "fallback",
    declaredIndex: null,
    explicitLabel: false,
  };
}

/**
 * aiResult.sources after the editor changes the label of one listed source. Fallback and
 * absorbed entries become declarations together, so the rest of the list does not change.
 */
export function updateDeclaredSourceLabel(
  declaredSources: SourceItem[],
  listedSources: RenderableSource[],
  target: RenderableSource,
  label: { publisher?: string; title?: string },
): SourceItem[] {
  const nextSources = declaredSources.map((source) => ({ ...source }));
  const apply = (source: RenderableSource) =>
    source === target
      ? { publisher: label.publisher ?? source.publisher, title: label.title ?? source.title }
      : { publisher: source.publisher, title: source.title };

  const declared = target.declaredIndex === null ? undefined : nextSources[target.declaredIndex];
  if (target.origin === "declared" && target.declaredIndex !== null && declared) {
    // The field the editor did not touch keeps its stored text. A legacy label without a
    // publisher field keeps the split shown in the inputs instead.
    const stored = typeof declared.publisher === "string"
      ? { publisher: declared.publisher, title: declared.title }
      : { publisher: target.publisher, title: target.title };
    nextSources[target.declaredIndex] = {
      ...declared,
      publisher: label.publisher ?? stored.publisher,
      title: label.title ?? stored.title,
    };
    return nextSources;
  }

  for (const source of listedSources) {
    if (source.origin === "declared") continue;
    nextSources.push({ url: source.url, ...apply(source), usage_notes: source.usageNotes });
  }
  return nextSources;
}

function uniqueSourcesByUrl(sources: RenderableSource[]) {
  const seen = new Set<string>();
  return sources.filter((source) => {
    const key = canonicalSourceUrlKey(source.url);
    if (!source.url || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueAbsorbedItems(items: AbsorbedSourceItem[]) {
  const byKey = new Map<string, AbsorbedSourceItem>();
  for (const item of items) {
    const key = canonicalSourceUrlKey(item.url);
    const existing = byKey.get(key);
    if (!existing || (!existing.title && item.title)) byKey.set(key, item);
  }
  return Array.from(byKey.values());
}

const genericLinkTextPattern =
  /^(?:参照ページ|参照先|参照|参考|出典|こちら|ここ|リンク|詳細|詳しくはこちら|公式サイト|公式ページ|ページ|サイト|webサイト|ウェブサイト|url|link|source|website)$/i;

/** The parts of a parsed HTML node that source extraction reads. */
type SourceDomNode = {
  type: string;
  data?: string;
  name?: string;
  attribs?: Record<string, string>;
  children?: SourceDomNode[];
};

function extractSourceItems(container: SourceDomNode): AbsorbedSourceItem[] {
  const items: AbsorbedSourceItem[] = [];
  let pendingText = "";

  const visit = (node: SourceDomNode) => {
    if (node.type === "text") {
      pendingText += sourceTextData(node);
      return;
    }
    if (node.type !== "tag") return;
    if (node.name === "br") {
      pendingText += "\n";
      return;
    }
    if (node.name === "a") {
      const url = normalizeSourceUrl((node.attribs?.href ?? "").trim());
      const linkText = cleanLabelPart(nodeText(node));
      const textBefore = lastMeaningfulLine(pendingText);
      const label = isGenericLinkText(linkText)
        ? // 「機関名「資料名」（参照ページ）」: the label precedes a generic link text.
          splitSourceLabel(cleanSourceLabelText(textBefore), { allowColon: true })
        : linkedTitleLabel(linkText, textBefore);
      pendingText = "";
      if (/^https?:\/\//i.test(url)) {
        items.push({ url, ...label });
      }
      return;
    }
    // Paragraphs and other blocks inside an entry start new lines, as isSourceEntryNode reads them.
    const isBlock = entryBlockTags.has(node.name ?? "");
    if (isBlock) pendingText += "\n";
    for (const child of node.children ?? []) visit(child);
    if (isBlock) pendingText += "\n";
  };

  for (const child of container.children ?? []) visit(child);
  return items;
}

/**
 * The label of a link whose own text names the source. A publisher written before a linked title
 * (「中小企業庁：<a>資料名</a>」「中小企業庁「<a>資料名</a>」」) stays with it; a lead-in such as 「出典：」
 * is not a publisher.
 */
function linkedTitleLabel(linkText: string, textBefore: string) {
  const own = splitSourceLabel(cleanSourceLabelText(linkText), { allowColon: true });
  if (own.publisher) return own;
  const prefix = leadInRest(textBefore).match(/^([^。、,「『]{1,40}?)\s*[：:「『]$/);
  const publisher = prefix ? cleanLabelPart(prefix[1]) : "";
  return publisher && !isSourceSectionHeading(publisher) ? { publisher, title: own.title } : own;
}

const MAX_SOURCE_NOTE_LENGTH = 120;

const sourceNoteNoun =
  "(?:出典|出典元|参考資料|参考文献|参考情報|参考サイト|参照元|参照資料|参照先|引用元|情報源|公的資料|公式情報|公式サイト|資料|文献|情報|サイト|ページ)";
const sourceNoteList = "(?:以下|下記|次)";
const sourceNoteReferred = "(?:参考|参照|引用)に?した";
const sourceNoteArticle = "(?:本記事|この記事|当記事)";
const sourceNotePatterns = [
  // 出典は以下のとおりです。 本記事で参考にした資料は次のとおりです。
  new RegExp(
    `^(?:${sourceNoteArticle}[でが])?(?:${sourceNoteReferred})?(?:主な)?${sourceNoteNoun}(?:一覧)?(?:は|[：:])?${sourceNoteList}の?(?:とおり|通り)(?:です|となります)?。?$`,
  ),
  // 本記事の作成にあたり、以下の資料を参考にしました。 本記事は以下の資料をもとに作成しています。
  new RegExp(
    `^(?:${sourceNoteArticle}(?:の(?:作成|執筆))?(?:は|では|にあたり|にあたって|に際して|に際し)[、,]?)?${sourceNoteList}の(?:主な)?${sourceNoteNoun}(?:を|に)?(?:参考|参照|引用|もと|基)(?:に|と|として)?(?:作成|執筆)?(?:しました|しています|しております)。?$`,
  ),
  // 以下は本記事で参照した資料です。
  new RegExp(
    `^${sourceNoteList}は(?:${sourceNoteArticle}[でが]?)?${sourceNoteReferred}(?:主な)?${sourceNoteNoun}(?:の一覧)?です。?$`,
  ),
];

/**
 * A stock line that only introduces the list, such as 「出典は以下のとおりです。」. Any other line, even a
 * short one about the sources (「参考資料は申請時に提出しないでください。」), is reader-facing text.
 */
function isSourceNoteText(text: string) {
  const note = text.replace(/\s+/g, "");
  return note.length <= MAX_SOURCE_NOTE_LENGTH && sourceNotePatterns.some((pattern) => pattern.test(note));
}

const entryBlockTags = new Set([
  "p", "div", "li", "ul", "ol", "dl", "dt", "dd", "section", "article", "blockquote",
  "table", "tr", "th", "td", "h1", "h2", "h3", "h4", "h5", "h6",
]);

/** generic: the link text is 参照ページ, こちら, a URL or similar, so the text before it is the label. */
type SourceEntryToken =
  | { kind: "text"; text: string }
  | { kind: "break" }
  | { kind: "link"; generic: boolean };

function sourceEntryTokens(container: SourceDomNode) {
  const tokens: SourceEntryToken[] = [];
  const visit = (node: SourceDomNode) => {
    if (node.type === "text") {
      tokens.push({ kind: "text", text: sourceTextData(node) });
      return;
    }
    if (node.type !== "tag") return;
    if (node.name === "br") {
      tokens.push({ kind: "break" });
      return;
    }
    if (node.name === "a" && normalizeSourceUrl((node.attribs?.href ?? "").trim())) {
      tokens.push({ kind: "link", generic: isGenericLinkText(cleanLabelPart(nodeText(node))) });
      return;
    }
    const isBlock = entryBlockTags.has(node.name ?? "");
    if (isBlock) tokens.push({ kind: "break" });
    for (const child of node.children ?? []) visit(child);
    if (isBlock) tokens.push({ kind: "break" });
  };
  for (const child of container.children ?? []) visit(child);
  return tokens;
}

/**
 * Whether a paragraph or list item reads as source entries: each link has at most a short label
 * before it and, after it, nothing, closing brackets, or a short note without a sentence end,
 * set off by a bracket or a colon. A link inside a sentence (「ご相談は<a>お問い合わせ</a>から受け付けて
 * います。」), a sentence after a link, text between two links that goes on with the sentence
 * (「<a>資料A</a>は2026年度分のみ対象、<a>資料B</a>」), text before 参照ページ or こちら that is not a clear
 * label and may be a condition (「対象は2026年度分のみ（<a>参照ページ</a>）」「<a>資料A</a>、対象は
 * 2026年度分のみ（<a>こちら</a>）」), or a line of prose makes it reader-facing text, which must stay in
 * the body.
 */
function isSourceEntryNode(container: SourceDomNode) {
  const tokens = sourceEntryTokens(container);
  const squash = (value: string) => value.replace(/\s+/g, " ").trim();
  let lineText = "";
  let lineHasLink = false;
  let textSinceLink = "";
  // The text since the previous link with line breaks, as extractSourceItems reads a label.
  let labelSource = "";
  // A line without a link that only the label of a 参照ページ link on a later line can take
  // (the tool's two-line format 「機関名「資料名」<br>（参照ページ）」).
  let labelLineWaiting = false;

  // Closes a line; returns true when the line makes the node reader-facing text.
  const closeLine = () => {
    const text = squash(lineText);
    let isProse = false;
    if (!lineHasLink && hasMeaningfulText(text)) {
      // Two such lines, or one with a sentence end, would leave text out of the source list.
      isProse = labelLineWaiting || text.includes("。");
      labelLineWaiting = true;
    }
    lineText = "";
    lineHasLink = false;
    textSinceLink = "";
    return isProse;
  };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind === "text") {
      lineText += token.text;
      textSinceLink += token.text;
      labelSource += token.text;
      continue;
    }
    if (token.kind === "break") {
      labelSource += "\n";
      if (closeLine()) return false;
      continue;
    }

    const before = squash(textSinceLink);
    if (before.length > MAX_SOURCE_NOTE_LENGTH || before.includes("。")) return false;
    // Text right after an earlier link goes on with its sentence unless a separator, a bracket
    // or a colon sets it off (「<a>資料A</a>は…」).
    if (lineHasLink && before && !/^[\s）)］\]】」』、,・／/｜|;；：:\-–—（(［\[【※]/.test(textSinceLink)) return false;
    // A link that carries its own label leaves the text before it out of the source list.
    if (!token.generic && !isLeadInText(before)) return false;
    if (token.generic) {
      // Before 参照ページ or こちら the text is the label, set off from the link by a bracket, a colon
      // or a space; text that runs into the link is a sentence (「詳しくは<a>こちら</a>」).
      if (before && !/[\s（(［\[【「『：:\-–—、,・／/｜|」』）)］\]】]$/.test(textSinceLink)) return false;
      // Only a clear source label is read as the link's label. Other text may be a condition, a note
      // on an earlier link or a sentence, which would leave the body.
      const label = lastMeaningfulLine(labelSource);
      if (label && !hasSourceLabelForm(label)) return false;
    }
    // A waiting label line belongs only to a 参照ページ link with nothing but brackets before it.
    if (labelLineWaiting && !(token.generic && !hasMeaningfulText(textSinceLink))) return false;
    labelLineWaiting = false;
    lineHasLink = true;
    textSinceLink = "";
    labelSource = "";

    let after = "";
    let next = index + 1;
    for (; next < tokens.length; next += 1) {
      const following = tokens[next];
      if (following.kind !== "text") break;
      after += following.text;
    }
    // Text between two links is the next link's label; it is checked as that link's "before".
    if (next < tokens.length && tokens[next].kind === "link") continue;
    const rest = squash(after).replace(/^[）)］\]】」』、,\s]+/, "");
    // A note may describe the source (「：2024年3月時点」); a sentence after the link is body text.
    if (rest && (rest.length > MAX_SOURCE_NOTE_LENGTH || rest.includes("。") || !/^[：:\-–—（(｜|／/※]/.test(rest))) {
      return false;
    }
  }
  // A line without a link after the last one would be left out of the source list.
  return !closeLine() && !labelLineWaiting;
}

/**
 * Whether text before a link, which the source list does not keep, holds nothing a reader would
 * miss: separators, a short note on the previous link (「（2024年3月時点）、」「：概要／」), a bullet or
 * number, a short lead-in that ends with a colon (「出典：」「中小企業庁：」), or a short name before a
 * quoted linked title (「中小企業庁「<a>資料名</a>」」).
 */
function isLeadInText(text: string) {
  const rest = leadInRest(text);
  return !rest.replace(/[\s「『（(［\[【]+$/, "") || /^[^。、,「『]{1,40}[：:「『]$/.test(rest);
}

/** Text before a link without separators, a note on the previous link, and a bullet or number. */
function leadInRest(text: string) {
  return text
    .replace(/^[\s）)］\]】」』、,・／/｜|;；]+/, "")
    .replace(/^(?:[（(［\[【][^（）()［\]【】]{0,120}[）)］\]】]|[：:\-–—][^、,／/｜|;；]{0,120}[、,／/｜|;；])/, "")
    .replace(/^[\s、,・／/｜|;；]+/, "")
    .replace(/^(?:[\-–—*＊※●■◆▪•]|\d{1,2}[.)）．])\s*/, "")
    .trim();
}

/**
 * Separators, closing brackets, bullets and list numbers before a label, such as the 「）、」 or 「／」
 * after an earlier source, or 「1. 」. A number such as 3.11 or 2024年 is part of the label.
 */
const leadingLabelSeparatorPattern = /^(?:[\s・\-–—*＊※●■◆▪•）)］\]】」』、,／/｜|;；]+|\d{1,2}[.)）．](?!\d))+/;
/** A lead-in before a label, such as 「出典：」. */
const labelLeadInPattern = /^(?:出典|参考|参照|引用)(?:元|資料)?\s*[：:]\s*/;

/** Text that reads as a source label: 機関名「資料名」, 「資料名」, 資料名｜機関名 or 機関名：資料名. */
function hasSourceLabelForm(text: string) {
  const label = text
    .replace(leadingLabelSeparatorPattern, "")
    .replace(labelLeadInPattern, "")
    .replace(/[\s（(［\[【：:、,・\-–—]+$/, "")
    .replace(/\s*[（(][^（）()]{0,40}[）)]$/, "")
    .trim();
  if (!label || label.includes("。")) return false;
  return (
    /^[^「『、]{0,40}[「『][^「『」』]+[」』]$/.test(label) ||
    /^[^｜|、]+[｜|][^｜|、]+$/.test(label) ||
    /^[^：:、]{2,30}[：:][^：:、]+$/.test(label)
  );
}

/** Text of a text node. A line break in the HTML source is a space on the page, not a new line. */
function sourceTextData(node: SourceDomNode) {
  return (node.data ?? "").replace(/\s+/g, " ");
}

function nodeText(node: SourceDomNode): string {
  if (node.type === "text") return node.data ?? "";
  return (node.children ?? []).map(nodeText).join("");
}

function isGenericLinkText(value: string) {
  const text = value.replace(/^[\s（(［\[【「]+|[\s）)］\]】」]+$/g, "");
  return !text || genericLinkTextPattern.test(text) || /^(?:https?:\/\/|www\.)/i.test(text);
}

function lastMeaningfulLine(value: string) {
  const lines = value
    .split("\n")
    .map((line) => line.trim())
    .filter(hasMeaningfulText);
  return lines.at(-1) ?? "";
}

/** Text with more than brackets and punctuation. */
function hasMeaningfulText(value: string) {
  return Boolean(value.replace(/[\s（()）［\[\]］【】「」『』・:：、,。.\-–—]/g, ""));
}

function cleanSourceLabelText(value: string) {
  return cleanLabelPart(
    value
      // A label after an earlier source on the same line starts with that source's 「）、」 or 「／」.
      .replace(leadingLabelSeparatorPattern, "")
      .replace(labelLeadInPattern, "")
      .replace(/[\s（(［\[【]+$/g, "")
      .replace(/\s*[（(][^（）()]{0,40}[）)]\s*$/g, "")
      .replace(/[\s：:、,・\-–—]+$/g, ""),
  );
}

function cleanLabelPart(value: string) {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[「『"“]+(.*?)[」』"”]+$/, "$1")
    .trim();
}

function stripPublisherFromTitle(title: string, publisher: string) {
  if (!title || !publisher) return title;
  const escaped = escapeRegExp(publisher);
  let next = title
    .replace(new RegExp(`\\s*[|｜:：]\\s*${escaped}$`), "")
    .replace(new RegExp(`^${escaped}\\s*[|｜:：]\\s*`), "");
  const bracket = next.match(new RegExp(`^${escaped}\\s*[「『](.+)[」』]$`));
  if (bracket) next = bracket[1];
  return next === publisher ? "" : cleanLabelPart(next);
}

function publicSourceNote(value: string) {
  const note = value.trim();
  if (
    /(?:参照|競合)URLから本文を取得しました|入力フォームの(?:参照|競合)情報です|AI競合調査で参照した競合情報です/.test(
      note,
    )
  ) {
    return "";
  }
  return note;
}

function cleanText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeHtmlAttribute(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
