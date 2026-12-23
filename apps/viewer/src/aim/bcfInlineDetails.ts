/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * AIM topics with their comments, viewpoints and document references in one
 * answer (`GET topics?$expand=aim_details`). The upstream pull asks for each
 * topic separately: at least two requests per topic with every opened project,
 * while the page beside the viewer reads its own data. The pull itself stays
 * upstream's; only the client's answers come from the list. A host that does
 * not know the parameter sends plain topics and the requests run as before.
 */

import type { BcfApiClient } from '@ifc-lite/bcf-api';

const EXPAND_DETAILS = 'aim_details';

type Topics = Awaited<ReturnType<BcfApiClient['getTopics']>>;
interface InlineDetails {
  comments: Awaited<ReturnType<BcfApiClient['getComments']>>;
  viewpoints: Awaited<ReturnType<BcfApiClient['getViewpoints']>>;
  document_references: unknown[];
}

function inlineDetails(topic: unknown): InlineDetails | null {
  const details = (topic as Record<string, unknown>)[EXPAND_DETAILS] as Partial<InlineDetails> | undefined;
  return Array.isArray(details?.comments) && Array.isArray(details.viewpoints) && Array.isArray(details.document_references)
    ? (details as InlineDetails)
    : null;
}

/** Answers `client` from the expanded list; returns the document references of a topic, or null when the host sent none. */
export function answerFromInlineDetails(
  client: BcfApiClient,
  baseUrl: string,
  fetchFn: typeof fetch,
): (topicGuid: string) => unknown[] | null {
  const known = new Map<string, InlineDetails>();
  const asked = {
    getTopics: client.getTopics?.bind(client),
    getComments: client.getComments?.bind(client),
    getViewpoints: client.getViewpoints?.bind(client),
    getViewpointSelection: client.getViewpointSelection?.bind(client),
    getViewpointColoring: client.getViewpointColoring?.bind(client),
    getViewpointVisibility: client.getViewpointVisibility?.bind(client),
  };
  const overrides: Partial<BcfApiClient> = {
    async getTopics(projectId, options = {}, request = {}) {
      const query = new URLSearchParams({ $expand: EXPAND_DETAILS });
      if (options.top !== undefined) query.set('$top', String(options.top));
      if (options.skip !== undefined) query.set('$skip', String(options.skip));
      const url = `${baseUrl.replace(/\/+$/, '')}/2.1/projects/${encodeURIComponent(projectId)}/topics?${query}`;
      const response = await fetchFn(url, { headers: { Accept: 'application/json' } });
      const topics: unknown = response.ok ? await response.json() : null;
      // The upstream call reports an error (a refused sign-in, a wrong body) in its own way.
      if (!Array.isArray(topics)) return asked.getTopics(projectId, options, request);
      for (const topic of topics as Topics) {
        const details = inlineDetails(topic);
        if (details) known.set(topic.guid, details);
      }
      return topics as Topics;
    },
    async getComments(projectId, guid, request) {
      return known.get(guid)?.comments ?? asked.getComments(projectId, guid, request);
    },
    async getViewpoints(projectId, guid) {
      return known.get(guid)?.viewpoints ?? asked.getViewpoints(projectId, guid);
    },
    // An inline viewpoint carries its components; without them it has none, so there is nothing to ask for.
    async getViewpointSelection(projectId, guid, viewpoint) {
      return known.has(guid) ? { selection: [] } : asked.getViewpointSelection(projectId, guid, viewpoint);
    },
    async getViewpointColoring(projectId, guid, viewpoint) {
      return known.has(guid) ? { coloring: [] } : asked.getViewpointColoring(projectId, guid, viewpoint);
    },
    async getViewpointVisibility(projectId, guid, viewpoint) {
      return known.has(guid) ? { visibility: { default_visibility: true } } : asked.getViewpointVisibility(projectId, guid, viewpoint);
    },
  };
  Object.assign(client, overrides);

  return (topicGuid) => known.get(topicGuid)?.document_references ?? null;
}
