import * as cheerio from "cheerio";
import { applyTagEdits, pushStartTagEdit, type TagEdit } from "@/lib/article-table-style";

/** The title of the 要点 list. A paragraph, because themes number H2s and list them in a table of contents. */
export const KEY_TAKEAWAYS_TITLE = "この記事の要点";
/** The H2 title that earlier articles have in their stored body. */
const FORMER_KEY_TAKEAWAYS_HEADING = "要点";

const TAKEAWAYS_BOX_STYLE = "background-color:#eaeaea;padding:24px;margin:30px 0;border-radius:4px;";
const TAKEAWAYS_TITLE_STYLE =
  "font-size:18px;font-weight:bold;margin:0 0 12px;padding-bottom:10px;border-bottom:1px solid #cccccc;";
/** Themes often give a list its own background and indent; inside the box it has none. */
const TAKEAWAYS_LIST_STYLE = "background:transparent;margin:0;padding:0 0 0 20px;";

/** Many themes drop the top margin of a heading that comes first in its section, so the section carries it. */
const HEADED_SECTION_STYLE = "margin-top:40px;";
const HEADED_SECTION_SELECTOR = "section.aio-faq-block, section.aio-author-block, section.aio-source-block";

/**
 * Inline styles for the blocks the tool adds to the body, so they look the same after the HTML is
 * pasted into WordPress or another CMS: the 要点 list as one box without a heading, and the space of
 * a heading above FAQ, author, and sources. Only properties that WordPress keeps in post content
 * (safe_style_css) are used.
 */
export function applyPortableBlockStyles(html: string) {
  if (!/<section\b[^>]*\baio-/i.test(html)) {
    return html;
  }

  const $ = cheerio.load(html, { sourceCodeLocationInfo: true }, false);
  const edits: TagEdit[] = [];

  for (const section of $(HEADED_SECTION_SELECTOR).toArray()) {
    pushStartTagEdit(edits, html, section.sourceCodeLocation?.startTag, HEADED_SECTION_STYLE);
  }

  for (const box of $("section.aio-key-takeaways").toArray()) {
    pushStartTagEdit(edits, html, box.sourceCodeLocation?.startTag, TAKEAWAYS_BOX_STYLE);
    for (const list of $(box).children("ul, ol").toArray()) {
      pushStartTagEdit(edits, html, list.sourceCodeLocation?.startTag, TAKEAWAYS_LIST_STYLE);
    }

    const title = $(box).children().first();
    const isHeading = title.is("h1, h2, h3, h4, h5, h6");
    const location = title.get(0)?.sourceCodeLocation;
    // A paragraph is the title only when something follows it; alone, it is the text of the box.
    if (!location?.startTag || !location.endTag || !(isHeading || (title.is("p") && title.next().length > 0))) {
      continue;
    }
    const isFormerTitle =
      isHeading && title.children().length === 0 && title.text().trim() === FORMER_KEY_TAKEAWAYS_HEADING;
    // A title the editor changed keeps its words and links.
    const words = isFormerTitle
      ? KEY_TAKEAWAYS_TITLE
      : html.slice(location.startTag.endOffset, location.endTag.startOffset);
    edits.push({
      start: location.startOffset,
      end: location.endOffset,
      text: `<p style="${TAKEAWAYS_TITLE_STYLE}">${words}</p>`,
    });
  }

  return applyTagEdits(html, edits);
}
