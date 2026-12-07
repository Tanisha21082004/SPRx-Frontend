# Bundled, preloaded background design assets

## Explicit public-asset approval

On 2026-11-17 the user confirmed both background images are non-sensitive and approved to be
served as website design assets before sign-in. The optimized copies below are deliberately public
site assets. This approval is specific to these two images; do not bundle other protected media.
The original Foundry Media Sets and their permissions/markings have not been changed.

The user uploaded the originals as `src/pages/src/assets/Media.png` and `image2.jpg`. Those files
are preserved untouched in the workspace. The build uses only the optimized copies in `src/assets`.

| Design asset | Input dimensions | Original bytes | Bundled WebP bytes |
|---|---|---:|---:|
| Workspace doctor/family photo | 1364 × 768 | 1,334,639 | 46,072 |
| Session medical-pattern background | 818 × 360 | 44,214 | 15,132 |
| **Total** | | **1,378,853** | **61,204** |

Images were auto-oriented and encoded as WebP, quality 82 / effort 6, without embedded metadata.
No image optimizer is required at build/runtime; the temporary optimizer was removed and npm ci
restored the lockfile-defined dependency tree. The large original uploads are not included in this change.

## Loading behavior

- `index.html` preloads both local WebP files at HTML parse time, before React/sign-in.
- Session image gets high priority; workspace image gets low priority while it is not yet visible.
- Background components render normal decorative, eager images immediately, without lazy chunks,
  React Query, token-readiness state, Media Set requests, Blob URL creation, or reauthorization UI.
- Vite processes the imports/preloads into the same fingerprinted asset URLs so native browser
  loading/cache reuse applies. No signed URL, token, base64 credential or remote image URL is embedded.
- The combined early image payload is approximately 61 KB rather than 1.38 MB; tests enforce a 100 KB budget.
- First visits still require the normal static-file download and decoding. No zero-latency promise
  or artificial sign-in delay is made, but the authentication/API waterfall has been removed.

## Security and authentication

Actual user/role checks and dashboard access remain protected and unchanged. Public background
images do not grant access to application data. The unnecessary media-read OAuth scope and the
old presentation-only token-ready flag were removed; identity confirmation follows its original
single sign-in / current-user request flow. Original Media Sets remain governed separately.
