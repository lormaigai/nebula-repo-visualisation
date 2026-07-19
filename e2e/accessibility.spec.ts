import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const ROUTES = [
  "/",
  "/universe",
  "/projects",
  "/about",
  "/projects/this-repo-does-not-exist-nebula-e2e",
];

for (const route of ROUTES) {
  test(`axe: ${route} has no accessibility violations`, async ({ page }) => {
    await page.goto(route);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      results.violations,
      JSON.stringify(results.violations, null, 2),
    ).toEqual([]);
  });
}

test("axe: a real, populated /projects/[repository] page has no accessibility violations", async ({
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
  const href = await firstProjectLink.getAttribute("href");
  await page.goto(href!);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations,
    JSON.stringify(results.violations, null, 2),
  ).toEqual([]);
});
