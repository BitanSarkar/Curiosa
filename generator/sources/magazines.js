/**
 * Long-form magazine RSS feeds — narrative depth, great hooks.
 *
 * Sources:
 *   Aeon        — philosophy, science, culture, ideas (aeon.co)
 *   Quanta      — mathematics, physics, biology, CS with narrative quality (quantamagazine.org)
 *   Smithsonian — history, science, culture, art (smithsonianmag.com)
 *   Nautilus    — science and culture essays (nautil.us)
 *   The Conversation — academic insights for general audience
 *   NPR Science — science stories told for broad audiences
 */
const { fetchItems } = require("./rss");

const TOPIC_FEEDS = {
  philosophy: [
    { url: "https://aeon.co/feed.rss",                               label: "Aeon" },
    { url: "https://theconversation.com/columns/philosophy/feed",    label: "The Conversation" },
  ],
  science: [
    { url: "https://www.quantamagazine.org/feed/",                   label: "Quanta Magazine" },
    { url: "https://www.smithsonianmag.com/rss/science-nature/",     label: "Smithsonian" },
    { url: "https://nautil.us/feed/",                                label: "Nautilus" },
    { url: "https://feeds.npr.org/1007/rss.xml",                     label: "NPR Science" },
    { url: "https://theconversation.com/columns/science/feed",       label: "The Conversation" },
  ],
  maths: [
    { url: "https://www.quantamagazine.org/mathematics/feed/",       label: "Quanta Mathematics" },
  ],
  biology: [
    { url: "https://www.quantamagazine.org/biology/feed/",           label: "Quanta Biology" },
    { url: "https://www.smithsonianmag.com/rss/science-nature/",     label: "Smithsonian" },
    { url: "https://theconversation.com/columns/biology/feed",       label: "The Conversation" },
  ],
  history: [
    { url: "https://www.smithsonianmag.com/rss/history-archaeology/", label: "Smithsonian History" },
    { url: "https://aeon.co/feed.rss",                                label: "Aeon" },
    { url: "https://theconversation.com/columns/history/feed",        label: "The Conversation" },
  ],
  tech: [
    { url: "https://www.quantamagazine.org/computer-science/feed/",  label: "Quanta CS" },
    { url: "https://nautil.us/feed/",                                label: "Nautilus" },
    { url: "https://theconversation.com/columns/technology/feed",    label: "The Conversation" },
  ],
  bizarre: [
    { url: "https://www.smithsonianmag.com/rss/smart-news/",         label: "Smithsonian Smart News" },
    { url: "https://nautil.us/feed/",                                label: "Nautilus" },
  ],
  fiction: [
    { url: "https://aeon.co/feed.rss",                               label: "Aeon" },
    { url: "https://theconversation.com/columns/arts/feed",          label: "The Conversation Arts" },
  ],
  political: [
    { url: "https://aeon.co/feed.rss",                               label: "Aeon" },
    { url: "https://theconversation.com/columns/politics/feed",      label: "The Conversation Politics" },
  ],
  news: [
    { url: "https://feeds.npr.org/1001/rss.xml",                     label: "NPR News" },
    { url: "https://theconversation.com/global/articles.atom",       label: "The Conversation Global" },
  ],
};

function isUsable(item) {
  if (!item.title || !item.content) return false;
  if (item.content.length < 200) return false;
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
        const sig = `mag:${item.url || item.title}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        seeds.push({
          topic,
          source: label,
          signature: sig,
          title: item.title,
          url: item.url,
          content: item.content.slice(0, 5000),
          imageHints: item.title.split(/\s+/).slice(0, 5),
        });
      }
    } catch (_) {}
  }

  return seeds;
}

module.exports = { getSeeds };
