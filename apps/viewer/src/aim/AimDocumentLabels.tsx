/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * "Značky" (AIM D-536, Samuel 2 Jan 2027): how many marks of the open drawing lead to an element. A click opens the
 * window of the host, where a Models admin ticks what the texts are compared with and sees the marks without an element.
 */

import { Tags } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useAimPanelStore } from './aimPanelStore';
import { postDocLabelsOpen, useAimDocLabelsStore } from './docLabels.js';
import { useAimDocLinksStore } from './docLinks.js';
import { DOC_ICON, docButtonClass } from './docToolbar.js';

export function AimDocumentLabels({ docId }: { docId: string }) {
  const { t } = useTranslation();
  const embedded = useAimPanelStore((s) => s.embedded);
  const count = useAimDocLinksStore((s) => {
    let sum = 0;
    for (const [key, links] of s.pages) if (key.startsWith(`${docId}#`)) sum += links.filter((l) => !l.area).length;
    return sum;
  });
  const shown = useAimDocLabelsStore((s) => (s.shown?.docId === docId ? s.shown : null));
  // A file of this session is not in the project, so there is nothing to compare.
  if (!embedded || docId.startsWith('local:')) return null;
  return (
    <button
      type="button"
      onClick={() => postDocLabelsOpen(docId)}
      title={t('aimFork.docBar.labelsHint')}
      aria-pressed={shown !== null}
      className={docButtonClass(shown ? 'on' : 'idle')}
      data-aim-document-labels
    >
      <Tags className={DOC_ICON} aria-hidden />
      {shown ? t('aimFork.docBar.labelsOf', { linked: shown.linked, total: shown.linked + shown.labels.length }) : t('aimFork.docBar.labels', { count })}
    </button>
  );
}
