/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * The title of a new change (AIM D-462). The text of the form is optional, but a BCF topic needs a title: without the text it is what the marks
 * say, and without that the reason.
 */
export function changeTitle(text: string, marks: readonly { text?: string | null }[], reason: string): string {
  const own = text.trim();
  if (own) return own;
  const said = [...new Set(marks.map((m) => (m.text ?? '').trim()).filter(Boolean))].join('; ');
  return said || reason;
}
