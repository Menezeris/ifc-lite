/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * One look for the buttons of the PDF document tab bar in the AIM host (Samuel 16 Dec: the bar was uneven and
 * mixed). Every button has the same height, padding, border, icon size and text size; a switch that is on is green,
 * a running tool (the comment drawing) is red. Shared by AimDocumentShow3d, AimDocumentUnderlayToggle,
 * AimPlanPositionToggle and AimDocumentIssue, so they cannot drift apart again.
 */

export type DocButtonState = 'idle' | 'on' | 'busy';

const BASE = 'my-0.5 flex h-6 shrink-0 items-center gap-1 self-center whitespace-nowrap rounded border px-2 text-2xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-background disabled:hover:text-muted-foreground';

const STATE: Record<DocButtonState, string> = {
  idle: 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
  on: 'border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200',
  busy: 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200',
};

/** Class names of a document bar button in the given state. */
export function docButtonClass(state: DocButtonState = 'idle'): string {
  return `${BASE} ${STATE[state]}`;
}

/** Icon size inside a document bar button. */
export const DOC_ICON = 'size-3.5 shrink-0';
