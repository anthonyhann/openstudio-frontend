# Changelog

## Unreleased

### Added

- AI short-film diagnosis stage with upload, video playback, issue markers, shot/timecoded findings, first-three fixes, execution plan and contact-sheet evidence.
- PDF, PPT and MP3 downloads generated from the same diagnosis report.
- The workbench now surfaces ASR coverage (`pass`/`fail`/`not_run`) and the reason speech analysis was skipped; portrait contact sheets keep the original frame ratio.
- Backend contract handshake `2026-12-08.1`.

## 0.1.0 — 2026-12-07

First public beta of the OpenStudio desktop producer desk.

### Added

- Electron + React workspace for script, storyboard, voice, review, covers, prediction and publish.
- Searchable `STYLE DISTILLATION` registry with 61 style packs, six storyboard mother templates, palette/motion guidance and full-catalog browsing.
- Style-aware template ranking, deterministic native fallback and Agent native-shot generation.
- `EXTERNAL CANVAS` import workbench: folder selection, runtime detection, metadata correction, dependency inlining, warnings and reversible installation.
- Synced film preview, shot/audio/timeline playhead, gate status, candidates, covers and platform release matrix.
- Family publish package UI, format variants, diagnostics and backend contract handshake `2026-12-07.4`.
- UI smoke coverage for import, install, non-black preview and existing producer flows.

### Distribution note

The checked-in `release/OpenStudio.app` is an ad-hoc signed local build. It is intentionally not attached to this source pre-release until Developer ID signing and notarization are configured.
