# AIM D-278 records tab: mutation evidence

`apps/viewer/src/aim/aimRecords.test.ts` imports a module that is new on this branch, so the revert oracle is
inconclusive. Manual mutations of `aimRecords.ts`, each run with
`node --import tsx --test src/aim/aimRecords.test.ts` and restored afterwards:

| Mutation | Result |
|---|---|
| `shownPins` always returns every pin (toggle ignored) | 1 failing test |
| `recordsPhotos` puts own notes into the room group | 1 failing test |
| `recordsPhotos` ignores the kind filter | 1 failing test |
| `thumbSrc` accepts a protocol-relative path | 2 failing tests |

All four were observed; the file was restored byte for byte (`diff -q`).
