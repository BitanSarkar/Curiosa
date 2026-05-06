/**
 * Atlas Obscura — purpose-built for strange, wonderful, hookable stories.
 * RSS feed returns recent articles across all categories.
 *
 * Best for: bizarre, history, science, travel curiosities.
 */
const { fetchItems } = require("./rss");

const FEEDS = [
  "https://www.atlasobscura.com/feeds/latest",       // latest articles
  "https://www.atlasobscura.com/feeds/interesting",  // curated interesting
];

// Atlas Obscura topics map to Curiosa topics
const TOPIC_KEYWORDS = {
  bizarre:    ["strange", "weird", "odd", "bizarre", "mystery", "haunted", "cursed", "forgotten", "secret"],
  history:    ["ancient", "history", "historic", "century", "war", "empire", "ruins", "lost", "discovery"],
  science:    ["science", "natural", "geology", "cave", "fossil", "evolution", "phenomenon", "animal"],
  philosophy: ["ritual", "belief", "myth", "legend", "tradition", "ceremony"],
  tech:       ["invention", "engineering", "machine", "mechanism", "clock", "bridge"],
};

function scoreForTopic(item, topic) {
  const keywords = TOPIC_KEYWORDS[topic] || [];
  const text = (item.title + " " + item.content).toLowerCase();
  return keywords.filter((k) => text.includes(k)).length;
}

async function getSeeds(topic, count) {
  // Atlas Obscura works for these topics
  const supported = ["bizarre", "history", "science", "philosophy", "tech"];
  if (!supported.includes(topic)) return [];

  let allItems = [];
  for (const feed of FEEDS) {
    try {
      const items = await fetchItems(feed);
      allItems.push(...items);
    } catch (_) {}
  }

  // Deduplicate by URL
  const seen = new Set();
  allItems = allItems.filter((i) => {
    if (!i.url || seen.has(i.url)) return false;
    seen.add(i.url);
    return i.content.length > 150;
  });

  // Score and sort by relevance to topic
  const scored = allItems
    .map((i) => ({ ...i, score: scoreForTopic(i, topic) }))
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, count).map((item) => ({
    topic,
    source: "Atlas Obscura",
    signature: `atlasobscura:${item.url}`,
    title: item.title,
    url: item.url,
    content: item.content.slice(0, 4000),
    imageHints: item.title.split(/\s+/).slice(0, 4),
  }));
}

module.exports = { getSeeds };
