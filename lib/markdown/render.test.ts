import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filenameAlt, isBadgeUrl, renderReadme } from "./render.ts";

describe("renderReadme — heading demotion", () => {
  it("demotes an h1 to h2", () => {
    const html = renderReadme("# Title");
    assert.match(html, /<h2>Title<\/h2>/);
    assert.doesNotMatch(html, /<h1>/);
  });

  it("demotes an h2 to h3", () => {
    const html = renderReadme("## Subheading");
    assert.match(html, /<h3>Subheading<\/h3>/);
  });

  it("caps demotion at h6", () => {
    const html = renderReadme("###### Deepest");
    assert.match(html, /<h6>Deepest<\/h6>/);
  });
});

describe("renderReadme — image alt fallbacks", () => {
  it("preserves explicit author-provided alt text", () => {
    const html = renderReadme(
      "![A screenshot of the app](https://example.com/shot.png)",
    );
    assert.match(html, /alt="A screenshot of the app"/);
  });

  it("gives badge-hosted images an empty alt (decorative)", () => {
    const html = renderReadme("![](https://img.shields.io/npm/v/foo.svg)");
    assert.match(html, /alt=""/);
  });

  it("falls back to a filename-derived alt for a non-badge image with no alt text", () => {
    const html = renderReadme("![](https://example.com/dashboard-preview.png)");
    assert.match(html, /alt="dashboard preview"/);
  });
});

describe("isBadgeUrl", () => {
  it("recognizes shields.io URLs", () => {
    assert.equal(isBadgeUrl("https://img.shields.io/npm/v/foo.svg"), true);
  });

  it("recognizes a GitHub Actions workflow badge path", () => {
    assert.equal(
      isBadgeUrl(
        "https://github.com/owner/repo/actions/workflows/ci.yml/badge.svg",
      ),
      true,
    );
  });

  it("does not treat an ordinary screenshot URL as a badge", () => {
    assert.equal(
      isBadgeUrl("https://example.com/screenshots/dashboard.png"),
      false,
    );
  });
});

describe("filenameAlt", () => {
  it("derives readable alt text from a hyphenated filename", () => {
    assert.equal(
      filenameAlt("https://example.com/path/dashboard-preview.png"),
      "dashboard preview",
    );
  });

  it("derives readable alt text from an underscored filename", () => {
    assert.equal(
      filenameAlt("https://example.com/home_screen.png"),
      "home screen",
    );
  });

  it("falls back to a generic label when the URL has no filename segment", () => {
    assert.equal(filenameAlt("https://example.com/"), "Image");
  });
});

describe("renderReadme — focusable, labeled code blocks", () => {
  it("wraps a fenced code block in a focusable, labeled <pre>", () => {
    const html = renderReadme("```typescript\nconst x = 1;\n```");
    assert.match(
      html,
      /<pre tabindex="0" role="region" aria-label="typescript code sample">/,
    );
    assert.match(
      html,
      /<code class="language-typescript">const x = 1;<\/code>/,
    );
  });

  it("labels a code block with no language generically", () => {
    const html = renderReadme("```\nplain text\n```");
    assert.match(html, /aria-label="Code sample"/);
  });

  it("escapes HTML-significant characters inside code blocks", () => {
    const html = renderReadme("```\n<script>alert(1)</script>\n```");
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
  });
});

describe("renderReadme — GFM task-list checkboxes have a real accessible name", () => {
  it("wraps a checked task item's checkbox and text in a <label>", () => {
    const html = renderReadme("- [x] done task");
    assert.match(
      html,
      /<label><input type="checkbox" checked disabled \/?> done task<\/label>/,
    );
  });

  it("wraps an unchecked task item's checkbox and text in a <label>", () => {
    const html = renderReadme("- [ ] not done");
    assert.match(
      html,
      /<label><input type="checkbox" disabled \/?> not done<\/label>/,
    );
    assert.doesNotMatch(html, /checked/);
  });

  it("leaves an ordinary (non-task) list item unaffected", () => {
    const html = renderReadme("- plain item");
    assert.match(html, /<li>plain item<\/li>/);
    assert.doesNotMatch(html, /<label>/);
  });
});

describe("renderReadme — tables are focusable and scrollable, with header scope", () => {
  it("wraps a table in a focusable, labeled scroll region", () => {
    const html = renderReadme(
      "| Name | Version |\n| --- | --- |\n| foo | 1.0 |",
    );
    assert.match(html, /<div tabindex="0" role="region" aria-label="Table">/);
  });

  it('gives header cells scope="col" for programmatic header association', () => {
    const html = renderReadme(
      "| Name | Version |\n| --- | --- |\n| foo | 1.0 |",
    );
    assert.match(
      html,
      /<th scope="col">Name<\/th><th scope="col">Version<\/th>/,
    );
  });
});

describe("renderReadme — sanitization", () => {
  it("strips raw <script> tags entirely", () => {
    const html = renderReadme("Hello\n\n<script>alert('xss')</script>");
    assert.doesNotMatch(html, /<script/);
    assert.doesNotMatch(html, /alert/);
  });

  it("strips javascript: URIs from raw HTML img src", () => {
    const html = renderReadme('<img src="javascript:alert(1)">');
    assert.doesNotMatch(html, /javascript:/);
  });

  it("strips inline event handlers from raw HTML", () => {
    const html = renderReadme(
      '<img src="https://example.com/x.png" onerror="alert(1)">',
    );
    assert.doesNotMatch(html, /onerror/);
  });

  it("preserves ordinary safe markdown content unchanged in spirit", () => {
    const html = renderReadme(
      "Some **bold** and _italic_ text with a [link](https://example.com).",
    );
    assert.match(html, /<strong>bold<\/strong>/);
    assert.match(html, /<em>italic<\/em>/);
    assert.match(html, /<a href="https:\/\/example\.com">link<\/a>/);
  });
});
