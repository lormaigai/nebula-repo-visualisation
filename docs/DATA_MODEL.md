# DATA_MODEL.md — Nebula Repository Data Model

Nebula's data model has two layers: **GitHub-derived fields**, fetched
server-side from the GitHub REST API, and **local override fields**,
authored by the site owner to add curation and narrative that GitHub does
not provide. Neither layer requires a database — GitHub is queried live
(with caching/revalidation, see `docs/ARCHITECTURE.md`), and local
overrides live in version-controlled data files in the repository.

## GitHub-derived fields

### List-phase fields (from the paginated repository-list response)

All of the following come from a single paginated call series
(`GET /users/{user}/repos`, 100 per page) — no per-repository calls:

| Field | Description |
|---|---|
| `id` | GitHub numeric repository ID |
| `nodeId` | GitHub GraphQL node ID |
| `name` | Repository name (also the route param — see note below) |
| `fullName` | `owner/name` |
| `owner` | Owner login (and avatar URL) |
| `description` | Repository description |
| `repositoryUrl` | Canonical GitHub URL |
| `homepageUrl` | Repository homepage/demo URL, if set (validated before use) |
| `createdAt` | Creation timestamp |
| `updatedAt` | Last metadata update timestamp |
| `pushedAt` | Last push timestamp (drives "recent activity" and derived dormancy) |
| `primaryLanguage` | GitHub's single best-guess `language` string from the list response |
| `topics` | GitHub topics |
| `stargazerCount` | Star count |
| `forkCount` | Fork count |
| `repositorySize` | Repository size (drives "repository scale") |
| `archived` | Archived flag |
| `fork` | Whether this repository is itself a fork (see fork policy below) |
| `defaultBranch` | Default branch name |
| `visibility` | Visibility (must be `public` to appear at all) |
| `license` | License identifier, if any |
| `openIssueCount` | GitHub's `open_issues_count`. **Caveat: this number includes open pull requests** (GitHub's REST API models PRs as issues). It must never be used as a pure issue count or as a PR count. |

**Route-param note:** `name` is used directly as the `[repository]` route
param. GitHub restricts repository names to `[A-Za-z0-9_.-]`, so names are
URL-safe without encoding; the special `.github` repository is excluded
from the galaxy by the normalization layer.

### Selection-phase fields (fetched only when a repository is selected)

Each of these costs one additional API call per repository, so none of
them load in the list phase:

| Field | Description |
|---|---|
| `languages` | Full per-language byte breakdown (`GET /repos/{owner}/{repo}/languages`) |
| `readme` | Rendered README content (`GET /repos/{owner}/{repo}/readme`) |
| `releases` | Release list — tag, name, date, notes (`GET /repos/{owner}/{repo}/releases`) |
| `openPullRequests` | Open PRs — count plus per-PR `title`, `url`, `createdAt` (`GET /repos/{owner}/{repo}/pulls?state=open`). Drives the solar-system PR comets. Never derived from `openIssueCount`. |

## Fork policy

Repositories with `fork: true` are **excluded by default** — a portfolio
shows original work unless the author says otherwise. A fork can be
re-included deliberately via the `includeFork: true` override, in which
case it renders like any other repository. (Decision D012 in
`docs/DECISIONS.md`.)

## Local override fields

| Field | Description |
|---|---|
| `customTitle` | Display title override |
| `customSummary` | Curated one/two-line summary, overrides `description` |
| `category` | Author-assigned category (constellation anchor) |
| `projectStatus` | e.g. `active`, `dormant`, `archived`, `experimental` — overrides the derived default below |
| `projectScale` | Author-assigned scale override for star size |
| `featured` | Boolean — renders the "ring" treatment (the ring means featured, and only featured — see `docs/VISUAL_LANGUAGE.md`) |
| `hidden` | Boolean — excludes the repository from the galaxy entirely |
| `experimental` | Boolean — renders as a comet regardless of age |
| `includeFork` | Boolean — re-includes a `fork: true` repository (see fork policy) |
| `award` | Optional award/recognition label |
| `screenshots` | List of screenshot URLs (each with alt text) |
| `architectureUrl` | Link to architecture documentation/diagram |
| `documentationUrl` | Link to external documentation |
| `devlogUrl` | Link to a devlog/story write-up |
| `customDemoUrl` | Demo URL override, takes precedence over `homepageUrl` |
| `relationships` | List of repository full names this project has a wormhole to |
| `influencedProjects` | List of repository full names this (archived) project influenced — drives the black-hole treatment |
| `visualVariant` | Optional explicit visual variant override |
| `manualOrder` | Optional explicit ordering override for stable sorting |

## Override file format

Overrides live in a single typed TypeScript module, `data/overrides.ts`:

```ts
export const overrides: Record<string /* fullName: owner/name */, RepoOverride>
```

A companion `data/site.ts` holds site-level configuration: the owner
login (`lormaigai`), display name, intro copy, and the curated
topic→category map used by the category fallback chain below. Both files
are version-controlled, reviewed as ordinary code, and type-checked by
the strict compiler. The merge function warns at build time about
override keys that match no fetched repository (typo detection) and is
unit tested.

## Derived fields

Computed in the normalization layer from GitHub data plus overrides —
never stored, always recomputed deterministically:

- **`projectStatus` default** (when no override is set): `archived` if
  the GitHub `archived` flag is true; otherwise `dormant` if `pushedAt`
  is more than 18 months before the fetch time (evaluated server-side at
  fetch/revalidation time, so it cannot flicker between client renders);
  otherwise `active`.
- **Comet treatment** (galaxy-level): `experimental` override is true OR
  `createdAt` is within the last 90 days.
- **Black-hole treatment:** `archived` AND a non-empty
  `influencedProjects` override. An archived repository **without** an
  explicit influence relationship is a dark star or archived entry, never
  a black hole.
- **`hasLiveDemo`:** `customDemoUrl ?? homepageUrl` is present and parses
  as a valid `http(s)` URL. Drives the demo planet and the
  "has live demo" filter/badge — it does **not** drive the ring.
- **Category** (constellation anchor), fallback chain: override
  `category` → first `topic` present in the curated topic→category map in
  `data/site.ts` → `primaryLanguage` → the literal catch-all category
  `"uncharted"`. Every repository therefore always has an anchor.

## What loads when

- **Initial load (galaxy + accessible list):** list-phase GitHub fields
  plus all local override fields and derived fields. This is exactly one
  paginated call series — cheap by construction.
- **On repository selection only:** the selection-phase fields
  (`languages`, `readme`, `releases`, `openPullRequests`) are fetched (or
  read from cache), along with any override-linked content
  (`screenshots`, `architectureUrl`, `documentationUrl`, `devlogUrl`).
  Nothing expensive loads before a visitor asks for it.

**Rate-limit budget:** unauthenticated GitHub REST access allows 60
requests/hour per IP. The initial list costs `ceil(repoCount / 100)`
requests; each selection costs at most 4. Because all fetching is
server-side with a 1-hour revalidation window (see
`docs/ARCHITECTURE.md`), this cost is paid per revalidation, not per
visitor, and fits comfortably inside the unauthenticated budget even with
no token configured. A server-only token simply raises headroom.

## Deterministic layout strategy

The galaxy layout is a pure function of repository data — the same input
always produces the same output, with no reliance on client-side
randomness, load order, or animation state. It is implemented as
`layoutGalaxy(repos) → { id, position, size, groupId }[]` and specified
as follows (decision D014):

1. **PRNG:** mulberry32, seeded per use by an FNV-1a hash of stable
   string inputs (repository `id`, category name). No `Math.random`, no
   `Date.now`.
2. **Category anchors keyed by category identity, not ordinal.** A
   category's anchor angle is `hash(categoryName) mod 2π` and its anchor
   radius comes from a fixed band derived from the same hash — so adding
   or removing a category never moves any other category's anchor.
   Constellations occupy the same region across visits and across data
   changes.
3. **Seeded star offset.** A repository's position is its category anchor
   plus a seeded polar sample inside a flattened disc of **fixed** radius
   (independent of how many repositories share the category):
   `r = sqrt(u) · R`, `θ = 2π·v`, plus a small seeded y-jitter for depth,
   where `u`, `v` come from the PRNG seeded on the repository `id`.
4. **Collision avoidance** is a deterministic post-process over a
   **global** spatial hash (so stars from adjacent constellations cannot
   overlap either): repositories are processed in ascending-`id` order;
   when two stars are closer than the sum of their radii plus a margin,
   the later one is nudged along a seeded fixed direction, for a bounded
   number of iterations. **Overflow rule:** if still unresolved after the
   bound, the star marches outward along a deterministic spiral until
   clear. Consequence: adding a new repository never moves existing stars
   except those directly involved in a new collision.
5. **Stable ordering** — anywhere repositories are listed or iterated
   (accessible list, layout resolution, search-result ties), the sort
   order is a fixed comparator (`manualOrder`, then `createdAt`, then
   `id`) so ordering never depends on fetch order or object-key
   iteration.
6. **Star size** is a clamped logarithmic scale of `repositorySize`,
   overridden by `projectScale` when set.

The same repository data must produce the same galaxy layout between
visits. M4 must include unit tests asserting both properties: (a) the
same fixture run twice produces deep-equal output, and (b) a fixture with
one added repository leaves every pre-existing position unchanged except
stars directly involved in a new collision.
