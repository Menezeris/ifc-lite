<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-480 drafts of shapes: surgical mutation evidence

The change adds drafts the AI proposes over the model. `modelDraft.test.tsx` imports modules that are new in it, so reverting them makes the file fail to load and the CI revert oracle reports INCONCLUSIVE. Each main decision was instead checked with a surgical mutation. Each patch is written mutant to fixed; every run ended `OBSERVED` with restoration verified. The base is the parent commit, because the checkout was shallow. The records are in `summary.json`.

| Patch | Module | Mutation |
|---|---|---|
| `removal-moves.patch` | `modelDraft.ts` | the red mark of a removal moves with the hand |
| `turn-around-own-point.patch` | `modelDraft.ts` | several parts turn each around itself and lose their arrangement |
| `shift-of-model-dropped.patch` | `modelDraft.ts` | the shift of a model with large coordinates is not taken off |
| `old-answer-takes-the-shape.patch` | `modelDraftsStore.ts` | an answer to an older move takes the shape from the hand of the person |
| `approve-without-place.patch` | `modelDraftsStore.ts` | the approval does not carry the place on screen |

The drawing and the handles (`AimModelDrafts.tsx`, `AimModelDraftCard.tsx`) were also driven live in a browser in the AIM host: propose, drag, turn, approve, return with a note.
