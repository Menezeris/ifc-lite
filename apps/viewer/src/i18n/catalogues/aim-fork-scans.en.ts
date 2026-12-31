/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/** LiDAR scans over the model (AIM D-345). */
export const aimForkScansEn = {
  'aimFork.scans.menuLabel': 'Scans',
  'aimFork.scans.menuHint': 'LiDAR scans (point clouds) over the model: show, hide and align',
  'aimFork.scans.loading': 'Loading... {percent} %',
  'aimFork.scans.failed': 'Not loaded: {reason}',
  'aimFork.scans.aligned': 'aligned',
  'aimFork.scans.notAligned': 'not aligned yet',
  'aimFork.scans.surface': 'Surface',
  'aimFork.scans.surfaceHint': 'The coloured surface of the scan, like in the phone app. Seen from outside, near walls are left out.',
  'aimFork.scans.points': 'Points',
  'aimFork.scans.pointsHint': 'The measured points of the scan',
  'aimFork.scans.surfaceOnly': 'surface without points, so it cannot be aligned',
  'aimFork.scans.surfaceMaking': 'coloured surface is being made',
  'aimFork.scans.surfaceFailed': 'coloured surface could not be made',
  'aimFork.scans.alignTitle': 'Align with the model',
  'aimFork.scans.step1': 'Click the first point in the scan, for example a room corner at the floor.',
  'aimFork.scans.step2': 'Click the second point in the scan, as far from the first one as possible.',
  'aimFork.scans.step3': 'Now click the first point in the model, the same corner.',
  'aimFork.scans.step4': 'Click the second point in the model.',
  'aimFork.scans.hintModel': 'Only the model is shown now. A section or a floor plan helps to see inside.',
  'aimFork.scans.missedScan': 'There is no scan point there. Click closer to the points.',
  'aimFork.scans.missedModel': 'There is no element of the model there.',
  'aimFork.scans.samePoint': 'The two points lie above each other or in the same place. Choose two points apart in the floor plan.',
  'aimFork.scans.result': 'The points fit to {error} cm.',
  'aimFork.scans.lengths': 'Distance of the points: {scan} m in the scan, {model} m in the model.',
  'aimFork.scans.poor': 'That is a lot. Check that both pairs show the same corners.',
  'aimFork.scans.save': 'Save',
  'aimFork.scans.saveFailed': 'Not saved: {reason}',
  'aimFork.scans.restart': 'Start again',
  'aimFork.scans.flip': 'The scan lies on its side',
  'aimFork.scans.cancel': 'Cancel',
} as const;
