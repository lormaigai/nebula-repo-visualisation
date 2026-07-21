import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * M5 selection / solar-system / return-navigation tests. Like the M4
 * galaxy suite, these need working WebGL and real repository data; they
 * skip honestly when either is unavailable.
 */

// window.__nebula's type comes from the canonical declaration in
// components/galaxy/CanvasLifecycle.tsx (project-wide global merging).

async function openGalaxy(page: Page): Promise<boolean> {
  await page.goto("/universe");
  const canvas = page.locator("[data-testid='galaxy'] canvas");
  try {
    await canvas.waitFor({ state: "visible", timeout: 15_000 });
    await page.waitForFunction(() => window.__nebula !== undefined, undefined, {
      timeout: 15_000,
    });
    return true;
  } catch {
    return false;
  }
}

/** Selects the star listbox's active star via Enter. Returns false when
 * there are no stars to select. */
async function selectFirstStar(page: Page): Promise<boolean> {
  const listbox = page.getByRole("listbox");
  if ((await listbox.getByRole("option").count()) === 0) return false;
  await listbox.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\?repo=[A-Za-z0-9_.-]+/);
  return true;
}

function cameraPosition(page: Page): Promise<number[]> {
  return page.evaluate(() => window.__nebula!.cameraPosition());
}

function distanceBetween(a: number[], b: number[]): number {
  return Math.hypot(
    (a[0] ?? 0) - (b[0] ?? 0),
    (a[1] ?? 0) - (b[1] ?? 0),
    (a[2] ?? 0) - (b[2] ?? 0),
  );
}

test.describe("star selection and URL state", () => {
  test("Enter on the focused star sets ?repo=, flies the camera, and opens the focus-trapped panel", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    const before = await cameraPosition(page);
    test.skip(!(await selectFirstStar(page)), "No stars available");

    // The detail panel is a modal dialog with focus inside.
    const panel = page.getByTestId("detail-panel");
    await expect(panel).toBeVisible();
    const focusInPanel = await page.evaluate(() => {
      const dialog = document.querySelector("[data-testid='detail-panel']");
      return dialog?.contains(document.activeElement) ?? false;
    });
    expect(focusInPanel).toBe(true);

    // Camera flew toward the star.
    await expect
      .poll(async () => distanceBetween(await cameraPosition(page), before), {
        timeout: 10_000,
      })
      .toBeGreaterThan(5);

    // The panel links to the canonical page and lists open PRs.
    await expect(
      panel.getByRole("link", { name: "Open full page" }),
    ).toBeVisible();
    await expect(panel.getByText(/Open pull requests \(\d+\)/)).toBeVisible();
  });

  test("a deep link to /universe?repo=<name> opens with that star selected", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    test.skip(!(await selectFirstStar(page)), "No stars available");
    const url = page.url();
    const name = new URL(url).searchParams.get("repo")!;

    // Fresh load of the deep link.
    await page.goto(url);
    await page.locator("[data-testid='galaxy'] canvas").waitFor();
    await page.waitForFunction(() => window.__nebula !== undefined, undefined, {
      timeout: 15_000,
    });
    await expect(page.getByTestId("detail-panel")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveURL(new RegExp(`\\?repo=${name}$`));
    // Camera is at the star, not at the home pose.
    await expect
      .poll(async () =>
        distanceBetween(
          await cameraPosition(page),
          [0, 34, 62], // home pose
        ),
      )
      .toBeGreaterThan(5);
  });

  test("the solar system links to the canonical project page", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    test.skip(!(await selectFirstStar(page)), "No stars available");
    const name = new URL(page.url()).searchParams.get("repo")!;
    await page.getByRole("link", { name: "Open full page" }).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${name}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("clicking a star on the canvas selects it", async ({ page }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    const listbox = page.getByRole("listbox");
    test.skip(
      (await listbox.getByRole("option").count()) === 0,
      "No stars available",
    );
    // Focus the listbox so the focus ring marks the active star's screen
    // position, then click exactly there.
    await listbox.focus();
    const ring = page.getByTestId("star-focus-ring");
    await expect(ring).toBeVisible();
    const box = await ring.boundingBox();
    test.skip(box === null, "Focus ring not measurable");
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page).toHaveURL(/\?repo=[A-Za-z0-9_.-]+/);
    await expect(page.getByTestId("detail-panel")).toBeVisible();
  });
});

test.describe("return navigation — one code path", () => {
  test("Escape closes the panel first, then deselects; focus returns to the trigger", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    const before = await cameraPosition(page);
    test.skip(!(await selectFirstStar(page)), "No stars available");
    await page.waitForTimeout(2000); // let the fly-in settle

    // Escape #1 — innermost layer: the panel closes, selection remains.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("detail-panel")).toBeHidden();
    await expect(page).toHaveURL(/\?repo=/);
    await expect(page.getByRole("listbox")).toBeFocused();

    // Escape #2 — deselects: URL cleans up, camera returns to the saved
    // pose, focus returns to the selection trigger (the listbox).
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/universe$/);
    await expect
      .poll(async () => distanceBetween(await cameraPosition(page), before), {
        timeout: 10_000,
      })
      .toBeLessThan(1.5);
    await expect(page.getByRole("listbox")).toBeFocused();
    // The solar-system chrome is gone.
    await expect(page.getByTestId("return-to-galaxy")).toHaveCount(0);
  });

  test("the browser Back button deselects through the same path", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    const before = await cameraPosition(page);
    test.skip(!(await selectFirstStar(page)), "No stars available");
    await page.waitForTimeout(2000);

    await page.goBack();
    await expect(page).toHaveURL(/\/universe$/);
    await expect(page.getByTestId("detail-panel")).toHaveCount(0);
    await expect
      .poll(async () => distanceBetween(await cameraPosition(page), before), {
        timeout: 10_000,
      })
      .toBeLessThan(1.5);
    await expect(page.getByRole("listbox")).toBeFocused();
  });

  test("the explicit close control deselects and restores the camera", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    const before = await cameraPosition(page);
    test.skip(!(await selectFirstStar(page)), "No stars available");
    await page.waitForTimeout(2000);
    // Close the panel via its button, then use the on-screen close control.
    await page.getByRole("button", { name: "Close project details" }).click();
    await page.getByTestId("return-to-galaxy").click();
    await expect(page).toHaveURL(/\/universe$/);
    await expect
      .poll(async () => distanceBetween(await cameraPosition(page), before), {
        timeout: 10_000,
      })
      .toBeLessThan(1.5);
  });

  test("retargeting to a second star still returns to the galaxy in one step", async ({
    page,
  }) => {
    // Regression (M5 threejs review): selecting star A and then star B
    // used to push two history entries, so one Escape/Back landed back on
    // star A's solar system instead of the galaxy.
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    const listbox = page.getByRole("listbox");
    test.skip(
      (await listbox.getByRole("option").count()) < 2,
      "Needs at least two stars",
    );
    const before = await cameraPosition(page);
    test.skip(!(await selectFirstStar(page)), "No stars available");
    const firstName = new URL(page.url()).searchParams.get("repo")!;

    await page.keyboard.press("Escape"); // close panel; focus → listbox
    await expect(page.getByTestId("detail-panel")).toBeHidden();
    await page.keyboard.press("ArrowDown"); // move the cursor to another star
    await page.keyboard.press("Enter"); // retarget without deselecting
    await expect(page).toHaveURL(/\?repo=/);
    expect(new URL(page.url()).searchParams.get("repo")).not.toBe(firstName);

    await page.keyboard.press("Escape"); // close the second panel
    await page.keyboard.press("Escape"); // ONE deselect
    await expect(page).toHaveURL(/\/universe$/);
    await expect
      .poll(async () => distanceBetween(await cameraPosition(page), before), {
        timeout: 10_000,
      })
      .toBeLessThan(1.5);
    await expect(page.getByRole("listbox")).toBeFocused();
  });

  test("filters and search survive a selection round-trip", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    const search = page.getByLabel("Search stars");
    await search.fill("a");
    const countText = await page
      .getByText(/\d+ of \d+ stars? shown/)
      .textContent();
    test.skip(!(await selectFirstStar(page)), "No matching stars");
    await page.keyboard.press("Escape"); // close panel
    await page.keyboard.press("Escape"); // deselect
    await expect(page).toHaveURL(/\/universe$/);
    await expect(search).toHaveValue("a");
    await expect(page.getByText(/\d+ of \d+ stars? shown/)).toHaveText(
      countText ?? "",
    );
  });
});

test.describe("camera transition semantics (D015)", () => {
  test("user input during the fly-in fast-forwards it to the destination", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    test.skip(!(await selectFirstStar(page)), "No stars available");
    // Close the modal panel so pointer input reaches the canvas, then
    // immediately interrupt the still-running transition.
    await page.keyboard.press("Escape");
    const viewport = page.locator("[data-testid='galaxy-viewport']");
    const box = (await viewport.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -60);
    // Fast-forward means the orbit target snaps to the star immediately —
    // two samples shortly after the interrupt must already agree.
    await page.waitForTimeout(150);
    const targetA = await page.evaluate(() => window.__nebula!.cameraTarget());
    await page.waitForTimeout(500);
    const targetB = await page.evaluate(() => window.__nebula!.cameraTarget());
    expect(distanceBetween(targetA, targetB)).toBeLessThan(0.05);
    // And the target is the star, not the galaxy origin/home target.
    expect(distanceBetween(targetA, [0, 0, 0])).toBeGreaterThan(1);
  });
});

test.describe("performance budgets (D016)", () => {
  test("draw calls stay within budget with a solar system open", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    test.skip(!(await selectFirstStar(page)), "No stars available");
    // Wait for the detail fetch to settle so late planets/comets are
    // mounted before measuring.
    await page
      .getByTestId("detail-panel")
      .getByText(/Open pull requests \(\d+\)|couldn't be loaded|rate limit/)
      .waitFor({ timeout: 15_000 });
    await page.waitForTimeout(500); // a few rendered frames with everything up
    const drawCalls = await page.evaluate(() => window.__nebula!.drawCalls());
    expect(drawCalls).toBeGreaterThan(0);
    expect(drawCalls).toBeLessThanOrEqual(100);
  });
});

test.describe("solar-system accessibility", () => {
  test("axe: the open detail panel has no accessibility violations", async ({
    page,
  }) => {
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    test.skip(!(await selectFirstStar(page)), "No stars available");
    await expect(page.getByTestId("detail-panel")).toBeVisible();
    // Wait for the detail fetch to settle so the full panel content scans.
    await page
      .getByTestId("detail-panel")
      .getByText(/Open pull requests \(\d+\)|couldn't be loaded|rate limit/)
      .waitFor({ timeout: 15_000 });
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      results.violations,
      JSON.stringify(results.violations, null, 2),
    ).toEqual([]);
  });
});

declare global {
  interface Window {
    /** Reduced-motion cut sampler (this spec only): camera positions
     * recorded every page rAF, so cut-vs-tween is judged on the page's
     * own frame timeline — wall-clock waits are flaky under CPU load. */
    __cutSamples?: number[][];
    __cutSamplerId?: number;
  }
}

test.describe("reduced motion (crossfade cuts)", () => {
  const startSampling = (page: Page) =>
    page.evaluate(() => {
      window.__cutSamples = [];
      const record = () => {
        window.__cutSamples!.push(window.__nebula!.cameraPosition());
        window.__cutSamplerId = requestAnimationFrame(record);
      };
      record();
    });
  const stopSampling = (page: Page) =>
    page.evaluate(() => {
      if (window.__cutSamplerId !== undefined) {
        cancelAnimationFrame(window.__cutSamplerId);
      }
      return window.__cutSamples ?? [];
    });
  /** A cut never shows the camera in transit: every rAF-timeline sample
   * sits at one endpoint pose or the other. A tween advances on that same
   * rAF timeline, so it would leave in-between samples no matter how
   * slowly a loaded machine delivers frames. */
  const expectOnlyEndpoints = (
    samples: number[][],
    a: number[],
    b: number[],
  ) => {
    for (const sample of samples) {
      const nearest = Math.min(
        distanceBetween(sample, a),
        distanceBetween(sample, b),
      );
      expect(nearest).toBeLessThan(0.5);
    }
  };

  test("selection and return happen as cuts, not camera tweens", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    test.skip(!(await openGalaxy(page)), "Galaxy unavailable");
    const before = await cameraPosition(page);

    await startSampling(page);
    test.skip(!(await selectFirstStar(page)), "No stars available");
    await expect
      .poll(async () => distanceBetween(await cameraPosition(page), before), {
        timeout: 10_000,
      })
      .toBeGreaterThan(5);
    const flySamples = await stopSampling(page);
    const atStar = await cameraPosition(page);
    expect(flySamples.length).toBeGreaterThan(0);
    expectOnlyEndpoints(flySamples, before, atStar);

    await page.keyboard.press("Escape"); // close panel
    await expect(page.getByTestId("detail-panel")).toBeHidden();
    await startSampling(page);
    await page.keyboard.press("Escape"); // deselect
    // Waits on the URL — the app's own source of truth for selection
    // (D011/D015) — not a fixed sleep. The explicit 10s timeout matches the
    // camera-position polls immediately below for the same interaction;
    // investigation (M8 release-check) found `deselect()` -> `history.back()`
    // -> popstate consistently resolves in low single-digit milliseconds even
    // under synthetic 40x CPU throttling and multiple concurrent real WebGL
    // browser instances, so this only needed to stop relying on the 5s
    // implicit default, which was tighter than every neighboring wait in
    // this same test for no documented reason.
    await expect(page).toHaveURL(/\/universe$/, { timeout: 10_000 });
    await expect
      .poll(async () => distanceBetween(await cameraPosition(page), before), {
        timeout: 10_000,
      })
      .toBeLessThan(0.5);
    const returnSamples = await stopSampling(page);
    expect(returnSamples.length).toBeGreaterThan(0);
    expectOnlyEndpoints(returnSamples, atStar, before);
  });
});
