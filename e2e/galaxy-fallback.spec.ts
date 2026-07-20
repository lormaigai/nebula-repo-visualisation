import { expect, test } from "@playwright/test";

/**
 * WebGL-unavailable path (docs/ARCHITECTURE.md): Chromium is launched with
 * WebGL disabled, so client-side context creation genuinely fails — the
 * same signal a blocked GPU or disabled WebGL produces in the field.
 */

test.use({
  launchOptions: {
    args: ["--disable-webgl", "--disable-webgl2", "--disable-3d-apis"],
  },
});

test("WebGL unavailable: /universe renders the accessible experience inline", async ({
  page,
}) => {
  await page.goto("/universe");
  const fallbackNotice = page.getByText(
    "The 3D galaxy can't render here because WebGL isn't available.",
  );
  // If the repository list itself couldn't load (e.g. GitHub rate limit in
  // this environment), the server renders its own honest error state and
  // the WebGL fallback never mounts — skip rather than fail on data.
  const dataError = page.getByText("The galaxy can't load right now");
  await expect(fallbackNotice.or(dataError).first()).toBeVisible({
    timeout: 15_000,
  });
  if (await dataError.isVisible()) {
    test.skip(true, "Repository data unavailable (server error state shown)");
    return;
  }
  await expect(fallbackNotice).toBeVisible();
  // Never a dead canvas.
  await expect(page.locator("canvas")).toHaveCount(0);
  // The full accessible experience is inline (filter form or its honest
  // empty/error state — same component as /projects).
  const search = page.getByLabel("Search");
  const unavailable = page.getByText(/Loading projects|No projects match/);
  await expect(search.or(unavailable).first()).toBeVisible({ timeout: 15_000 });
});

test("WebGL unavailable: ?repo= deep link resolves to the accessible project page", async ({
  page,
}) => {
  // Find a real repository name first so the redirect lands on a real page.
  await page.goto("/projects");
  const firstProjectLink = page.locator('a[href^="/projects/"]').first();
  if ((await firstProjectLink.count()) === 0) {
    test.skip(true, "No project links available (data pipeline unavailable)");
    return;
  }
  const href = await firstProjectLink.getAttribute("href");
  const name = href!.split("/").pop()!;

  await page.goto(`/universe?repo=${name}`);
  await page.waitForURL(`**/projects/${name}`, { timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
