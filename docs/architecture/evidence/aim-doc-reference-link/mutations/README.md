<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# Document reference click-through: surgical mutation evidence

The change makes an IFC document in the properties panel open the stored copy from the host's
document library. The match is the new pure module `apps/viewer/src/aim/docReferenceLink.ts`,
tested by `docReferenceLink.test.ts`. Reverting the module to the base deletes it, so the CI
revert oracle reports INCONCLUSIVE; each main decision of the module was checked with a
surgical mutation instead.

Each patch is written mutant -> fixed. The runs were made in a cloud session where the fork's
dependencies cannot be installed (private `design-kit` tarball), so the oracle script itself
was not run: each mutation was applied to the module, the test was run with
`node --experimental-strip-types --test` (it imports nothing but the module), and the module
was restored and the test re-run green. Every mutation turned exactly one test red.
Replay with the oracle on a checkout with dependencies:

```bash
node scripts/check-test-revert-oracle.mjs --base origin/main \
  --only apps/viewer/src/aim/docReferenceLink.ts \
  --test apps/viewer/src/aim/docReferenceLink.test.ts \
  --mutation /tmp/doclink-mut/ambiguous-first-wins.patch --ci --json
```

| Patch | Mutation | Test that went red |
|---|---|---|
| `identification-ignored.patch` | the Identification is not compared with the library's Identifikácia | matches the Identification to the library Identifikácia |
| `ambiguous-first-wins.patch` | with two fitting documents the first one is opened | opens nothing when two documents fit |
| `web-location-matched.patch` | an http(s) Location is matched to the library instead of linked as is | leaves web locations, unknown files and an empty library alone |
| `blob-url-matched.patch` | a session-local file (blob: URL) is matched by its URL | never matches a local blob by its URL |
| `parent-folder-kept.patch` | `..` of a bare folder path counts as a file name | keeps a raw % and returns empty for a bare folder |
| `escapes-not-decoded.patch` | percent escapes in a Location are not decoded | drops folders, extension and query |

`AimDocumentReferenceLink.tsx` and the `DocumentCard.tsx` wiring are store glue without a unit test.
