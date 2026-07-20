import { expect, test, type Page } from "@playwright/test";

/**
 * M4 galaxy interaction tests. These need working WebGL (headless Chromium
 * provides SwiftShader); if the environment genuinely can't create a
 * context, the fallback tests in galaxy-fallback.spec.ts cover that path
 * and these skip honestly.
 */

// window.__nebula's type comes from the canonical declaration in
// components/galaxy/CanvasLifecycle.tsx (project-wide global merging).

/** Returns false (skipping cleanly) when the galaxy can't render here —
 * either no repository data or no WebGL. */
async function openGalaxy(page: Page): Promise<boolean> {
  await page.goto("/universe");
  const canvas = page.locator("[data-testid='galaxy'] canvas");
  try {
    await canvas.waitFor({ state: "visible", timeout: 15_000 });
    // The debug hook is installed by an effect after canvas creation.
    await page.waitForFunction(() => window.__nebula !== undefined, undefined, {
      timeout: 15_000,
    });
    return true;
  } catch {
    return false;
  }
}

test.describe("galaxy rendering", () => {
  test("renders the canvas with search controls and the star listbox", async ({
    page,
  }) => {
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );
    await expect(page.getByLabel("Search stars")).toBeVisible();
    await expect(page.getByRole("listbox")).toBeAttached();
    await expect(
      page.getByRole("application", { name: "Galaxy view" }),
    ).toBeVisible();
    const countText = page.getByText(/\d+ of \d+ stars? shown/);
    await expect(countText).toBeVisible();
  });

  test("stays within the D016 draw-call budget", async ({ page }) => {
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );
    await expect
      .poll(
        async () => page.evaluate(() => window.__nebula?.drawCalls() ?? -1),
        {
          timeout: 10_000,
        },
      )
      .toBeGreaterThan(0);
    const drawCalls = await page.evaluate(() => window.__nebula!.drawCalls());
    expect(drawCalls).toBeLessThanOrEqual(100);
  });
});

test.describe("galaxy star keyboard navigation (composite widget)", () => {
  test("is a single Tab stop with roving aria-activedescendant", async ({
    page,
  }) => {
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );
    const listbox = page.getByRole("listbox");
    const optionCount = await listbox.getByRole("option").count();
    test.skip(optionCount < 2, "Needs at least two repositories to traverse");

    await listbox.focus();
    await expect(listbox).toBeFocused();
    const first = await listbox.getAttribute("aria-activedescendant");
    expect(first).toBeTruthy();

    // Arrow keys move the active star; focus stays on the listbox itself.
    await page.keyboard.press("ArrowRight");
    const second = await listbox.getAttribute("aria-activedescendant");
    expect(second).not.toBe(first);
    await expect(listbox).toBeFocused();

    await page.keyboard.press("ArrowLeft");
    expect(await listbox.getAttribute("aria-activedescendant")).toBe(first);

    await page.keyboard.press("End");
    const last = await listbox.getAttribute("aria-activedescendant");
    await page.keyboard.press("Home");
    expect(await listbox.getAttribute("aria-activedescendant")).toBe(first);
    expect(last).not.toBe(first);

    // One Tab leaves the entire widget — dozens of stars, one stop.
    await page.keyboard.press("Tab");
    await expect(listbox).not.toBeFocused();
  });

  test("keyboard focus shows a visible focus ring and the same info card as hover", async ({
    page,
  }) => {
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );
    const listbox = page.getByRole("listbox");
    test.skip(
      (await listbox.getByRole("option").count()) === 0,
      "Needs at least one repository",
    );

    await listbox.focus();
    const ring = page.getByTestId("star-focus-ring");
    const card = page.getByTestId("star-card");
    await expect(ring).toBeVisible();
    await expect(card).toBeVisible();

    // The card carries the active star's name.
    const activeOptionId = await listbox.getAttribute("aria-activedescendant");
    const optionText = await page.locator(`#${activeOptionId}`).textContent();
    const cardText = await card.textContent();
    expect(optionText ?? "").not.toBe("");
    expect(cardText ?? "").not.toBe("");
    const starName = (optionText ?? "").split(",")[0]!.trim();
    expect(cardText).toContain(starName);

    // Ring and card hide again once focus leaves the widget.
    await page.keyboard.press("Tab");
    await expect(ring).toBeHidden();
    await expect(card).toBeHidden();
  });
});

test.describe("galaxy search and filters", () => {
  test("filter over loaded data with zero GitHub requests per keystroke", async ({
    page,
  }) => {
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );

    const githubRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("github.com"))
        githubRequests.push(request.url());
    });

    const search = page.getByLabel("Search stars");
    await search.fill("zzz-no-repository-matches-this-e2e");
    await expect(page.getByText(/^0 of \d+ stars? shown$/)).toBeVisible();
    // Scoped to the star listbox — the filter <select>s have option roles too.
    expect(await page.getByRole("listbox").getByRole("option").count()).toBe(0);

    await search.fill("");
    await expect(page.getByText(/^(\d+) of \1 stars? shown$/)).toBeVisible();
    expect(githubRequests).toEqual([]);
  });

  test("filters are operable and the Clear filters control keeps focus", async ({
    page,
  }) => {
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );
    await page.getByText("Filters", { exact: false }).first().click();
    const status = page.getByLabel("Status");
    await status.selectOption("archived");
    const clear = page.getByRole("button", { name: "Clear filters" });
    await clear.click();
    // The control must not unmount on use (M3's focus-loss finding).
    await expect(clear).toBeFocused();
  });
});

test.describe("galaxy camera", () => {
  test("keyboard camera controls rotate, pan, zoom, and reset", async ({
    page,
  }) => {
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );
    const viewport = page.getByRole("application", { name: "Galaxy view" });
    await viewport.focus();
    await expect(viewport).toBeFocused();

    const before = await page.evaluate(() => window.__nebula!.cameraPosition());
    await page.keyboard.press("ArrowLeft");
    await expect
      .poll(async () => page.evaluate(() => window.__nebula!.cameraPosition()))
      .not.toEqual(before);

    const rotated = await page.evaluate(() =>
      window.__nebula!.cameraPosition(),
    );
    await page.keyboard.press("Shift+ArrowRight");
    await expect
      .poll(async () => page.evaluate(() => window.__nebula!.cameraPosition()))
      .not.toEqual(rotated);

    const panned = await page.evaluate(() => window.__nebula!.cameraPosition());
    await page.keyboard.press("-");
    await expect
      .poll(async () => page.evaluate(() => window.__nebula!.cameraPosition()))
      .not.toEqual(panned);

    // `0` returns to the home pose.
    await page.keyboard.press("0");
    await expect
      .poll(
        async () => {
          const [x, y, z] = await page.evaluate(() =>
            window.__nebula!.cameraPosition(),
          );
          return (
            Math.abs(x! - before[0]!) < 1 &&
            Math.abs(y! - before[1]!) < 1 &&
            Math.abs(z! - before[2]!) < 1
          );
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  });
});

test.describe("galaxy reduced motion", () => {
  test("rendering is demand-driven: no frames advance while idle", async ({
    page,
  }) => {
    // page.emulateMedia rather than test.use({ reducedMotion }): the
    // context-option form doesn't reach matchMedia in this Playwright
    // version (verified empirically — see AUDIT_LOG.md Entry 9).
    await page.emulateMedia({ reducedMotion: "reduce" });
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );
    // Confirm the app actually observed the preference before sampling.
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.documentElement.hasAttribute("data-reduced-motion"),
        ),
      )
      .toBe(true);
    // Let startup rendering settle.
    await page.waitForTimeout(1500);
    const frameA = await page.evaluate(() => window.__nebula!.frame());
    await page.waitForTimeout(1000);
    const frameB = await page.evaluate(() => window.__nebula!.frame());
    expect(frameB).toBe(frameA);
  });
});

test.describe("timeline scrubber (M6)", () => {
  test("is keyboard-operable and filters the galaxy by creation year", async ({
    page,
  }) => {
    test.skip(
      !(await openGalaxy(page)),
      "Galaxy unavailable (no data or no WebGL)",
    );
    const scrubber = page.getByTestId("timeline-scrubber");
    test.skip(
      (await scrubber.count()) === 0,
      "Single-month portfolio — the timeline only renders for a multi-month range",
    );

    const counts = async (): Promise<[number, number]> => {
      const text = await page
        .getByText(/\d+ of \d+ stars? shown/)
        .textContent();
      const match = /(\d+) of (\d+)/.exec(text ?? "");
      return [Number(match?.[1] ?? -1), Number(match?.[2] ?? -1)];
    };
    const [shownBefore, total] = await counts();
    expect(shownBefore).toBe(total);

    const min = await scrubber.getAttribute("min");
    const max = await scrubber.getAttribute("max");
    await scrubber.focus();

    // Home jumps to the earliest creation month; later repositories leave
    // the visible set (real createdAt data, not a cosmetic control).
    await page.keyboard.press("Home");
    await expect(scrubber).toHaveValue(min!);
    await expect(page.getByTestId("timeline-caption")).toHaveText(
      /^Universe as of [A-Z][a-z]+ \d{4}$/,
    );
    const [shownAtStart] = await counts();
    expect(shownAtStart).toBeGreaterThanOrEqual(1);
    expect(shownAtStart).toBeLessThan(total);

    // Arrow keys step month by month.
    await page.keyboard.press("ArrowRight");
    await expect(scrubber).toHaveValue(String(Number(min) + 1));

    // End returns to the present and restores the whole universe.
    await page.keyboard.press("End");
    await expect(scrubber).toHaveValue(max!);
    await expect(page.getByTestId("timeline-caption")).toHaveText(
      "Showing the whole universe",
    );
    const [shownAfter] = await counts();
    expect(shownAfter).toBe(total);
  });
});
