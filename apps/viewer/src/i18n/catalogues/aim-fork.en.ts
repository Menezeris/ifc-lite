/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM fork: strings for the fork-only workspace panels (D-072 drawing
 * underlays, D-075 project documents). A separate catalogue so upstream
 * catalogues stay untouched (docs/FORK_MAINTENANCE.md).
 */
export const aimForkEn = {
  'aimFork.boxCut.label': 'Box cut',
  'aimFork.boxCut.title': 'Cut a box around this element; for a room, from the floor slab to the ceiling slab including the walls',
  'aimFork.boxCut.failed': 'Box cut failed: the element has no geometry or the limit of cutting planes is reached.',
  'aimFork.mobileScene.show3d': 'Show the 3D view, the documents stay open',
  'aimFork.mobileScene.backToDocument': 'Back to the open document',
  'aimFork.mobileScene.documents': 'Documents',
  'aimFork.panel.drawingUnderlay': 'Drawing underlays',
  'aimFork.panel.documents': 'Documents',
  'aimFork.panel.aimLayers': 'AIM layers',
  /** Header of the small AIM chat legend card (#218): a plain title, not the technical lens name. */
  'aimFork.ids.save': 'Save to AIM',
  'aimFork.ids.saving': 'Saving to AIM...',
  'aimFork.ids.saved': 'Saved to AIM as {code}, version {version}.',
  'aimFork.ids.conflict': 'Not saved: AIM already has a newer version ({latest}). Reload this IDS from AIM, or ask the chat to compare the versions.',
  'aimFork.ids.error': 'Not saved: {reason}',
  'aimFork.ids.linked': 'From AIM: {code}, version {version}.',
  'aimFork.ids.linkedEdited': 'From AIM: {code}, version {version} (edited, not saved).',
  'aimFork.ids.linkedLibrary': 'From the requirements library: {code}, version {version}, read-only. Changes are saved as a working copy.',
  'aimFork.ids.linkedLibraryEdited': 'From the requirements library: {code}, version {version} (edited). A requirement change belongs in the library; saving creates a working copy.',
  'aimFork.ids.saveCopy': 'Save as working copy',
  'aimFork.ids.saveRun': 'Save result to AIM',
  'aimFork.ids.savingRun': 'Saving result...',
  'aimFork.ids.saveRunHint': 'Stores this check with the model revision, the IDS version and the tool version (D-182).',
  'aimFork.ids.unlinked': 'Not in AIM yet. Saving creates a new IDS there.',
  'aimFork.ids.specNotFound': 'Specification "{spec}" was not found in this IDS.',
  'aimFork.clash.save': 'Save to AIM',
  'aimFork.clash.saving': 'Saving to AIM...',
  'aimFork.clash.saved': 'Saved to AIM: {results} results, {reviews} status changes.',
  'aimFork.clash.error': 'Not saved: {reason}',
  'aimFork.clash.linked': 'From AIM: {code}.',
  'aimFork.clash.linkedEdited': 'From AIM: {code} (edited, not saved).',
  'aimFork.clash.unlinked': 'Not in AIM yet. Run one rule (sets A and B), then saving creates a new clash test there.',
  'aimFork.clash.matrix.title': 'Discipline matrix',
  'aimFork.clash.matrix.cell': '{a} x {b}: {total} clashes, open {open}, resolved {resolved}, accepted {accepted}. Click to filter the list.',
  'aimFork.clash.matrix.clear': 'Show all',
  'aimFork.clash.matched': 'Saved pairs found again: {found}, missing: {missing}.',
  'aimFork.bcfImport.title': 'Import to AIM',
  'aimFork.bcfImport.preview': 'Dry run, nothing written yet: {total} topics in the file, {created} new, {updated} changed, {unchanged} unchanged, {conflicts} conflicts (kept in AIM), {skipped} skipped, {failed} failed.',
  'aimFork.bcfImport.write': 'Write to AIM',
  'aimFork.bcfImport.cancel': 'Cancel',
  'aimFork.bcfImport.done': 'Written to AIM: {created} new, {updated} changed, {unchanged} unchanged, {conflicts} conflicts kept, {failed} failed.',
  'aimFork.bcfImport.warnings': '{count} warnings. First: {first}',
  'aimFork.bcfImport.error': 'Not imported: {reason}',
  'aimFork.bcfImport.invalid.extension': 'Choose a .bcfzip or .bcf file.',
  'aimFork.bcfImport.invalid.empty': 'The file is empty.',
  'aimFork.bcfImport.invalid.tooLarge': 'The file is too large. Import it in the chat (bcf_topic action=import).',
  'aimFork.bcfImport.invalid.notConnected': 'Not connected to AIM.',
  'aimFork.bcfImport.invalid.busy': 'Another import to AIM is still running.',
  'aimFork.bcfImport.invalid.timeout': 'AIM did not answer in time. Check the topics in AIM before trying again.',
  'aimFork.legend.title': 'Legend',
  /** Presentation view card (D-161): shows the view in a new tile next to the 3D view. */
  'aimFork.views.openInNewTile': 'Open in a new tile',
  /** Rail / ribbon / palette group of the AIM panels (D-104), first of all groups. */
  'aimFork.panelGroups.aim': 'AIM',
  'aimFork.panelGroups.aimDescription': 'AIM platform: project documents, derived layers and drawing underlays from the AIM host',
  /** Assistant source picker: why the fork panels are not discussable (#6833 charter). */
  'aimFork.assistant.boundaryDrawingUnderlay': 'Georeferenced PDF plan underlays. Placing or calibrating a drawing produces no analysis result to discuss.',
  'aimFork.assistant.boundaryAimLayers': 'Derivation rules of the AIM platform. Showing or hiding a rule produces no analysis result; the rules run in the AIM host.',
  'aimFork.assistant.boundaryDocuments': 'Project document library. Opening a PDF or image produces no analysis result; the documents themselves live in the AIM platform.',
  /** Underlays panel switch (AIM D-133 addendum, #170): hides the PDF underlays in the 3D view only. */
  'aimFork.underlays3d.label': 'Show in 3D',
  'aimFork.underlays3d.hint': 'Every drawing starts off: a PDF is loaded only when you turn its eye on (or the AIM chat or a saved view does). Affects the 3D view only; calibration stays saved and the 2D plan is unchanged.',
  /** Underlays are off in 3D (#280): switch state, banner above the list, note on a row whose eye is on. */
  'aimFork.underlays3d.stateOn': 'On',
  'aimFork.underlays3d.stateOff': 'Off',
  'aimFork.underlays3d.offNotice': 'Underlays are off in 3D (Show in 3D, also switched off from the AIM chat). Turning on the eye on a row turns it back on; the 2D plan is not affected.',
  'aimFork.underlays3d.rowNote': 'Not drawn in 3D: Show in 3D is off',
  /** Calibrate on a section underlay (AIMviewer #284): sections are calibrated in AIM, the panel flow is for floor plans. */
  'aimFork.sectionUnderlay.calibrateNote': 'This is a section drawing: calibrate it from the AIM chat (calibrate_underlay with a section plane). Opacity, the eye and fine-tune still work here.',
  /** Save in the Presentation panel with nothing visible to put into the basket (AIM D-161). */
  'aimFork.presentation.nothingToSave': 'Nothing to save: the model has no visible elements.',
  /** Georeferencing map is closed by default so maplibre and the basemap are not loaded at startup. */
  'aimFork.georefMap.toggle': 'Show map',
  /** Camera position and view direction on a calibrated PDF plan (AIM D-161 step 8, #282). */
  'aimFork.planPosition.label': 'Position',
  'aimFork.planPosition.hint': 'Shows the 3D camera position and view direction on the calibrated plan',
  /** Highlighted download button after an export request from the AIM chat (AIM D-149): the browser needs the user's click. */
  'aimFork.listExport.action': 'Download {format}',
  'aimFork.listExport.hint': 'Requested from the AIM chat: click to download',
  'aimFork.listExport.dismiss': 'Dismiss download offer',
  /** AIM ribbon groups Models (AIM D-236) and Library (D-182), D-269. */
  'aimFork.models.group': 'Models',
  'aimFork.models.models': 'Models',
  'aimFork.models.modelsHint': 'Choose which project models are loaded',
  'aimFork.models.import': 'Import model',
  'aimFork.models.importHint': 'Import a new IFC model or a new revision',
  'aimFork.models.versions': 'Versions',
  'aimFork.models.versionsHint': 'Revision history of the project models',
  'aimFork.models.loadLast': 'Load last set',
  'aimFork.models.loadLastHint': 'Load the models that were open last time',
  'aimFork.library.group': 'Library',
  'aimFork.library.requirements': 'Requirements library',
  'aimFork.library.requirementsHint': 'Requirements library: IDS from the library, assigned to the project, into IDS Studio and Data validation',
  /** Site notes pinned in 3D and on floor plans (AIM D-272). */
  'aimFork.siteNote.label': 'Site note',
  'aimFork.siteNote.hint': 'Pin a photo or 360 note: click an element in 3D or a place on a calibrated floor plan',
  'aimFork.siteNote.placing': 'Click the element in 3D or the place on the floor plan for the note. Esc cancels.',
  'aimFork.siteNote.cancel': 'Cancel',
  'aimFork.siteNote.group': 'Site',
  /** Records tab of the properties panel and the pins toggle (AIM D-278). */
  'aimFork.records.tab': "Records",
  'aimFork.records.tabTitle': "Photos, site notes and documents of the selection",
  'aimFork.records.photos': "Photos and notes",
  'aimFork.records.own': "At this element",
  'aimFork.records.room': "In the room",
  'aimFork.records.all': "All",
  'aimFork.records.gallery': "Room gallery",
  'aimFork.records.galleryTitle': "Open the room's photo gallery in AIM",
  'aimFork.records.openPhoto': "Open {name} and show its pin",
  'aimFork.records.documents': "Documents",
  'aimFork.records.ifcDocuments': "In the IFC file",
  'aimFork.records.inherited': "Inherited through a relationship: AIM layer, not in IFC",
  'aimFork.records.loading': "Loading records...",
  'aimFork.records.empty': "Nothing is pinned to this element yet.",
  'aimFork.records.notInAim': "The element is not in AIM.",
  'aimFork.records.moved': "Documents ({count}) are in the Records tab",
  'aimFork.records.pinsLabel': "Pins",
  'aimFork.records.pinsHint': "Show the pins of all photos and site notes in 3D and on plans (off by default)",
  /** Device-health toasts of the 3D view (upstream device-loss-report.ts and device-loss-recovery-report.ts), so a Slovak or Czech viewer does not show them in English (AIM D-269, Samuel 16 Dec). */
  'aimFork.deviceHealth.lostRecovering': 'The graphics device was lost, so the 3D view has stopped drawing. Automatic recovery is starting; reload the page if it does not return.',
  'aimFork.deviceHealth.lostReload': 'The graphics device was lost, so the 3D view has stopped drawing. Reload the page to restore rendering.',
  'aimFork.deviceHealth.restored': 'Graphics device restored; the 3D view is restarting.',
  'aimFork.deviceHealth.restoredCleared': 'Graphics device restored; the 3D view is restarting. Some transient layers were cleared: {layers}.',
  'aimFork.deviceHealth.recoveryFailed': 'The 3D view could not recover automatically. Reload the page to restore rendering.',
  'aimFork.deviceHealth.budgetExhausted': 'The graphics device keeps failing, so automatic recovery has stopped. Reload the page to restore rendering.',
  /** Fork-only ribbon tab (D-072 / D-075, labelled AIM since D-089); keyed like upstream's `ribbon.tab.*` because the band reads `t(`ribbon.tab.${tab}`)`. */
  'ribbon.tab.documents': 'AIM',
} as const;
