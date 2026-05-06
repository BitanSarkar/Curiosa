/**
 * Wikipedia Featured Articles + "On This Day" — the memory layer.
 *
 * Featured Articles: Wikipedia's own curated best — long, well-sourced,
 * covering the full range of human knowledge. Rotates over time.
 *
 * On This Day: historical events that happened on today's date.
 * Makes stories feel timely even when they're about the past.
 * "On this day in 1953, Watson and Crick published the double helix."
 */
const ENDPOINT = "https://en.wikipedia.org/w/api.php";
const HEADERS  = { "User-Agent": "CuriosaBot/0.1 (curiosa story generator)" };

// --- Featured articles via category sampling ---

async function getFeaturedArticles(count) {
  // Wikipedia "Featured articles" category — these are the best Wikipedia has to offer
  const catUrl = new URL(ENDPOINT);
  catUrl.searchParams.set("format", "json");
  catUrl.searchParams.set("action", "query");
  catUrl.searchParams.set("list", "categorymembers");
  catUrl.searchParams.set("cmtitle", "Category:Featured articles");
  catUrl.searchParams.set("cmtype", "page");
  catUrl.searchParams.set("cmnamespace", "0");
  catUrl.searchParams.set("cmlimit", String(Math.min(count * 4, 200)));
  catUrl.searchParams.set("cmsort", "timestamp");
  catUrl.searchParams.set("cmdir", "desc"); // most recently featured first

  const res = await fetch(catUrl, { headers: HEADERS });
  if (!res.ok) throw new Error(`Wikipedia featured ${res.status}`);
  const data = await res.json();
  const titles = (data.query?.categorymembers || []).map((m) => m.title);

  // Shuffle so we don't always get the same ones
  for (let i = titles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [titles[i], titles[j]] = [titles[j], titles[i]];
  }

  return titles.slice(0, Math.min(count * 2, 50));
}

// --- On This Day ---

async function getOnThisDayEvents(count) {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const url = `https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/${mm}/${dd}`;

  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) return [];
  const data = await res.json();
  const events = data.events || [];

  // Shuffle and take a sample
  for (let i = events.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [events[i], events[j]] = [events[j], events[i]];
  }

  return events.slice(0, count).map((ev) => {
    const page = ev.pages && ev.pages[0];
    const title = page ? page.title : `Event of ${ev.year}`;
    const content = `On this day in ${ev.year}: ${ev.text}` +
      (page?.extract ? `\n\n${page.extract}` : "");
    return {
      isOnThisDay: true,
      title,
      content,
      url: page?.content_urls?.desktop?.page || "",
      thumbnailUrl: page?.thumbnail?.source || null,
      year: ev.year,
    };
  });
}

// --- Fetch full extracts for a list of titles ---

async function fetchExtracts(titles) {
  if (!titles.length) return [];
  const url = new URL(ENDPOINT);
  url.searchParams.set("format", "json");
  url.searchParams.set("action", "query");
  url.searchParams.set("prop", "extracts|pageimages|info");
  url.searchParams.set("inprop", "url");
  url.searchParams.set("exintro", "1");
  url.searchParams.set("explaintext", "1");
  url.searchParams.set("piprop", "thumbnail");
  url.searchParams.set("pithumbsize", "640");
  url.searchParams.set("titles", titles.slice(0, 20).join("|"));
  url.searchParams.set("redirects", "1");

  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) return [];
  const data = await res.json();
  return Object.values(data.query?.pages || {});
}

function isUsable(page) {
  if (!page?.extract) return false;
  if (page.extract.length < 300) return false;
  if (/^List of /i.test(page.title || "")) return false;
  if (/^Index of /i.test(page.title || "")) return false;
  if (/disambiguation/i.test(page.extract.slice(0, 200))) return false;
  return true;
}

async function getSeeds(topic, count) {
  const seeds = [];

  // 1. On This Day events (timely "memory" layer) — good for history/science/news
  const onThisDayTopics = ["history", "science", "news", "biography", "philosophy"];
  if (onThisDayTopics.includes(topic)) {
    try {
      const events = await getOnThisDayEvents(Math.ceil(count * 0.4));
      for (const ev of events) {
        if (seeds.length >= count) break;
        seeds.push({
          topic,
          source: "Wikipedia: On This Day",
          signature: `wikiday:${ev.year}:${ev.title}`,
          title: ev.title,
          url: ev.url,
          content: ev.content.slice(0, 4000),
          thumbnailUrl: ev.thumbnailUrl || null,
          imageHints: [ev.title],
        });
      }
    } catch (_) {}
  }

  // 2. Featured articles — works for any topic
  try {
    const titles = await getFeaturedArticles(count * 3);
    for (let i = 0; i < titles.length && seeds.length < count; i += 20) {
      const pages = await fetchExtracts(titles.slice(i, i + 20));
      for (const page of pages) {
        if (seeds.length >= count) break;
        if (!isUsable(page)) continue;
        seeds.push({
          topic,
          source: `Wikipedia Featured: ${page.title}`,
          signature: `wikifeatured:${page.title}`,
          title: page.title,
          url: page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
          content: page.extract.slice(0, 5000),
          thumbnailUrl: page.thumbnail?.source || null,
          imageHints: [page.title],
        });
      }
    }
  } catch (_) {}

  return seeds;
}

module.exports = { getSeeds };
