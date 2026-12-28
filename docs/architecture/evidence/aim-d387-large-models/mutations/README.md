<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-387 large models: surgical mutation evidence

`overlaySubset.ts` is new and `STORE_MAX_BYTES` is a new export, so reverting them makes the tests fail to load (INCONCLUSIVE).
Each main decision was checked with a mutation instead (patches are written mutant -> fixed, base = merge base with the batch
branch). Every run ended `OBSERVED`; the records are in `summary.json`.

| Patch | Module | Mutation |
|---|---|---|
| `frame-not-needed.patch` | `overlaySubset.ts` | a large source is cut even when the frame of the meshes is not known |
| `styles-left-out.patch` | `overlaySubset.ts` | styles that refer to a kept item are not added |
| `quoted-refs-followed.patch` | `overlaySubset.ts` | `#123` inside a text is read as a reference |
| `typed-annotation-ignored.patch` | `overlaySubset.ts` | an annotation with a type is cut although its symbol may be on the type |
| `large-entry-stored.patch` | `remoteModelCache.ts` | a prepared entry over 128 MB is copied to IndexedDB |

Live check: viewer build embedded in a host page, prepared models of 177 MB, 343 MB and 1 GB opened from the archive; the overlay
of the subset is identical (sha256 of the primitives) with the overlay of the whole file for the 177 MB and 343 MB models.

Replay: copy the patches outside the tree and run `scripts/check-test-revert-oracle.mjs --base <base> --only <module> --test <its test>
--mutation <patch> --ci --json`.
