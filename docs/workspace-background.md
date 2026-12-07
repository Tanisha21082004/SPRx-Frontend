# Workspace background

The user-approved doctor/family photograph is now the bundled `src/assets/workspace-background.webp`
asset, not an authenticated Media Set request. It is preloaded from index.html and rendered eagerly
by WorkspaceBackground without a query, sign-in gate, loading effect, Blob URL or reauthorization UI.

The picture remains confined to the stable-height launcher hero. Selecting SPRx/340B reveals the
separate light dashboard section below it and cannot resize the photo container or zoom its crop.
Transparent cards, crystal-water buttons, role-based access, focus behavior and routing are unchanged.

See background-assets.md for explicit public-asset approval, optimization sizes, security boundaries,
and early-loading details. The original supplied files and Foundry Media Set permissions are preserved.
