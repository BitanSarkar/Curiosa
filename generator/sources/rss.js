/**
 * Minimal RSS / Atom fetcher — no dependencies, regex-based.
 * Returns an array of { title, content, url, published } objects.
 */
const HEADERS = { "User-Agent": "CuriosaBot/0.1 (curiosa story generator)" };

function stripTags(html) {
  return String(html || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/\s{2,}/g, " ").trim();
}

function extractField(block, ...tags) {
  for (const tag of tags) {
    // CDATA variant
    const cdata = block.match(new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`, "i"));
    if (cdata) return cdata[1].trim();
    // Plain variant
    const plain = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
    if (plain) return stripTags(plain[1]).trim();
  }
  return "";
}

function extractLink(block) {
  // Atom <link href="..."/>
  const atom = block.match(/<link[^>]+href=["']([^"']+)["']/i);
  if (atom) return atom[1].trim();
  // RSS <link>...</link>
  const rss = block.match(/<link[^>]*>([^<]+)<\/link>/i);
  if (rss) return rss[1].trim();
  return "";
}

async function fetchFeed(url, { timeout = 10000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function parseItems(xml) {
  const items = [];
  // Match both RSS <item> and Atom <entry>
  const re = /<(?:item|entry)>([\s\S]*?)<\/(?:item|entry)>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const block = m[1];
    const title   = extractField(block, "title");
    const content = extractField(block, "content:encoded", "content", "description", "summary");
    const url     = extractLink(block);
    const pub     = extractField(block, "pubDate", "published", "updated", "dc:date");
    if (title && (content || url)) {
      items.push({ title, content, url, published: pub });
    }
  }
  return items;
}

async function fetchItems(feedUrl) {
  const xml = await fetchFeed(feedUrl);
  return parseItems(xml);
}

module.exports = { fetchItems, stripTags };
