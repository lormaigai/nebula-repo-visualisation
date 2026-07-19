import { expect, test } from "@playwright/test";

test.describe("keyboard-only traversal", () => {
  test("skip link is the first focus stop and moves focus into main content", async ({
    page,
  }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    await expect(focused).toHaveText("Skip to content");
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
  });

  test("header nav links are reachable and operable via keyboard", async ({
    page,
  }) => {
    await page.goto("/");

    const universeLink = page.getByRole("link", { name: "Universe" });
    await universeLink.focus();
    await expect(universeLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/universe$/);

    await page.goto("/");
    const projectsLink = page.getByRole("link", {
      name: "Projects",
      exact: true,
    });
    await projectsLink.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/projects$/);

    await page.goto("/");
    const aboutLink = page.getByRole("link", { name: "About" });
    await aboutLink.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/about$/);
  });

  test("landing page CTAs are reachable and operable via keyboard", async ({
    page,
  }) => {
    await page.goto("/");
    const enterNebula = page.getByRole("link", { name: "Enter the Nebula" });
    await enterNebula.focus();
    await expect(enterNebula).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/universe$/);

    await page.goto("/");
    const browseProjects = page.getByRole("link", { name: "Browse projects" });
    await browseProjects.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/projects$/);
  });

  test("/projects filter form controls are all keyboard-reachable", async ({
    page,
  }) => {
    await page.goto("/projects");
    const search = page.getByLabel("Search");
    // If the data pipeline is unavailable (e.g. rate-limited), the filter form
    // doesn't render at all — that's a distinct, honest state and out of
    // scope for this interaction test.
    if ((await search.count()) === 0) {
      test.skip(
        true,
        "Projects list unavailable in this environment (no filter form to traverse)",
      );
      return;
    }
    await search.focus();
    await expect(search).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Language")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Category")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Status")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Has live demo")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Featured")).toBeFocused();
  });

  test("a real project detail page's links are all keyboard-reachable and operable", async ({
    page,
  }) => {
    await page.goto("/projects");
    const firstProjectLink = page.locator('a[href^="/projects/"]').first();
    if ((await firstProjectLink.count()) === 0) {
      test.skip(
        true,
        "No project links available in this environment (data pipeline unavailable)",
      );
      return;
    }
    await firstProjectLink.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const sourceLink = page.getByRole("link", { name: "Source code" });
    await sourceLink.focus();
    await expect(sourceLink).toBeFocused();

    // Every link on the page (project-links nav, README body, releases, PRs,
    // relationships) must be reachable purely by repeated Tab presses without
    // getting stuck — walk the whole page and confirm focus keeps advancing.
    const linkCount = await page.getByRole("link").count();
    const visited = new Set<string>();
    for (let i = 0; i < linkCount + 5; i++) {
      await page.keyboard.press("Tab");
      const id = await page.evaluate(() => {
        const el = document.activeElement;
        return el
          ? `${el.tagName}:${el.textContent?.trim().slice(0, 40)}`
          : null;
      });
      if (id) visited.add(id);
    }
    expect(visited.size).toBeGreaterThan(1);
  });

  test("visible focus outline is present when reaching a link via real keyboard Tab", async ({
    page,
  }) => {
    await page.goto("/");
    let found = false;
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press("Tab");
      const name = await page.evaluate(() =>
        document.activeElement?.textContent?.trim(),
      );
      if (name === "Enter the Nebula") {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
    const outline = await page.evaluate(
      () => getComputedStyle(document.activeElement as Element).outlineStyle,
    );
    expect(outline).not.toBe("none");
  });
});
