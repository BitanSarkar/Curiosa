/**
 * Recent-news seeds via the Wikimedia featured-feed endpoint.
 *
 * The endpoint exposes per-day curated content. We pull from two sources:
 *   1. `news`     — Wikipedia "In the News" items (often empty: editors lag)
 *   2. `mostread` — most-viewed articles that day (always populated, very
 *                   good proxy for "what's happening right now")
 *
 * We walk back several days and dedupe by article title to fill quota.
 */
const ENDPOINT = "https://api.wikimedia.org/feed/v1/wikipedia/en/featured";
const HEADERS = { "User-Agent": "CuriosaBot/0.1 (curiosa generator)" };

function isoDate(daysAgo) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return [
    String(d.getUTCFullYear()),
    String(d.getUTCMonth() + 1).padStart(2, "0"),
    String(d.getUTCDate()).padStart(2, "0")
  ];
}

async function fetchFeatured(daysAgo) {
  const [y, m, d] = isoDate(daysAgo);
  const res = await fetch(`${ENDPOINT}/${y}/${m}/${d}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`featured ${res.status}`);
  return res.json();
}

function stripHtml(s) {
  return String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function isUsablePage(p) {
  if (!p?.extract) return false;
  if (p.extract.length < 220) return false;
  if (p.type === "disambiguation") return false;
  if (/^List of /i.test(p.titles?.normalized || p.title || "")) return false;
  return true;
}

function pageToSeed(page, topic, prefix, story) {
  const title = page.titles?.normalized || page.title;
  const body = (story ? stripHtml(story) + "\n\n" : "") + page.extract;
  return {
    topic,
    source: `Wikipedia · ${prefix}: ${title}`,
    signature: `wikinews:${page.titles?.canonical || title}`,
    title,
    url: page.content_urls?.desktop?.page,
    content: body.slice(0, 5000),
    thumbnailUrl: page.thumbnail?.source || null,
    imageHints: [title]
  };
}

async function getSeeds(topic, count) {
  if (topic !== "news") return [];

  const seeds = [];
  const seenTitles = new Set();

  // Skip today (the feed isn't always ready yet for the current UTC day).
  for (let daysAgo = 1; daysAgo < 8 && seeds.length < count; daysAgo++) {
    let data;
    try { data = await fetchFeatured(daysAgo); } catch (e) { continue; }

    // 1. "In the News" curated items (when populated)
    for (const item of (data.news || [])) {
      if (seeds.length >= count) break;
      const links = item.links || [];
      if (!links.length) continue;
      const page = links[0];
      const title = page.titles?.normalized || page.title;
      if (!title || seenTitles.has(title)) continue;
      if (!isUsablePage(page)) continue;
      seenTitles.add(title);
      seeds.push(pageToSeed(page, topic, "In the News", item.story));
    }

    // 2. Most-read articles for that day (the reliable signal)
    const mostread = (data.mostread && data.mostread.articles) || [];
    for (const page of mostread) {
      if (seeds.length >= count) break;
      const title = page.titles?.normalized || page.title;
      if (!title || seenTitles.has(title)) continue;
      if (!isUsablePage(page)) continue;
      seenTitles.add(title);
      seeds.push(pageToSeed(page, topic, "Trending"));
    }
  }
  return seeds;
}

module.exports = { getSeeds };
