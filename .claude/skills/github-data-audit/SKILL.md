---
name: github-data-audit
description: Manually invoked audit of the GitHub repository data pipeline — pagination, missing fields, forks, archived repos, rate limits, token handling, caching, normalization, overrides, deterministic positions, and empty-account behaviour.
disable-model-invocation: true
---

# GitHub Data Audit

Audits the correctness and robustness of Nebula's GitHub data pipeline
(`docs/DATA_MODEL.md`, `docs/ARCHITECTURE.md`) against real or realistic
data — not just a read of the fetching code.

## Audit checklist

- **Repository pagination.** Confirm the pipeline walks every page of
  results rather than only the first, for accounts with more repositories
  than one page returns.
- **Missing descriptions.** Confirm repositories with no `description`
  render sensibly (no "undefined"/"null" leaking into UI).
- **Missing languages.** Confirm repositories with no detected
  `primaryLanguage`/`languages` degrade to a defined fallback, not a crash
  or blank star color.
- **Missing topics.** Confirm repositories with zero `topics` still
  categorize/filter correctly.
- **Forks.** Confirm forked repositories are handled deliberately (per
  whatever policy is set — included, excluded, or visually distinguished)
  rather than accidentally.
- **Archived repositories.** Confirm `archived` repositories are
  identified correctly and only become "black holes" when they also carry
  an explicit `influencedProjects` override — an archived repo with no
  influence relationship should not be misrendered as a black hole.
- **Invalid homepage URLs.** Confirm malformed or non-URL `homepageUrl`
  values don't produce a broken demo-planet link.
- **Absent READMEs.** Confirm repositories with no README don't break the
  "story/README planet" — it simply doesn't render, per
  `docs/EXPERIENCE_SPEC.md`.
- **GitHub API errors.** Confirm 4xx/5xx responses from GitHub produce the
  distinct error state defined in `docs/ARCHITECTURE.md`, not a silent
  empty result.
- **Rate-limit handling.** Confirm rate-limit responses are detected
  specifically (not treated as a generic error) and handled gracefully,
  with and without a configured token.
- **Server-only token handling.** Confirm any configured token is read
  only in server-side code and never appears in a client response,
  bundle, or log.
- **Caching.** Confirm the caching/revalidation strategy in
  `docs/ARCHITECTURE.md` is actually implemented as documented.
- **Data normalization.** Confirm raw GitHub responses are fully mapped
  onto the model in `docs/DATA_MODEL.md`, with no raw-shape leakage into
  downstream code.
- **Local overrides.** Confirm override data merges correctly with
  GitHub-derived data and that override fields take precedence where
  `docs/DATA_MODEL.md` specifies they should.
- **Deterministic positions.** Confirm identical input data produces
  identical layout output across repeated runs (re-run the layout function
  twice on the same fixture and diff the output).
- **Graceful empty-account behaviour.** Confirm an account with zero
  public repositories renders a genuine empty state, not an error or a
  blank/broken screen.

## Reporting

Record findings with concrete evidence (the actual request/response, the
actual fixture used, the actual diff observed) — not "this looks fine" or
"this looks wrong" without a specific case behind it. Append the audit's
findings to `AUDIT_LOG.md`.
