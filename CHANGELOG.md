# Changelog

This log starts with the December 15, 2026 deployment. It tracks changes on `develop` and verified deployments to the [hosted sandbox](https://openmbee-view-editor.vercel.app/app).

## Pending deployment

<!-- Add new entries here. Move only the changes included in a verified deployment. -->

- On narrow screens the source panel restores its split height after switching to source-only mode and back.
- Project overview skips synthetic attributes without a source location when listing authored values. This restores the rover overview with OpenSysML 0.14.1.
- The browser uses OpenSysML 0.14.1 for model queries and SysML Toolkit 0.14.0 for source edits and language assistance. The compressor, rover and traceability examples use default subject bindings where satisfaction supplies the subject. Existing models that bind a requirement subject with `=` and also specify `satisfy … by …` now report an error. Use `default =` if the satisfaction supplies the subject, or keep the fixed binding and omit the `by` clause.
- ESLint now resolves minimatch 11.0.31 to address [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr).
- The development server now uses Vite 8.2.6 to address [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7).
- Contributor checks now enforce React Hooks, complexity and function length rules through ESLint. [#64](https://github.com/Open-MBEE/sysml_view_editor/pull/64)
- Requirements diagrams now show the link from a requirement to its subject’s type after the OpenSysML upgrade. [#62](https://github.com/Open-MBEE/sysml_view_editor/pull/62)
- Contributors can now track changes on `develop` separately from verified sandbox deployments. The PR template includes a changelog reminder.

## 2026-12-15 — View scope and builder

Deployed [`291f448`](https://github.com/Open-MBEE/sysml_view_editor/commit/291f448b28a8bbd828fd3387d1daec3d1d0ef0f8) from `develop` · [PR #65](https://github.com/Open-MBEE/sysml_view_editor/pull/65)

- **Inspect view scope.** See which subjects a view selects and how many nodes and edges it renders. Search by name or file, filter by namespace and jump to declarations in unchanged files.
- **Build named views.** Combine multiple subjects, direct members or recursive members in one view. General views also support filters for parts, requirements and packages.
- **Review before applying.** Compare selected subjects with the open view, inspect the proposed SysML and preview supported diagrams before applying the change.

Verified on the hosted sandbox with browser tests for draft protection, filtered view creation, undo and redo, and saved positions after reopening.
