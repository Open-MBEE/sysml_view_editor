# OpenMBEE design system adoption

The app adopts the [agent guide](https://github.com/Open-MBEE/design-system-assets/blob/8685bc6e42887ade320a88830b40ec67aea69567/docs/adopt-with-agent.md).
No published releases were available on 2026-12-04. This is a provisional,
unreleased commit adoption, not a published 0.1.0 release.

- Source commit: `8685bc6e42887ade320a88830b40ec67aea69567`
- Archive: https://codeload.github.com/Open-MBEE/design-system-assets/tar.gz/8685bc6e42887ade320a88830b40ec67aea69567
- Archive SHA-256: `a32b466d62bfba71e7f14d0dc7f2c490614ae926826dc2e411281c309951058b`
- Retrieved: 2026-12-04
- Vendor: `src/lib/ui/vendor/openmbee/8685bc6e/`

The vendor directory retains unmodified CSS, ABeeZee TTF/OFL and MIT license.
License copies in `static/licenses/openmbee-design-system.txt` and
`static/licenses/openmbee-abeezee-OFL.txt` are also shipped in the built site.
No new artwork is copied; existing icons and their provenance remain in
`static/brand/README.md`. Artwork distribution rights in the upstream repository
remain unresolved; adoption of CSS does not establish permission for new artwork.

## Mapping and overrides

`theme.css` loads fonts, tokens, foundations and components in upstream order.
Landing and launcher opt into foundations. Landing actions use the button and
secondary button classes; Sandbox uses the muted label. Existing navigation,
URLs, event handlers, dialogs and launcher buttons are preserved.

`tokens.css` maps workbench surface, text, border, spacing and control radius roles
to shared tokens. Diagram palette overrides and custom colors remain authoritative.
`entry.css` adapts shared components to the saved theme and palettes, preserves
entry layout and uses regular brand headings. Website foundations are deliberately
scoped outside the diagram and source editor to preserve their geometry and
specialized typography. No production dependencies were added.

## Upgrade and rollback

Check actual published releases and review their release notes. Download a fixed
release, verify its supplied checksum and retain license/OFL. Put it beside this
vendor version, update the four imports, review token/component changes and rerun
consumer checks before removing the old version. Never edit vendored files.
Roll back this adoption by reverting its stylesheet/component changes and removing
the vendor directory; project data and persistence formats are unchanged.

## Validation

Local validation on 2026-12-04 used Node 26.3.1:

- `npm run check`: stopped at Prettier on the pre-existing, untracked
  `docs/research/engine-version-study-2026-12.md`; that file was left untouched.
- Explicit Prettier checks on changed source/docs passed.
- `npm run check:architecture`, `npm run typecheck`, `npm test`: passed
  (191 unit tests and 17 script tests).
- `npm run build`: passed; existing large-chunk warnings remain.
- `npm run test:e2e -- --project=functional shell-entry.spec.ts`: nine passed;
  one teardown failed because an overlapping visual invocation removed shared
  trace artifacts. The affected `--grep 'landing and direct example'` rerun passed.
  The final clean run of the complete file passed all 10 scenarios.
  These exercise the real pinned engines, exact source/draft/layout retention,
  cancellation, failure, download/reopen and route behavior.
- Entry browser audit: no horizontal overflow at 320, 390 and 1440 pixels in both
  themes; keyboard dialog opening and focus return passed. Local font requests
  succeeded. A 200% CSS zoom capture was inspected; native browser zoom and
  screen-reader verification were not performed.

- `npm run test:e2e -- --project=visual --update-snapshots`: the command was
  terminated after 63 successful scenarios. The remaining workspace picker and
  file-dialog/expansion cases were included in a separate focused refresh;
  all 12 selected scenarios passed. Together these exercised all 68 visual
  scenarios. Reviewed captures include desktop/narrow, both themes, dialogs,
  source, requirements, behavior, documents and forced colors.

- Final comparison (without baseline updates): `npm run test:e2e --
--project=visual --grep 'OpenMBEE entry surfaces|workspace content picker|file dialog and diagram expansion|workbench and appearance|workbench and keyboard'`:
  all 15 selected scenarios passed.

Visual baselines intentionally change for the supplied regular typeface, semantic
colors and control radii. Entry screenshots now cover 1440, 768 and 390 pixels in
both themes. No assertions or thresholds were weakened.
Browser artifacts are local under ignored `sandbox/playwright/`; they are not
hosted CI results. Screen-reader verification is not automated by this adoption.
