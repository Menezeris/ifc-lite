<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-307 (a file opens only with a current right): surgical mutation evidence

The test imports a new module, so reverting production makes it fail to load and the CI revert oracle reports
INCONCLUSIVE. Each decision was checked by hand with a surgical mutation instead (patches written mutant to fixed): the
named test went red with the mutant and all tests were green after the restore.

| Patch | Mutation | Test that went red (`hostFileCache.test.ts`) |
|---|---|---|
| `kept-copy-without-right.patch` | a refused person gets the kept copy | never hands out the kept copy |
| `token-in-the-key.patch` | a renewed address downloads the model again | downloads an archive once |
| `no-limit-of-files.patch` | archives pile up in the browser | keeps only the last ones |

`crossOrigin` of `ImageDocumentView.tsx` was checked live in an embedded viewer against a host that refuses requests
without the viewer's origin.
