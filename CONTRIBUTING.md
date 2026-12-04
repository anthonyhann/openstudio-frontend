# Contributing to OpenStudio desktop

Thanks for improving OpenStudio. This repository is the Electron + React
producer desk; the local engine lives in
[openstudio-backend](https://github.com/anthonyhann/openstudio-backend).

By participating, you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
Security issues must follow [SECURITY.md](SECURITY.md), not a public issue.

## Development setup

Requirements:

- macOS on Apple Silicon for the supported desktop path.
- Node.js 22.18 or newer.
- Google Chrome, `ffmpeg`, and `ffprobe` for rendering.

```sh
git clone https://github.com/anthonyhann/openstudio-frontend.git
cd openstudio-frontend
npm ci
npm run typecheck
npm run build
```

With the backend repository checked out beside this one, regenerate the typed
client contract and run the real-stack smoke:

```sh
npm run contract:generate
npm run test:smoke
```

For the full desktop loop, run the sibling backend and then:

```sh
OPENSTUDIO_DEV_URL=http://127.0.0.1:5174 npm run electron
```

Release builds also require the pinned Voicebox/Whisper artifacts:

```sh
npm run prepare:runtime
npm run package:mac
```

## What not to commit

- `.env` files, API keys, tokens, certificates, signing identities, or keychains.
- Voicebox profiles, reference voice samples, generated takes, or ASR models.
- Project data, renders, release bundles, or user media.
- Machine-local absolute paths and personal documents.
- `node_modules/`, `dist/`, `release/`, `vendor/voicebox/`, `vendor/asr/`,
  logs, and generated icon sets. `src/api/generated/openapi.d.ts` is the
  intentional, reviewed client contract snapshot and must be committed.

Use `.env.example` for variable names only. Redact secrets from logs and bug
reports.

## Code expectations

- Keep the renderer behind the versioned local API; never read project files
  directly from React.
- Provider keys remain in the backend secret store.
- Any new destructive or publishing action must remain an explicit owner action.
- Cover editing must preserve deterministic HTML/CSS text rendering, safe-area
  checks, evidence provenance, and G7/G8 ownership boundaries.
- Add tests for changed behavior. Synchronize contract changes with the backend
  repository, regenerate `src/api/generated/openapi.d.ts`, and bump the shared
  contract version when required.

## Pull requests

1. Open an issue for behavior changes or UI architecture changes.
2. Create a focused branch.
3. Run `npm run typecheck`, `npm run build`, and `npm run test:smoke` when
   the change touches the API, preview, voice or cover flow.
4. Describe the change, screenshots for UI work, security impact, and any backend
   contract change.
5. Do not commit generated artifacts or secrets.

Commits should be clear and scoped. Conventional Commit prefixes are welcome
but not required.

## License

Contributions are accepted under the repository's MIT License.
