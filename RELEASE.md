# OpenStudio release

## Development package

```sh
npm run prepare:runtime
npm run package:mac
```

`prepare:runtime` verifies the pinned Voicebox archive and builds whisper.cpp for macOS 13+. The resulting app contains the two local runtimes but not the TTS/ASR model weights. This produces an ad-hoc signed `release/OpenStudio.app` for local testing only. It is not suitable for external distribution.

## GA package

Prerequisites:

- Apple Developer ID Application certificate in the login Keychain.
- Notarytool credentials stored once with:

```sh
xcrun notarytool store-credentials openstudio-notary \
  --apple-id "APPLE_ID" \
  --team-id "TEAM_ID" \
  --password "APP_SPECIFIC_PASSWORD"
```

- `OPENSTUDIO_SIGN_IDENTITY` set to the exact certificate identity.
- `OPENSTUDIO_NOTARY_PROFILE` set to the keychain profile name.

Build:

```sh
OPENSTUDIO_SIGN_IDENTITY="Developer ID Application: …" \
OPENSTUDIO_NOTARY_PROFILE="openstudio-notary" \
npm run package:ga
```

The script fails when either variable is missing, applies hardened-runtime entitlements, submits the app to Apple, staples and validates the notarization ticket.

## Manual release gate

Before publishing:

1. Run backend `npm run typecheck && npm run build && npm test`.
2. Run frontend `npm run typecheck && npm run build`.
3. Launch the GA app with a clean data directory.
4. Run the environment diagnostics and resolve every `missing` tool.
5. Confirm Voicebox reports `ready` and the bundled Whisper binary reports its version.
6. Download Qwen3-TTS 0.6B and Whisper small q5_1 with consent, then verify the ASR model hash is accepted.
7. Create a local clone from a fresh reference clip and generate a real take. Confirm it stores `timingSource:"asr"`, a finite CER and a VTT.
8. Create a project, generate an Agent candidate and accept it manually.
9. Import a reference video and complete fidelity signoff.
10. Import and reuse a Motion.md template.
11. Configure voice and verify explicit failure when the local runtime or model is removed.
12. Render, review preview stills, choose one of the five cover templates, inspect lint evidence, select a cover, lock a prediction and create a publish package.
13. Quit the app and verify both backend and Voicebox sidecar processes are gone.

## Still required before public GA launch

- Developer ID certificate and notarization credentials.
- Auto-update feed and update signing.
- External-user privacy, support and crash-reporting policy.
