/**
 * Global news RSS feeds — international perspective, diverse coverage.
 *
 * Sources:
 *   BBC World Service  — gold standard global news
 *   Al Jazeera         — Middle East, Africa, Asia, Global South perspective
 *   Reuters            — wire service, factual, international
 *   DW (Deutsche Welle)— European and global perspective
 *   France 24          — French international news in English
 *   The Hindu          — South Asian perspective
 *
 * Used primarily for: political, news, history (recent), bizarre (offbeat)
 */
const { fetchItems } = require("./rss");

const TOPIC_FEEDS = {
  news: [
    { url: "https://feeds.bbci.co.uk/news/world/rss.xml",            label: "BBC World" },
    { url: "https://www.aljazeera.com/xml/rss/all.xml",              label: "Al Jazeera" },
    { url: "https://feeds.reuters.com/reuters/worldNews",            label: "Reuters World" },
    { url: "https://rss.dw.com/rdf/rss-en-all",                     label: "DW" },
    { url: "https://www.france24.com/en/rss",                        label: "France 24" },
  ],
  political: [
    { url: "https://feeds.bbci.co.uk/news/politics/rss.xml",        label: "BBC Politics" },
    { url: "https://www.aljazeera.com/xml/rss/all.xml",              label: "Al Jazeera" },
    { url: "https://feeds.reuters.com/reuters/politicsNews",         label: "Reuters Politics" },
    { url: "https://rss.dw.com/rdf/rss-en-all",                     label: "DW" },
  ],
  science: [
    { url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", label: "BBC Science" },
    { url: "https://feeds.reuters.com/reuters/scienceNews",          label: "Reuters Science" },
  ],
  tech: [
    { url: "https://feeds.bbci.co.uk/news/technology/rss.xml",      label: "BBC Technology" },
    { url: "https://feeds.reuters.com/reuters/technologyNews",       label: "Reuters Tech" },
  ],
  health: [
    { url: "https://feeds.bbci.co.uk/news/health/rss.xml",          label: "BBC Health" },
    { url: "https://feeds.reuters.com/reuters/healthNews",           label: "Reuters Health" },
  ],
  bizarre: [
    { url: "https://feeds.bbci.co.uk/news/magazine/rss.xml",        label: "BBC Magazine" },
    { url: "https://feeds.bbci.co.uk/news/world/rss.xml",           label: "BBC World" },
  ],
  history: [
    { url: "https://feeds.bbci.co.uk/news/world/rss.xml",           label: "BBC World" },
    { url: "https://rss.dw.com/rdf/rss-en-all",                     label: "DW" },
  ],
};

function isUsable(item) {
  if (!item.title || !item.content) return false;
  if (item.content.length < 100) return false;
  // Skip breaking news stubs (very short descriptions)
  return true;
}

async function getSeeds(topic, count) {
  const feeds = TOPIC_FEEDS[topic];
  if (!feeds || !feeds.length) return [];

  const seeds = [];
  const seen = new Set();

  for (const { url: feedUrl, label } of feeds) {
    if (seeds.length >= count) break;
    try {
      const items = await fetchItems(feedUrl);
      for (const item of items) {
        if (seeds.length >= count) break;
        if (!isUsable(item)) continue;
        const sig = `gnews:${item.url || item.title}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        seeds.push({
          topic,
          source: label,
          signature: sig,
          title: item.title,
          url: item.url,
          content: item.content.slice(0, 4000),
          imageHints: item.title.split(/\s+/).slice(0, 5),
        });
      }
    } catch (_) {}
  }

  return seeds;
}

module.exports = { getSeeds };
