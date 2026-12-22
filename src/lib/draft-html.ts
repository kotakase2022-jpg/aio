import * as cheerio from "cheerio";
import type { ArticleDraft, ArticleImage, AuthorInput, FaqItem } from "@/types/aio";
import { sanitizeArticleHtml } from "@/lib/article-html";
import { convertTablesToProse, mainQuestionHeadings, resolveArticleStructure, type ArticlePresentation } from "@/lib/article-presentation";
import {
  absorbBodySourceSections,
  buildSourceBlockHtml,
  collectRenderableSources,
  draftSourceInput,
  excludedSourceUrlKeys,
  mergeAbsorbedSources,
  type AbsorbedSourceItem,
  type RenderableSource,
} from "@/lib/article-sources";
import { applyPortableTableStyles } from "@/lib/article-table-style";
import { articleContainsCanonicalSourceLink, decodeHtmlAmpersands } from "@/lib/source-url";

type BuildDraftArticleHtmlOptions = {
  imageUrlResolver?: (url: string) => string;
};

const authorSectionHeading = "この記事の執筆者";
export const FAQ_SECTION_HEADING = "よくある質問（FAQ）";

export function buildDraftArticleHtml(
  draft: ArticleDraft,
  options: BuildDraftArticleHtmlOptions = {},
) {
  const article = buildArticleBeforeSources(draft, options);
  // Inline table styles are added after sanitizing, which drops every style attribute.
  return applyPortableTableStyles(
    sanitizeArticleHtml(appendManagedSourceBlock(article.html, article.sources)),
  );
}

/** Body, FAQ, and author block of the export, with the sources its 参考資料・出典 block lists. */
function buildArticleBeforeSources(draft: ArticleDraft, options: BuildDraftArticleHtmlOptions = {}) {
  const publicBody = removeInternalProcessNotes(draft.editedBodyHtml);
  const withImages = replaceDraftImageReferences(publicBody, draft.images, options);
  // A source list written in the body moves to the managed 参考資料・出典 block at the end.
  const absorbedSources = absorbBodySourceSections(withImages);
  const withFaq = buildPresentedArticleBody(absorbedSources.html, draft.faqItems, {
    ...draft.inputPayload,
    articleStructure: draft.aiResult.resolved_article_structure ?? draft.inputPayload.articleStructure,
  },
    draft.aiResult.content_policy_version === 2);
  return {
    html: appendAuthorBlockWhenNeeded(withFaq, draft.author, options),
    sources: mergeDraftSources(draft, absorbedSources.items),
  };
}

export function buildPresentedArticleBody(html: string, faqItems: FaqItem[], input: ArticlePresentation, newPolicy = false) {
  const body = input.tableMode === "none" ? convertTablesToProse(html) : html;
  const usesNewPolicy = newPolicy || input.supplementalFaqMode !== undefined;
  if (!usesNewPolicy) return appendFaqBlockWhenNeeded(body, faqItems, { preserveUnmatchedBodyFaq: true });
  const withoutSupplement = removeManagedFaqBlock(body);
  const canonicalItems = canonicalizeFaqItems(faqItems);
  const cleanBody = resolveArticleStructure(input) === "faq" || input.supplementalFaqMode === "none"
    ? withoutSupplement
    : removeGeneratedFaqBlocks(withoutSupplement, canonicalItems, true);
  const mainQuestions = new Set(mainQuestionHeadings(cleanBody).map(normalizeFaqQuestion));
  const items = input.supplementalFaqMode === "none" ? [] : canonicalItems
    .filter((item) => !mainQuestions.has(normalizeFaqQuestion(item.question)));
  // Main Q&A remains editor-owned body HTML. Only the supplemental block is managed.
  return joinHtmlBlocks(cleanBody, items.length ? buildFaqBlockHtml(items) : "");
}

function removeInternalProcessNotes(html: string) {
  const notes = [
    "競合URLから本文を取得しました",
    "参照URLから本文を取得しました",
    "入力フォームの参照情報です",
    "入力フォームの競合情報です",
    "AI競合調査で参照した競合情報です",
  ];
  const notePattern = notes.map(escapeRegExp).join("|");
  const withoutNotes = html.replace(new RegExp(`(?:${notePattern})[。．.]?`, "g"), "");

  return withoutNotes.replace(
    /<(p|li)\b([^>]*)>\s*(?:<br\s*\/?>\s*)*<\/\1>/gi,
    "",
  );
}

export function replaceDraftImageReferences(
  html: string,
  images: ArticleImage[],
  options: BuildDraftArticleHtmlOptions = {},
) {
  return images.reduce((currentHtml, image) => {
    const url = image.url.trim();
    if (!url) {
      return currentHtml;
    }

    const resolvedUrl = options.imageUrlResolver ? options.imageUrlResolver(url) : url;
    const altText = image.altText.trim();
    return replaceImageReference(
      replaceImageReference(currentHtml, `aio-image:${image.id}`, resolvedUrl, altText),
      url,
      resolvedUrl,
      altText,
    );
  }, html);
}

export function appendFaqBlockWhenNeeded(
  html: string,
  faqItems: FaqItem[],
  options: { preserveUnmatchedBodyFaq?: boolean } = {},
) {
  const items = canonicalizeFaqItems(faqItems);
  const withoutManagedFaq = removeGeneratedFaqBlocks(
    removeManagedFaqBlock(html),
    items,
    options.preserveUnmatchedBodyFaq ?? false,
  );
  if (items.length === 0) {
    return withoutManagedFaq;
  }

  return joinHtmlBlocks(withoutManagedFaq, buildFaqBlockHtml(items));
}

export function canonicalizeFaqItems(faqItems: FaqItem[]) {
  const items: Array<{ question: string; answer: string }> = [];
  const indexByQuestion = new Map<string, number>();

  for (const item of faqItems) {
    const question = faqPlainText(item.question);
    const answer = faqPlainText(item.answer);
    if (!question && !answer) {
      continue;
    }

    const key = normalizeFaqQuestion(question) || `answer:${normalizeFaqQuestion(answer)}`;
    const existingIndex = indexByQuestion.get(key);
    if (existingIndex === undefined) {
      indexByQuestion.set(key, items.length);
      items.push({ question, answer });
      continue;
    }

    // Later entries represent the editor's latest decision while the first position
    // remains stable, so repeated save/restore cycles do not reorder the FAQ.
    items[existingIndex] = { question, answer };
  }

  return items;
}

export function normalizeFaqQuestion(value: string) {
  return faqPlainText(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s、。?!]+/g, "")
    .replace(/(?<!\d),(?!\d)/g, "")
    .replace(/\.$/, "");
}

function faqPlainText(value: string) {
  return decodeBasicHtmlEntities(
    value.replace(/<\/?(?:a|b|br|code|em|i|span|strong)\b[^>]*>/gi, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function appendSourceBlockWhenNeeded(
  html: string,
  draft: ArticleDraft,
  absorbedItems: AbsorbedSourceItem[] = [],
) {
  return appendManagedSourceBlock(html, mergeDraftSources(draft, absorbedItems));
}

export type DraftSourceListItem = RenderableSource & {
  /** The body already links this URL, so the 参考資料・出典 block does not repeat it. */
  linkedInBody: boolean;
};

/**
 * The sources of the exported article, in the order of the 参考資料・出典 block. It uses the
 * same body as buildDraftArticleHtml, so linkedInBody matches what the export leaves out.
 */
export function collectDraftSourceList(draft: ArticleDraft): DraftSourceListItem[] {
  const article = buildArticleBeforeSources(draft);
  const body = decodeHtmlAmpersands(removeManagedSourceBlock(article.html));
  return article.sources.map((source) => ({
    ...source,
    linkedInBody: sourceUrlAlreadyVisible(source.url, body),
  }));
}

function mergeDraftSources(draft: ArticleDraft, absorbedItems: AbsorbedSourceItem[]) {
  // The same URLs that collectRenderableSources leaves out: unusable fetches and competitor-only URLs.
  return mergeAbsorbedSources(
    collectRenderableSources(draft),
    absorbedItems,
    excludedSourceUrlKeys(draftSourceInput(draft)),
  );
}

/**
 * Replaces the managed 参考資料・出典 block at the end of the article. A source whose URL is
 * already linked in the body is not repeated.
 */
export function appendManagedSourceBlock(
  html: string,
  sources: Array<{ url: string; publisher?: string; title?: string }>,
) {
  const withoutManagedSources = removeManagedSourceBlock(html);
  if (sources.length === 0) {
    return withoutManagedSources;
  }

  const bodyForUrlChecks = decodeHtmlAmpersands(withoutManagedSources);
  const missingSources = sources.filter((source) => !sourceUrlAlreadyVisible(source.url, bodyForUrlChecks));
  if (missingSources.length === 0) {
    return withoutManagedSources;
  }

  return joinHtmlBlocks(withoutManagedSources, buildSourceBlockHtml(missingSources));
}

export function appendAuthorBlockWhenNeeded(
  html: string,
  author: AuthorInput,
  options: BuildDraftArticleHtmlOptions = {},
) {
  const normalizedAuthor = {
    name: author.name?.trim() ?? "",
    title: author.title?.trim() ?? "",
    bio: author.bio?.trim() ?? "",
    imageUrl: author.imageUrl?.trim() ?? "",
  };
  const hasAuthor =
    normalizedAuthor.name ||
    normalizedAuthor.title ||
    normalizedAuthor.bio ||
    normalizedAuthor.imageUrl;
  const withoutManagedAuthor = removeManagedAuthorBlock(html);

  if (!hasAuthor) {
    return withoutManagedAuthor;
  }

  const text = normalizeText(stripHtmlText(withoutManagedAuthor));
  const headingAlreadyVisible = text.includes(normalizeText(authorSectionHeading));
  const hasCompleteAuthorSection = hasExistingAuthorSection(
    withoutManagedAuthor,
    text,
    normalizedAuthor,
  );

  // Keep an existing complete author section as-is unless an uploaded portrait must be injected.
  if (hasCompleteAuthorSection && !normalizedAuthor.imageUrl) {
    return withoutManagedAuthor;
  }

  // Otherwise render the managed author block. Strip any existing author section or a bare/orphan
  // "この記事の執筆者" heading first so the output does not end up with a duplicate heading.
  const base =
    hasCompleteAuthorSection
      ? removeExistingAuthorProfileBlock(withoutManagedAuthor, normalizedAuthor)
      : headingAlreadyVisible
        ? removeBareAuthorHeading(withoutManagedAuthor)
      : withoutManagedAuthor;
  return `${base}\n${buildAuthorBlockHtml(normalizedAuthor, options)}`.trim();
}

function hasExistingAuthorSection(
  html: string,
  normalizedBodyText: string,
  author: Required<Pick<AuthorInput, "name" | "title" | "bio" | "imageUrl">>,
) {
  const headingAlreadyVisible = normalizedBodyText.includes(normalizeText(authorSectionHeading));
  const nameAlreadyVisible = author.name && normalizedBodyText.includes(normalizeText(author.name));

  // A bare "この記事の執筆者" heading with no actual author identity in the body is an
  // orphan/placeholder, not a complete author section. Require the author name to appear
  // alongside the heading (or a title/bio) before suppressing the managed author block, so
  // uploaded author name/title/bio are not silently dropped when only the heading exists.
  if (nameAlreadyVisible && headingAlreadyVisible) {
    return true;
  }

  return findAuthorProfileSection(html, author) !== "";
}

function buildFaqBlockHtml(items: Array<{ question: string; answer: string }>) {
  const body = items
    .map((item) => {
      const question = item.question || "FAQ";
      const answer = item.answer || "";
      return `<div class="aio-faq-item"><h3>${escapeHtml(question)}</h3><p>${escapeHtml(
        answer,
      )}</p></div>`;
    })
    .join("\n");

  return `<section class="aio-faq-block" aria-label="${FAQ_SECTION_HEADING}"><h2>${FAQ_SECTION_HEADING}</h2>\n${body}\n</section>`;
}

function buildAuthorBlockHtml(
  author: Required<Pick<AuthorInput, "name" | "title" | "bio" | "imageUrl">>,
  options: BuildDraftArticleHtmlOptions,
) {
  const imageUrl = author.imageUrl
    ? options.imageUrlResolver
      ? options.imageUrlResolver(author.imageUrl)
      : author.imageUrl
    : "";
  const image = imageUrl
    ? `<img src="${escapeHtmlAttribute(imageUrl)}" alt="${escapeHtmlAttribute(
        author.name || authorSectionHeading,
      )}" />`
    : "";
  const title = author.title ? `<p class="aio-author-title">${escapeHtml(author.title)}</p>` : "";
  const bio = author.bio ? `<p class="aio-author-bio">${escapeHtml(author.bio)}</p>` : "";
  const name = author.name || "執筆者";

  return `<section class="aio-author-block" aria-label="${authorSectionHeading}"><h2>${authorSectionHeading}</h2>\n<div class="aio-author-profile">${image}<div><h3>${escapeHtml(
    name,
  )}</h3>${title}${bio}</div></div>\n</section>`;
}

function removeExistingAuthorProfileBlock(
  html: string,
  author: Required<Pick<AuthorInput, "name" | "title" | "bio" | "imageUrl">>,
) {
  const escapedHeading = escapeRegExp(authorSectionHeading);
  const authorHeading = new RegExp(`<h[2-3][^>]*>\\s*${escapedHeading}\\s*<\\/h[2-3]>`, "i");
  const fromHeadingToNextSection = new RegExp(
    `<h[2-3][^>]*>\\s*${escapedHeading}\\s*<\\/h[2-3]>[\\s\\S]*?(?=<h[1-3]\\b|<\\/?section\\b|$)`,
    "i",
  );
  const section = findSectionOfHeading(html, authorHeading);
  const withoutSection = section ? `${html.slice(0, section.start)}${html.slice(section.end)}` : html;
  const withoutHeadingSection = withoutSection.replace(fromHeadingToNextSection, "");
  if (withoutHeadingSection !== html) {
    return withoutHeadingSection.trim();
  }

  if (!author.name) {
    return html;
  }

  const profileSection = findAuthorProfileSection(html, author);
  if (!profileSection) {
    return html;
  }

  return html.replace(profileSection, "").trim();
}

/**
 * The section that is the heading's own, as indexes into html: the innermost section still open at the
 * heading that holds more than the heading. Sections closed before the heading (such as the 要点 list
 * after the intro) are not it. A section with another heading before the heading, or one of its level or
 * higher after it, is a wrapper of the article, not the heading's own section: then there is none.
 */
function findSectionOfHeading(html: string, heading: RegExp) {
  const match = heading.exec(html);
  if (!match) {
    return null;
  }
  const level = Number(/^<h([1-6])/i.exec(match[0])?.[1] ?? 6);
  const headingEnd = match.index + match[0].length;
  const sectionTag = /<(\/?)section\b[^>]*>/gi;

  // The sections still open at the heading, innermost first, as the index and length of their opening tags.
  const opened: Array<{ index: number; length: number }> = [];
  const tagsBefore = [...html.slice(0, match.index).matchAll(sectionTag)];
  let depth = 0;
  for (let index = tagsBefore.length - 1; index >= 0; index -= 1) {
    const tag = tagsBefore[index];
    if (tag[1]) {
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
    } else {
      opened.push({ index: tag.index ?? 0, length: tag[0].length });
    }
  }

  // Their closing tags after the heading, in the same order.
  const closed: Array<{ index: number; length: number }> = [];
  sectionTag.lastIndex = headingEnd;
  depth = 0;
  for (let tag = sectionTag.exec(html); tag && closed.length < opened.length; tag = sectionTag.exec(html)) {
    if (!tag[1]) {
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
    } else {
      closed.push({ index: tag.index, length: tag[0].length });
    }
  }

  const sameOrHigherHeading = new RegExp(`<h[1-${level}]\\b`, "i");
  for (let index = 0; index < closed.length; index += 1) {
    const before = html.slice(opened[index].index + opened[index].length, match.index);
    const after = html.slice(headingEnd, closed[index].index);
    if (/<h[1-6]\b/i.test(before) || sameOrHigherHeading.test(after)) {
      return null;
    }
    // A section that holds only the heading is part of the section around it.
    if (/\S/.test(`${before}${after}`)) {
      return { start: opened[index].index, end: closed[index].index + closed[index].length };
    }
  }
  return null;
}

function findAuthorProfileSection(
  html: string,
  author: Required<Pick<AuthorInput, "name" | "title" | "bio" | "imageUrl">>,
) {
  if (!author.name) {
    return "";
  }

  const sections = html.match(/<section\b[^>]*>[\s\S]*?<\/section>/gi) ?? [];
  return (
    sections.find((section) => {
      const text = normalizeText(stripHtmlText(section));
      const hasName = text.includes(normalizeText(author.name));
      const hasTitle = author.title ? text.includes(normalizeText(author.title)) : false;
      const hasBio = author.bio ? text.includes(normalizeText(author.bio)) : false;

      return hasName && (hasTitle || hasBio);
    }) ?? ""
  );
}

function removeBareAuthorHeading(html: string) {
  const escapedHeading = escapeRegExp(authorSectionHeading);
  return html
    .replace(new RegExp(`<h[2-3][^>]*>\\s*${escapedHeading}\\s*<\\/h[2-3]>`, "gi"), "")
    .trim();
}

function removeManagedFaqBlock(html: string) {
  return removeSectionsByClass(html, "aio-faq-block");
}

function removeGeneratedFaqBlocks(
  html: string,
  faqItems: Array<{ question: string; answer: string }>,
  preserveUnmatched: boolean,
) {
  const $ = cheerio.load(html, { sourceCodeLocationInfo: true }, false);
  const ranges: Array<{ start: number; end: number }> = [];
  const canonicalQuestionKeys = new Set(
    faqItems.map((item) => normalizeFaqQuestion(item.question)).filter(Boolean),
  );
  const headings = $("h1, h2, h3, h4, h5, h6").toArray();
  for (const [index, heading] of headings.entries()) {
    if (!isFaqSectionHeading($(heading).text())) {
      continue;
    }

    const scopeEnd = heading.parent?.sourceCodeLocation?.endOffset ?? html.length;
    const section = $(heading).closest("section").get(0);
    const questions = [];
    for (const candidate of headings.slice(index + 1)) {
      const text = $(candidate).text().trim();
      if (
        (candidate.sourceCodeLocation?.startOffset ?? html.length) >= scopeEnd ||
        $(candidate).closest("section").get(0) !== section ||
        !/^h[34]$/.test(candidate.tagName) ||
        (!canonicalQuestionKeys.has(normalizeFaqQuestion(text)) && !looksLikeFaqQuestion(text))
      ) {
        break;
      }
      questions.push(candidate);
    }

    const matchedQuestions = questions.filter(
      (question) => !preserveUnmatched || canonicalQuestionKeys.has(normalizeFaqQuestion($(question).text())),
    );
    const headingLocation = heading.sourceCodeLocation;
    if (headingLocation && (!preserveUnmatched || (matchedQuestions.length > 0 && matchedQuestions.length === questions.length))) {
      ranges.push({ start: headingLocation.startOffset, end: headingLocation.endOffset });
    }

    for (const question of matchedQuestions) {
      const location = question.sourceCodeLocation;
      if (!location) continue;
      ranges.push({ start: location.startOffset, end: location.endOffset });

      const nextQuestion = questions[questions.indexOf(question) + 1];
      const hasOwnWrapper = question.parent && question.parent !== heading.parent &&
        $(question.parent).find("h1, h2, h3, h4, h5, h6").length === 1;
      const boundedAnswer = hasOwnWrapper || nextQuestion?.parent === question.parent;
      const siblings = question.parent?.children ?? [];
      let answerCount = 0;
      for (const sibling of siblings.slice(siblings.indexOf(question) + 1)) {
        if (sibling.type === "comment" || (sibling.type === "text" && !sibling.data.trim())) continue;
        if (sibling.type !== "tag") break;
        const block = $(sibling);
        const links = block.find("a[href]");
        const location = sibling.sourceCodeLocation;
        if (
          !location ||
          !/^(p|div|ul|ol|table|blockquote)$/.test(sibling.tagName) ||
          block.find("h1, h2, h3, h4, h5, h6").length > 0 ||
          block.is(".closing-copy, .aio-source-block, .aio-author-block") ||
          block.find(".closing-copy, .aio-source-block, .aio-author-block").length > 0 ||
          (links.length > 0 && links.text().trim() === block.text().trim()) ||
          (!boundedAnswer && answerCount > 0)
        ) {
          break;
        }
        // Only wrappers or the next question bound a multi-block answer. An unwrapped
        // final answer must not consume ambiguous closing paragraphs or source notes.
        ranges.push({ start: location.startOffset, end: location.endOffset });
        answerCount += 1;
      }
    }
  }

  // Source offsets preserve every byte outside the selected nodes; never serialize the DOM.
  return ranges
    .sort((left, right) => right.start - left.start)
    .reduce(
      (currentHtml, range) =>
        `${currentHtml.slice(0, range.start)}${currentHtml.slice(range.end)}`,
      html,
    )
    .trim();
}

function isFaqSectionHeading(headingHtml: string) {
  const value = decodeBasicHtmlEntities(stripHtmlText(headingHtml))
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s:：()（）【】\[\]・。、]+/g, "");

  return /^(?:faq(?:よくある(?:ご)?質問)?|よくある(?:ご)?質問(?:faq|q&a)?|q&a|質問と回答)$/.test(value);
}

function looksLikeFaqQuestion(value: string) {
  const normalized = value.normalize("NFKC").trim();
  return (
    /[?？]$/.test(normalized) ||
    /^(?:q\s*[.:：]|質問\s*[.:：])/i.test(normalized) ||
    /(?:ですか|ますか|でしょうか|できますか|なりますか)[。.]?$/.test(normalized)
  );
}

function removeManagedSourceBlock(html: string) {
  return removeSectionsByClass(html, "aio-source-block");
}

function removeManagedAuthorBlock(html: string) {
  return removeSectionsByClass(html, "aio-author-block");
}

function removeSectionsByClass(html: string, className: string) {
  const ranges: Array<{ start: number; end: number }> = [];
  const sectionStart = /<section\b[^>]*>/gi;
  let match: RegExpExecArray | null;

  while ((match = sectionStart.exec(html))) {
    const startTag = match[0];
    if (!sectionTagHasClass(startTag, className)) {
      continue;
    }

    const end =
      findSectionEnd(html, sectionStart.lastIndex) ??
      findUnclosedManagedSectionEnd(html, sectionStart.lastIndex);
    if (end > sectionStart.lastIndex) {
      const leadingSpacing = html.slice(0, match.index).match(/\s*$/)?.[0].length ?? 0;
      ranges.push({ start: match.index - leadingSpacing, end });
      sectionStart.lastIndex = end;
    }
  }

  return ranges
    .reverse()
    .reduce((currentHtml, range) => `${currentHtml.slice(0, range.start)}${currentHtml.slice(range.end)}`, html)
    .trim();
}

function sectionTagHasClass(tag: string, className: string) {
  const match = tag.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  const classes = (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").split(/\s+/);
  return classes.includes(className);
}

function findSectionEnd(html: string, fromIndex: number) {
  const sectionTag = /<\/?section\b[^>]*>/gi;
  sectionTag.lastIndex = fromIndex;
  let depth = 1;
  let match: RegExpExecArray | null;

  while ((match = sectionTag.exec(html))) {
    if (match[0].startsWith("</")) {
      depth -= 1;
      if (depth === 0) {
        return sectionTag.lastIndex;
      }
    } else {
      depth += 1;
    }
  }

  return null;
}

function findUnclosedManagedSectionEnd(html: string, fromIndex: number) {
  const htmlAfterStart = html.slice(fromIndex);
  const firstHeading = htmlAfterStart.match(/<h[1-3]\b[\s\S]*?<\/h[1-3]>/i);
  const searchFrom =
    firstHeading?.index === undefined
      ? fromIndex
      : fromIndex + firstHeading.index + firstHeading[0].length;
  const boundary = html.slice(searchFrom).search(/<h[1-2]\b|<section\b/i);

  return boundary >= 0 ? searchFrom + boundary : html.length;
}

function sourceUrlAlreadyVisible(url: string, html: string) {
  return articleContainsCanonicalSourceLink(url, html);
}

function replaceImageReference(html: string, from: string, to: string, altText: string) {
  const escapedFrom = escapeRegExp(from);
  const escapedTo = escapeHtmlAttribute(to);
  const escapedAlt = escapeHtmlAttribute(altText);
  return html.replace(
    new RegExp(`<img\\b([^>]*?)\\bsrc=(["'])${escapedFrom}\\2([^>]*)>`, "gi"),
    (_match, before: string, _quote: string, after: string) => {
      const attributes = `${before}src="${escapedTo}"${after}`;
      return `<img${syncImageAltAttribute(attributes, escapedAlt)}>`;
    },
  );
}

function syncImageAltAttribute(attributes: string, escapedAlt: string) {
  if (!escapedAlt) {
    return attributes;
  }

  const altAttribute = /\balt\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i;
  if (altAttribute.test(attributes)) {
    return attributes.replace(altAttribute, `alt="${escapedAlt}"`);
  }

  const trailingSlash = attributes.match(/\s*\/\s*$/)?.[0] ?? "";
  const baseAttributes = trailingSlash
    ? attributes.slice(0, -trailingSlash.length).trimEnd()
    : attributes;
  return `${baseAttributes} alt="${escapedAlt}"${trailingSlash}`;
}

function stripHtmlText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function decodeBasicHtmlEntities(value: string) {
  return value
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;|&#38;|&#038;/gi, "&")
    .replace(/&lt;|&#60;/gi, "<")
    .replace(/&gt;|&#62;/gi, ">")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function joinHtmlBlocks(...blocks: string[]) {
  return blocks.map((block) => block.trim()).filter(Boolean).join("\n");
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
