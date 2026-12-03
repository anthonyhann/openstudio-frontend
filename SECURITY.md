# Security Policy

## Supported versions

OpenStudio is currently beta software. Security fixes are applied to the latest
`0.1.x` release and the `main` branch. Older snapshots are not supported.

## Report a vulnerability

Do not open a public issue for a suspected vulnerability. Use GitHub's private
vulnerability reporting:

<https://github.com/anthonyhann/openstudio-frontend/security/advisories/new>

Include:

- The affected version and API contract version.
- Operating system and installation type.
- Reproduction steps or a minimal proof of concept.
- Impact and whether local files, credentials, the Electron preload bridge, or
  network access are involved.

Do not include real provider keys, signing identities, Voicebox profiles,
private voice samples, project media, or personal data. Use redacted examples.

## Security boundaries

- The renderer runs with context isolation, sandboxing, and a local-only CSP.
- The renderer receives a per-launch local backend token, not provider secrets.
- External links open outside the app; navigation inside the window is limited.
- Publisher and gate actions remain explicit owner actions.
- Local project data, voice profiles, and model caches stay in Electron userData
  and outside Git.
- The application does not ship a general-purpose remote code execution surface.

## Disclosure

We aim to acknowledge reports within 3 business days and provide a triage
decision within 7 business days. Please allow a reasonable remediation window
before public disclosure.
