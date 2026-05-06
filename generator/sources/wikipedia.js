/**
 * Wikipedia seeds.
 *
 * Uses the MediaWiki Action API with `generator=random` and `prop=extracts`
 * to get longer intro paragraphs in a single request — much better than
 * the REST `random/summary` endpoint, which returns tiny summaries that
 * fail our length filter most of the time.
 *
 * One API call returns a batch of 10 random articles with their intro text.
 */
const ENDPOINT = "https://en.wikipedia.org/w/api.php";
const HEADERS = { "User-Agent": "CuriosaBot/0.1 (curiosa generator)" };

async function fetchBatch(size = 10) {
  const url = new URL(ENDPOINT);
  url.searchParams.set("format", "json");
  url.searchParams.set("action", "query");
  url.searchParams.set("prop", "extracts|pageimages|info");
  url.searchParams.set("inprop", "url");
  url.searchParams.set("exintro", "1");
  url.searchParams.set("explaintext", "1");
  url.searchParams.set("piprop", "thumbnail");
  url.searchParams.set("pithumbsize", "640");
  url.searchParams.set("generator", "random");
  url.searchParams.set("grnnamespace", "0");
  url.searchParams.set("grnlimit", String(size));
  url.searchParams.set("redirects", "1");

  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`wikipedia ${res.status}`);
  const json = await res.json();
  const pages = json?.query?.pages;
  return pages ? Object.values(pages) : [];
}

function isUsable(page) {
  if (!page || !page.extract) return false;
  if (page.extract.length < 220) return false;
  if (/^List of /i.test(page.title || "")) return false;
  if (/^Index of /i.test(page.title || "")) return false;
  if (/disambiguation/i.test(page.extract.slice(0, 200))) return false;
  return true;
}

function toSeed(page, topic) {
  return {
    topic,
    source: `Wikipedia: ${page.title}`,
    signature: `wiki:${page.title}`,
    title: page.title,
    url: page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
    content: page.extract,
    thumbnailUrl: page.thumbnail?.source || null,
    imageHints: [page.title]
  };
}

async function getSeeds(topic, count) {
  const seeds = [];
  const maxBatches = Math.ceil((count * 3) / 10) + 1;

  for (let b = 0; b < maxBatches && seeds.length < count; b++) {
    let batch = [];
    try {
      batch = await fetchBatch(10);
    } catch (e) {
      continue;
    }
    for (const page of batch) {
      if (seeds.length >= count) break;
      if (!isUsable(page)) continue;
      seeds.push(toSeed(page, topic));
    }
  }
  return seeds;
}

module.exports = { getSeeds };
