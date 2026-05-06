/**
 * arXiv seeds — recent papers in physics, biology, CS.
 * The arXiv API returns Atom XML; we parse it minimally without a dep.
 */
const TOPIC_QUERIES = {
  science: "cat:physics.* OR cat:astro-ph.* OR cat:cond-mat.*",
  biology: "cat:q-bio.*",
  tech:    "cat:cs.AI OR cat:cs.CL OR cat:cs.LG OR cat:cs.HC",
  maths:   "cat:math.AG OR cat:math.NT OR cat:math.CO OR cat:math.PR OR cat:math.LO OR cat:math.HO"
};

const ENDPOINT = "https://export.arxiv.org/api/query";

function parseEntries(xml) {
  const entries = [];
  const re = /<entry>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const block = m[1];
    const id = (block.match(/<id>([^<]+)<\/id>/) || [])[1];
    const title = ((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "").trim().replace(/\s+/g, " ");
    const summary = ((block.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1] || "").trim().replace(/\s+/g, " ");
    const published = (block.match(/<published>([^<]+)<\/published>/) || [])[1];
    if (id && title && summary) {
      entries.push({ id, title, summary, published });
    }
  }
  return entries;
}

async function getSeeds(topic, count) {
  const query = TOPIC_QUERIES[topic];
  if (!query) return [];

  const url = `${ENDPOINT}?search_query=${encodeURIComponent(query)}` +
    `&sortBy=submittedDate&sortOrder=descending&max_results=${count * 3}`;

  const res = await fetch(url, {
    headers: { "User-Agent": "CuriosaBot/0.1" }
  });
  if (!res.ok) throw new Error(`arxiv ${res.status}`);
  const xml = await res.text();
  const entries = parseEntries(xml);

  return entries.slice(0, count).map((e) => {
    const arxivId = e.id.split("/abs/").pop();
    return {
      topic,
      source: `arXiv: ${arxivId}`,
      signature: `arxiv:${arxivId}`,
      title: e.title,
      url: e.id,
      content: e.summary,
      imageHints: e.title.split(/\s+/).slice(0, 4)
    };
  });
}

module.exports = { getSeeds };
