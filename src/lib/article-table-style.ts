import * as cheerio from "cheerio";

/**
 * Inline styles for article tables, so a table keeps its header color, borders, and row
 * colors after the HTML is pasted into WordPress or another CMS whose theme has no table CSS.
 * Only properties that WordPress keeps in post content (safe_style_css) are used.
 */
export const TABLE_SCROLL_WRAPPER_CLASS = "aio-table-scroll";

const SCROLL_WRAPPER_STYLE = "overflow:auto;margin:0 0 1.5em;";
const TABLE_STYLE = "width:100%;border-collapse:collapse;margin:0;";
const CELL_BASE_STYLE =
  "border:1px solid #cbd5e1;padding:10px 12px;text-align:left;vertical-align:top;line-height:1.6;";
const HEADER_CELL_STYLE = "background-color:#1e3a5f;color:#ffffff;font-weight:bold;";
const ROW_HEADER_CELL_STYLE = "background-color:#e8eef6;color:#1e3a5f;font-weight:bold;";
const BODY_CELL_STYLES = [
  "background-color:#ffffff;color:#1f2937;",
  "background-color:#f1f5f9;color:#1f2937;",
];
/** Tables with this many columns or more scroll sideways on phones instead of squeezing. */
const SCROLLING_COLUMN_COUNT = 3;
const MIN_COLUMN_WIDTH_PX = 140;

export type TagEdit = { start: number; end: number; text: string };

export function applyPortableTableStyles(html: string) {
  if (!/<table\b/i.test(html)) {
    return html;
  }

  const $ = cheerio.load(html, { sourceCodeLocationInfo: true }, false);
  const edits: TagEdit[] = [];

  for (const table of $("table").toArray()) {
    const tableLocation = table.sourceCodeLocation;
    if (!tableLocation?.startTag) continue;

    const rows = $(table)
      .find("tr")
      .toArray()
      .filter((row) => $(row).closest("table").get(0) === table);
    const hasHead = rows.some((row) => $(row).parent().is("thead"));
    const columnCount = Math.max(0, ...rows.map((row) => $(row).children("th, td").length));
    let bodyRowIndex = 0;

    for (const [rowIndex, row] of rows.entries()) {
      const cells = $(row).children("th, td").toArray();
      const isHeaderRow =
        $(row).parent().is("thead") ||
        (!hasHead && rowIndex === 0 && cells.length > 0 && cells.every((cell) => cell.tagName === "th"));
      for (const cell of cells) {
        const colorStyle = isHeaderRow
          ? HEADER_CELL_STYLE
          : cell.tagName === "th"
            ? ROW_HEADER_CELL_STYLE
            : BODY_CELL_STYLES[bodyRowIndex % BODY_CELL_STYLES.length];
        pushStartTagEdit(edits, html, cell.sourceCodeLocation?.startTag, `${CELL_BASE_STYLE}${colorStyle}`);
      }
      if (!isHeaderRow) bodyRowIndex += 1;
    }

    const tableStyle = `${TABLE_STYLE}${
      columnCount >= SCROLLING_COLUMN_COUNT ? `min-width:${columnCount * MIN_COLUMN_WIDTH_PX}px;` : ""
    }`;
    const parent = table.parent;
    const parentIsScrollWrapper =
      parent?.type === "tag" &&
      parent.tagName === "div" &&
      $(parent).hasClass(TABLE_SCROLL_WRAPPER_CLASS) &&
      $(parent).children().length === 1;

    if (parentIsScrollWrapper) {
      pushStartTagEdit(edits, html, parent.sourceCodeLocation?.startTag, SCROLL_WRAPPER_STYLE);
      pushStartTagEdit(edits, html, tableLocation.startTag, tableStyle);
      continue;
    }

    const tableStartTag = withStyle(
      html.slice(tableLocation.startTag.startOffset, tableLocation.startTag.endOffset),
      tableStyle,
    );
    edits.push({
      start: tableLocation.startTag.startOffset,
      end: tableLocation.startTag.endOffset,
      text: `<div class="${TABLE_SCROLL_WRAPPER_CLASS}" style="${SCROLL_WRAPPER_STYLE}">${tableStartTag}`,
    });
    edits.push({ start: tableLocation.endOffset, end: tableLocation.endOffset, text: "</div>" });
  }

  return applyTagEdits(html, edits);
}

/** Bytes outside the edited tags stay as they were. */
export function applyTagEdits(html: string, edits: TagEdit[]) {
  // Apply from the end; at the same offset the replacement goes first so an insertion lands
  // before it.
  return edits
    .sort((left, right) => right.start - left.start || right.end - left.end)
    .reduce((currentHtml, edit) => `${currentHtml.slice(0, edit.start)}${edit.text}${currentHtml.slice(edit.end)}`, html);
}

export function pushStartTagEdit(
  edits: TagEdit[],
  html: string,
  location: { startOffset: number; endOffset: number } | undefined,
  style: string,
) {
  if (!location) return;
  edits.push({
    start: location.startOffset,
    end: location.endOffset,
    text: withStyle(html.slice(location.startOffset, location.endOffset), style),
  });
}

function withStyle(startTag: string, style: string) {
  return startTag
    .replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s*(\/?)>$/, ` style="${style}"$1>`);
}
