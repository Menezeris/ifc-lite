<!-- This Source Code Form is subject to the terms of the Mozilla Public
     License, v. 2.0. If a copy of the MPL was not distributed with this
     file, You can obtain one at https://mozilla.org/MPL/2.0/. -->

# AIM D-532 An element with its surroundings (2 Jan 2027): surgical mutation evidence

The test uses exports that are new on this branch, so each main decision was checked with a mutation. The patches are written mutant to fixed; every run ended `OBSERVED` (`summary.json`).

| Patch | Module | Mutation |
|---|---|---|
| `ceiling-stays.patch` | `contextBox.ts` | the box keeps the ceiling of the room |
| `isolation-stays.patch` | `contextBox.ts` | the surroundings stay hidden by the isolation |
| `cuts-of-the-person-are-lost.patch` | `sceneKeep.ts` | the other cuts of the person do not come back |
| `rooms-stay-hidden.patch` | `sceneKeep.ts` | rooms shown before stay hidden after the box |
| `context-without-auto.patch` | `sectionBox.ts` | the context is taken without the automatic box |
