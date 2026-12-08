<div align="center">

# OpenStudio desktop

**A human + Agent producer desk for script-to-publish video production.**

[![status: beta](https://img.shields.io/badge/status-beta-orange)](https://github.com/anthonyhann/openstudio-frontend) [![verify](https://github.com/anthonyhann/openstudio-frontend/actions/workflows/verify.yml/badge.svg)](https://github.com/anthonyhann/openstudio-frontend/actions/workflows/verify.yml) [![Electron](https://img.shields.io/badge/Electron-44-47848F)](package.json) [![React](https://img.shields.io/badge/React-19-149ECA)](package.json) [![license: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[Quickstart](#-quickstart) · [Backend engine](https://github.com/anthonyhann/openstudio-backend) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [License](LICENSE)

</div>

The Electron + React producer desk for OpenStudio. The renderer never touches project files directly; every mutation goes through the versioned local backend API.

> **Status:** beta, macOS Apple Silicon first. Human signoff and manual publishing remain intentional product boundaries.

## Related repositories

- Local engine: [anthonyhann/openstudio-backend](https://github.com/anthonyhann/openstudio-backend)
- Community rules: [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- Security reports: [SECURITY.md](SECURITY.md)

## 🚀 Quickstart

Clone the two repositories side by side, build the local engine, then launch the desktop shell:

```sh
git clone https://github.com/anthonyhann/openstudio-backend.git
git clone https://github.com/anthonyhann/openstudio-frontend.git
cd openstudio-backend && npm ci && npm run build
cd ../openstudio-frontend && npm ci && npm run build && npm run start:electron
```

Full requirements: Node.js 22.18+, Google Chrome, `ffmpeg` and `ffprobe`. Local Voicebox/Whisper runtimes are optional and installed separately with `npm run prepare:runtime`.

The new-project form lets you choose 9:16, 16:9 or 1:1. Native templates are eligible in all three aspects, and Native Shot text layers auto-fit their boxes when the composition changes shape.

The Script stage can create a `FORMAT VARIANT`: an independent project in another aspect with the same script, voice, assets and Brand Kit. Signoffs, covers, renders, candidates and predictions intentionally start fresh.

The Publish stage shows a `PLATFORM RELEASE MATRIX`: each platform is mapped to its preferred project/aspect, current readiness, and a one-click action to create or open the needed format variant.

`生成平台级发布包` packages each selected platform from its resolved project: per-platform video, approved cover, metadata, revision and prediction hashes. The family package is written once under the root project and can be revealed from Finder.

The Storyboard stage includes a searchable `STYLE DISTILLATION` registry: 61 audited style packs, the six knowledge-storyboard mother templates, recommended palettes and motion grammar. A selected style pack biases template ranking toward its native look, is injected into Agent storyboard/native-shot generation, drives the deterministic native fallback palette and motion, and can be applied to the whole native-look timeline as one reversible operation.

`EXTERNAL CANVAS` imports a selected folder containing `index.html` / `film.html`: the backend detects `window.renderAt(t)` / `window.seek(t)` / `window.film.frame(t)`, infers width/height/fps/duration, inlines local scripts/styles/JSON, rewrites absolute paths and returns warnings. The desktop workbench previews the conversion, lets you correct metadata, then installs it as a reversible custom-film source. Imported films still pass G4/G5/G6 before signoff.

`SHORT FILM DIAGNOSIS` is a separate stage: upload a film, watch it in the workbench, jump to each timecoded finding, read the first three fixes and download the same report as PDF, PPT or MP3. Findings cover structure, shot, rhythm, sound, emotion, visual and copy; every card shows the exact time range, evidence, fix and acceptance. The workbench also shows whether speech transcription actually ran, so a missing ASR model or audio track is explicit rather than hidden.

**For AI agents:** paste this into your coding agent:

> Read the OpenStudio frontend and backend READMEs. Clone both repositories as sibling directories, build the backend, build the frontend, and launch the Electron shell. Verify the injected backend reports contract `2026-12-08.1` before making changes. Never commit provider keys, local projects, voice samples, signing material or generated release bundles.

## Run in development

```sh
npm install
npm run dev
```

The web UI defaults to `http://127.0.0.1:4317/api/v1` with `dev-local-token`. Override with `VITE_OPENSTUDIO_API` and `VITE_OPENSTUDIO_TOKEN`.

To start the Electron shell with the sibling backend:

```sh
OPENSTUDIO_DEV_URL=http://127.0.0.1:5174 npm run electron
```

Without `OPENSTUDIO_DEV_URL`, Electron loads `dist/index.html`. The main process starts an isolated backend sidecar, injects its random token through the preload bridge, and stops the sidecar on exit or when the parent process disappears.

Set `OPENSTUDIO_USER_DATA_DIR` to isolate Electron settings and log files during development or packaged smoke tests.

Run the real-stack UI smoke (starts an isolated backend + Vite, seeds a project, checks the first frame is not black, saves a pronunciation entry and verifies it survives reload):

```sh
npm run test:smoke
```

It expects the backend repository beside this one, plus Google Chrome and `ffprobe`.

The typed API surface is generated from the backend OpenAPI snapshot:

```sh
npm run contract:generate
```

This writes `src/api/generated/openapi.d.ts`. `src/api/contract-compat.ts` asserts that the generated server types satisfy the renderer's handwritten view models; typecheck fails on an incompatible contract. The `smoke` CI job regenerates the file from the backend repository and fails on any diff.

## Build and package

```sh
npm run typecheck
npm run build
npm run prepare:runtime
npm run package:mac
```

`prepare:runtime` downloads and verifies the pinned Voicebox v0.6.1 macOS arm64 server and builds whisper.cpp v1.9.6 as a static macOS 13+ binary into `vendor/`. A fresh clone must run the prepare command once; the large binaries are intentionally not committed.

`package:mac` builds `release/OpenStudio.app`. The app bundle contains:

- Vite renderer build.
- Electron main/preload.
- A bundled backend `server.mjs` plus the five cover-capability templates, lint rules and the style-pack catalog.
- `playwright-core` and backend third-party notices.
- The OpenFilm voice catalog when it exists at the expected local source path.
- `Resources/voicebox/voicebox-server` (pinned, MIT, unmodified) and its license/version metadata.
- `Resources/asr/whisper-cli` (pinned static whisper.cpp build) and its license/version metadata.

The bundled backend runs through Electron's `ELECTRON_RUN_AS_NODE`, so the packaged app does not need a system Node installation. It still depends on Google Chrome, `ffmpeg` and `ffprobe` on the machine. The Voicebox server and Whisper CLI are bundled; models are downloaded on first use with explicit consent.

GA distribution uses:

```sh
OPENSTUDIO_SIGN_IDENTITY="Developer ID Application: …" \
OPENSTUDIO_NOTARY_PROFILE="openstudio-notary" \
npm run package:ga
```

`package:ga` refuses to build without a Developer ID identity and notary profile, enables hardened runtime, submits to `notarytool`, staples the ticket and validates it. See `RELEASE.md`.

## Producer desk

The workspace follows the production order:

1. Script freeze.
2. ShotSpec v1 structure, with an optional built-in Agent storyboard candidate or Motion.md template candidate.
3. Voice / provider selection with local audio preview, project pronunciation lexicon, Voicebox clone creation, local TTS model download, local ASR/CER, re-runnable ASR verification and human approval.
4. Shot look/layout/copy editing, template retrieval/ranking and capacity-aware native template family.
5. Human still review, preview, final render and G0–G8.
6. Cover candidates across five deterministic templates, multiline main-copy/evidence editing, lint warnings, frame selection and platform mapping.
7. Cheat-on-content rubric scoring and immutable blind prediction.
8. Current-version preflight, publish package and manual publish registration with T+3 reminder.

The producer desk now accepts 16:9, 9:16 and 1:1 projects. Custom-film projects render their own `film.html` while the same timeline, gates, covers and evidence remain in the project container. The custom `noir-longform` driver supports E01-family dark/orange 16:9 explainers, image panels, card systems, kinetic line graphs, WeChat-style prediction cards, per-shot captions, a music bed and delayed SFX.

The optional `参考片` workspace imports a 9:16 source, runs local structure analysis, shows the reference shot strip, OCR boxes and measured motion/transition profile, compares each reference beat with a paused candidate frame, and exposes native Look/motion capacity and mapping details. A `结构匹配` tab reports reference → ShotSpec timing, layout, motion, copy and cut-confidence scores per shot. It also runs the machine fidelity gate, shows per-shot structural and motion evidence in the `保真度` tab, binds an Owner statement to the exact candidate/plan/revision, and keeps candidate acceptance disabled until that signoff exists.

The center timeline carries picture, caption, cue, voice and music lanes. It highlights the current shot and caption cue from the same frame clock as the monitor, and clicking a shot, cue or empty timeline position seeks the preview. For E01-family projects the timeline shows 34 macro shots plus all 75 narration cues.

The Cover workbench generates six platform candidates from five reusable skeletons: paper editorial, real-frame ledger, ink verdict, magazine index and vertical method card. The owner can edit the main copy as two lines, add an evidence source, switch the template, pick a base frame and inspect lint errors/warnings before G7. Agent activity can suggest a cover, but only the owner can select the main/platform covers and sign G7/G8.

![OpenStudio paper-editorial cover: one judgment, one anchor, one accent](docs/cover-paper-16x9.jpg)

> Cover node example: deterministic HTML/CSS type, evidence provenance, safe-area checks and owner-only selection.

The right rail carries the stage workbench and the Agent/candidate channel. A candidate film can be opened in the main monitor without overwriting the main cut.

The Agent channel supports an OpenAI-compatible local or remote model: save base URL/model/key, add optional director instructions, optionally allow exact-coverage re-segmentation, generate a validated storyboard candidate, inspect the run/repair evidence, preview it in the monitor, then accept or reject it manually. Agent context includes ranked templates, per-shot capacity and the reference structure report; overflow screen copy is rejected for one repair attempt. The Agent cannot change locked shots, resegment after audio attachment, accept its own candidate, sign off, select a cover or publish.

The Storyboard workbench now shows ranked template recommendations before the template grid: hard filters check aspect, readiness, shot duration, title/body/caption capacity and list limits; eligible templates are scored by semantic cues, visual similarity, capacity headroom, structure and project history. The selected shot gets a live capacity card with overflow reasons. Blocked templates remain visible with explicit reasons, and `prepare`/G3 refuse oversized copy instead of truncating it.

`自动拆镜适配` takes the selected ranked template, splits only shots that overflow its capacity, preserves the narration character-for-character, redistributes the original duration, and creates an isolated candidate for preview. If a shot is too short to split within the minimum-duration or 20-shot gate limits, the report is blocked with a per-shot reason instead of silently changing the script.

`原生代码兜底` generates a deterministic Native Shot DSL for the selected shot: constrained text/shape/line/badge layers, safe colors and enter animations, rendered directly by `film.html`. It never executes arbitrary JavaScript, always creates a candidate, and G3 validates the layer contract before acceptance.

`Agent 原生镜头` sends the shot, full script, template ranking, per-shot capacity and reference structure to the configured model. The model must return the same bounded Native Shot DSL; invented numbers, invalid boxes or unsafe layer types are rejected with one repair attempt before a candidate can be created.

The Storyboard workbench can also inspect a local `.md` Motion.md template, show its timing/motion/color evidence, save it into the local content-addressed template library, reuse it later by ID, and prepare a visual `template` candidate without changing the script or shot timing. OpenMotion is mapped through Native film; its runtime is not embedded, and MotionGit packages remain blocked until an official helper adapter is available.

The topbar `诊断` panel reports app/contract version, Chrome/FFmpeg/FFprobe availability, bundled Voicebox/Whisper state, downloaded model state, Agent and voice configuration, local paths, active task state and actionable warnings without exposing keys. Interrupted or failed heavy tasks with a safe replay descriptor get a `重试` button; audio uploads without a descriptor stay manual. Main, backend and Voicebox logs are written under Electron userData and can be revealed from the same panel.

## Local voice setup

The voice panel is intentionally a closed loop:

1. Wait for `Voicebox` to show ready (first launch can take 20–60 seconds while the PyInstaller runtime starts).
2. Download `Qwen3-TTS 0.6B` after checking the consent box.
3. Download `Whisper small q5_1` after checking its consent box. The backend verifies its SHA256 before enabling ASR.
4. Create a local clone with a 10–30 second clean reference clip and its exact transcript. The sample stays in local Voicebox data.
5. Generate a take. The take stores ASR word timings, CER and coverage; approval is disabled until ASR passes.

Models and Voicebox profiles live under Electron userData (`voicebox/` and `asr-models/`) and are not written into the project or Git. To use a Hugging Face mirror in mainland China, launch with `OPENSTUDIO_HF_ENDPOINT=https://hf-mirror.com`; the app verifies ASR model bytes and passes the endpoint only to the local Voicebox child.

## Safety and versioning

- The renderer rejects an API whose `contractVersion` does not match `2026-12-08.1`.
- Provider keys are stored by the backend, never in the renderer or project files.
- The packaged page uses a local-only CSP.
- External Agents get the backend MCP surface, not owner signoff, cover selection or publish controls.
- Local clone reference audio, Voicebox profiles and model caches stay under the app userData directory.
- Missing Voicebox, missing TTS model, missing ASR binary/model, corrupt ASR model and CER failure are explicit errors; none falls back to a cloud voice or a fake `asrCer:0`.

## ⚠️ When not to use it

- Windows/Linux packaging is not ready; this beta targets macOS Apple Silicon.
- It is not a cloud collaboration product or a remote rendering service.
- It does not auto-upload to platforms; publishing stays a manual owner action.
- It does not replace fact-checking or final editorial judgement. The gates expose evidence; the owner still signs.

## Remaining boundaries

The reference workbench, preset-level motion replay, per-shot candidate comparison, template retrieval/ranking, capacity hard filters and Owner-bound fidelity gate are implemented. The built-in Agent supports validated treatment and exact-coverage re-segmentation, and Motion.md can be imported read-only into Native candidates. OpenMotion runtime, Agent-driven template code generation, Motion.md recreation, multi-aspect reflow and automatic upload remain later phases.

## 🙋 Who builds it

Built in public by [Anthony Han (@anthonyhann)](https://github.com/anthonyhann), alongside the local engine and agent tooling. If you build with it, open an issue or share the run — real production evidence is more useful than a feature list.

## Security

- The renderer is sandboxed and isolated from Node.js; privileged operations stay in the Electron preload bridge.
- The app receives a per-launch local backend token and no provider secrets.
- Local project data, voice profiles, and model caches stay in Electron userData.
- Report vulnerabilities privately through [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
