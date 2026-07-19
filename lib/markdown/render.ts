import { Marked } from "marked";
import type { RendererObject, Tokens } from "marked";
import sanitizeHtml from "sanitize-html";

const BADGE_HOSTNAME_PATTERNS: RegExp[] = [
  /(^|\.)img\.shields\.io$/,
  /(^|\.)shields\.io$/,
  /(^|\.)badge\.fury\.io$/,
  /(^|\.)badgen\.net$/,
  /(^|\.)travis-ci\.(com|org)$/,
  /(^|\.)circleci\.com$/,
  /(^|\.)codecov\.io$/,
];

const BADGE_PATH_PATTERNS: RegExp[] = [
  /\/badge(\.svg|\/)/i,
  /\/workflows\/.*\/badge\.svg$/i,
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Common badge-hosting services (build status, coverage, npm version, etc.) — decorative, get alt="". */
export function isBadgeUrl(src: string): boolean {
  try {
    const { hostname, pathname } = new URL(src);
    if (BADGE_HOSTNAME_PATTERNS.some((pattern) => pattern.test(hostname)))
      return true;
    return BADGE_PATH_PATTERNS.some((pattern) => pattern.test(pathname));
  } catch {
    return false;
  }
}

/** Last-resort contextual alt text derived from the image's filename. */
export function filenameAlt(src: string): string {
  try {
    const { pathname } = new URL(src, "https://example.invalid");
    const base = pathname.split("/").filter(Boolean).pop() ?? "";
    const withoutExtension = base.replace(/\.[a-zA-Z0-9]+$/, "");
    const decoded = decodeURIComponent(withoutExtension);
    const spaced = decoded.replace(/[-_]+/g, " ").trim();
    return spaced.length > 0 ? spaced : "Image";
  } catch {
    return "Image";
  }
}

/**
 * Renderer overrides implementing docs/EXPERIENCE_SPEC.md's README rendering
 * rules (heading demotion, contextual image alt fallbacks, focusable
 * scrollable code blocks) plus two accessibility fixes to marked's own
 * defaults: task-list checkboxes get a real accessible name via a wrapping
 * <label>, and tables get the same focusable/scrollable treatment as code
 * blocks so a wide table can't force page-level horizontal scroll. Every
 * other markdown construct (links, plain lists, emphasis, ...) falls
 * through to marked's default rendering.
 */
function createRendererOverrides(): RendererObject {
  return {
    heading(token: Tokens.Heading): string {
      const depth = Math.min(token.depth + 1, 6);
      const text = this.parser.parseInline(token.tokens);
      return `<h${depth}>${text}</h${depth}>\n`;
    },
    image(token: Tokens.Image): string {
      const authoredAlt = token.text;
      const alt =
        authoredAlt && authoredAlt.length > 0
          ? authoredAlt
          : isBadgeUrl(token.href)
            ? ""
            : filenameAlt(token.href);
      const titleAttr = token.title
        ? ` title="${escapeHtml(token.title)}"`
        : "";
      return `<img src="${escapeHtml(token.href)}" alt="${escapeHtml(alt)}"${titleAttr}>`;
    },
    code(token: Tokens.Code): string {
      const lang = token.lang?.trim().split(/\s+/)[0];
      const langClass = lang ? ` class="language-${escapeHtml(lang)}"` : "";
      const label = lang ? `${lang} code sample` : "Code sample";
      return `<pre tabindex="0" role="region" aria-label="${escapeHtml(label)}"><code${langClass}>${escapeHtml(token.text)}</code></pre>\n`;
    },
    listitem(token: Tokens.ListItem): string {
      if (!token.task) {
        return `<li>${this.parser.parse(token.tokens)}</li>\n`;
      }
      // marked injects a synthetic "checkbox" token as tokens[0] for task list
      // items; render the checkbox and its text inside a <label> so the
      // checkbox has a real accessible name instead of an unlabeled sibling
      // (marked's default output leaves them as bare, unassociated siblings).
      const [, ...rest] = token.tokens;
      const text = this.parser.parse(rest);
      const checkedAttr = token.checked ? " checked" : "";
      return `<li><label><input type="checkbox"${checkedAttr} disabled> ${text}</label></li>\n`;
    },
    table(token: Tokens.Table): string {
      const alignAttr = (align: (typeof token.align)[number]) =>
        align ? ` align="${align}"` : "";
      const headerCells = token.header
        .map(
          (cell, index) =>
            `<th scope="col"${alignAttr(token.align[index] ?? null)}>${this.parser.parseInline(cell.tokens)}</th>`,
        )
        .join("");
      const bodyRows = token.rows
        .map(
          (row) =>
            `<tr>${row.map((cell, index) => `<td${alignAttr(token.align[index] ?? null)}>${this.parser.parseInline(cell.tokens)}</td>`).join("")}</tr>`,
        )
        .join("\n");
      // Wrapped scrollable/focusable like code blocks: a wide README table
      // must stay keyboard-scrollable rather than forcing page-level
      // horizontal scroll on narrow viewports.
      return `<div tabindex="0" role="region" aria-label="Table"><table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>\n`;
    },
  };
}

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "a",
    "strong",
    "em",
    "del",
    "code",
    "pre",
    "ul",
    "ol",
    "li",
    "blockquote",
    "hr",
    "br",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "img",
    "input",
    "label",
    "div",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    img: ["src", "alt", "title"],
    pre: ["tabindex", "role", "aria-label"],
    div: ["tabindex", "role", "aria-label"],
    code: ["class"],
    th: ["align", "scope"],
    td: ["align"],
    input: ["type", "checked", "disabled"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowProtocolRelative: false,
};

/**
 * Renders a repository README to sanitized HTML per
 * docs/EXPERIENCE_SPEC.md's README rendering rules. Pure given the same
 * markdown input.
 */
export function renderReadme(markdown: string): string {
  const md = new Marked();
  md.use({ renderer: createRendererOverrides() });
  const html = md.parse(markdown, { async: false });
  if (typeof html !== "string") {
    throw new Error(
      "renderReadme: expected synchronous string output from marked",
    );
  }
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}
