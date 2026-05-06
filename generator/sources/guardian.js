/**
 * Guardian Open Platform seeds — current events for political, history,
 * fiction (books section). Free key from open-platform.theguardian.com.
 * If no key is configured, this source returns no seeds.
 */
const SECTIONS = {
  political: "politics",
  fiction:   "books",
  history:   "world"
};

async function getSeeds(topic, count) {
  const apiKey = process.env.CURIOSA_GUARDIAN_API_KEY;
  if (!apiKey) return [];

  const section = SECTIONS[topic];
  if (!section) return [];

  const url = new URL("https://content.guardianapis.com/search");
  url.searchParams.set("section", section);
  url.searchParams.set("show-fields", "trailText,bodyText,thumbnail");
  url.searchParams.set("page-size", String(Math.min(50, count * 2)));
  url.searchParams.set("order-by", "newest");
  url.searchParams.set("api-key", apiKey);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`guardian ${res.status}`);
  const data = await res.json();
  const results = data.response?.results || [];

  return results.slice(0, count).map((r) => {
    const body = (r.fields?.bodyText || r.fields?.trailText || "").slice(0, 4000);
    return {
      topic,
      source: `The Guardian: ${r.webTitle}`,
      signature: `guardian:${r.id}`,
      title: r.webTitle,
      url: r.webUrl,
      content: body,
      thumbnailUrl: r.fields?.thumbnail || null,
      imageHints: r.webTitle.split(/\s+/).slice(0, 4)
    };
  }).filter((s) => s.content.length > 200);
}

module.exports = { getSeeds };
