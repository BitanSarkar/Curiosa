/**
 * Curiosa API client.
 *
 * Reads stories from a static S3-hosted manifest:
 *   /stories/index.json     → list of story metadata
 *   /stories/{id}.json      → full story (body, image, source)
 *
 * The base URL is the same origin in production (CloudFront) or configurable
 * via the global CURIOSA_API_BASE for local testing against a different host.
 */
(function () {
  const BASE = window.CURIOSA_API_BASE || "";

  async function fetchJSON(path) {
    const res = await fetch(BASE + path, { cache: "no-cache" });
    if (!res.ok) {
      throw new Error(`Fetch failed: ${path} (${res.status})`);
    }
    return res.json();
  }

  const Api = {
    /** Returns { updated, stories: [{id, topic, title, generatedAt, ...}] } */
    async getIndex() {
      return fetchJSON("/stories/index.json");
    },

    /** Returns the full story object for a given id. */
    async getStory(id) {
      const safeId = String(id).replace(/[^a-zA-Z0-9._-]/g, "");
      return fetchJSON(`/stories/${safeId}.json`);
    }
  };

  window.CuriosaApi = Api;
})();
