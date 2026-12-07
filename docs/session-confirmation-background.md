# Session-confirmation background

The blue medical-pattern image supplied as image2.jpg is now the bundled public design asset
`src/assets/session-background.webp`, preloaded at high priority in index.html. SessionBackground
renders it immediately, including before login and on the OAuth callback outside the identity provider.
It no longer waits for a token, a lazy JavaScript chunk, or a Media Set API request.

The frosted pale-blue card, navy text, teal brand/spinner/progress accents, contrast overlay and
reduced-motion styling are unchanged. The normal confirmation spinner/messages and authentication
routing are unaffected; no artificial loading duration has been added to display the image.

The user explicitly approved this image for pre-sign-in website use. The original source Media Set
remains governed and unchanged; only this approved design copy is served publicly. The old token-ready
presentation flag, media read/retry code and unnecessary media-read OAuth scope were removed.

See background-assets.md for provenance, sizes and loading/security details. First visits still
require an ordinary static image download; subsequent visits can reuse the browser's asset cache.
