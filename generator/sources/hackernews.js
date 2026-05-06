/**
 * HackerNews seeds for "tech" topic — top stories whose linked content
 * is text-summarisable. We grab the title and any text the user posted;
 * the prompt voice can ask "what's interesting here" without us scraping
 * the linked page.
 */
const FIREBASE = "https://hacker-news.firebaseio.com/v0";

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`hn ${res.status}`);
  return res.json();
}

async function getSeeds(topic, count) {
  if (topic !== "tech") return [];

  const ids = await fetchJson(`${FIREBASE}/topstories.json`);
  const head = ids.slice(0, Math.min(150, count * 3));

  const items = await Promise.all(
    head.map((id) => fetchJson(`${FIREBASE}/item/${id}.json`).catch(() => null))
  );

  return items
    .filter((item) => item && item.title && (item.text || item.url))
    .slice(0, count)
    .map((item) => ({
      topic,
      source: `Hacker News: ${item.title}`,
      signature: `hn:${item.id}`,
      title: item.title,
      url: item.url || `https://news.ycombinator.com/item?id=${item.id}`,
      content: item.text
        ? stripTags(item.text)
        : `${item.title}\n\n(Discussion link: ${item.url})`,
      imageHints: item.title.split(/\s+/).slice(0, 4)
    }));
}

function stripTags(html) {
  return String(html).replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, " ").trim();
}

module.exports = { getSeeds };
