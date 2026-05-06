/**
 * Topic-targeted Wikipedia seeds via category membership.
 *
 * Random Wikipedia is great for serendipity but useless when you actually
 * want articles about (e.g.) philosophy. This module picks a few random
 * subcategories per topic, fetches their members, then pulls intro extracts
 * for a random sample.
 *
 * Used by: philosophy, maths.
 */
const ENDPOINT = "https://en.wikipedia.org/w/api.php";
const HEADERS = { "User-Agent": "CuriosaBot/0.1 (curiosa generator)" };

const TOPIC_CATEGORIES = {
  philosophy: [
    "Philosophy",
    "Ethics",
    "Metaphysics",
    "Epistemology",
    "Aesthetics",
    "Logic",
    "Philosophy of mind",
    "Philosophy of science",
    "Political philosophy",
    "Phenomenology",
    "Existentialism",
    "Stoicism",
    "Pragmatism",
    "Continental philosophy",
    "Analytic philosophy"
  ],
  maths: [
    "Mathematical concepts",
    "Number theory",
    "Geometry",
    "Algebra",
    "Topology",
    "Mathematical analysis",
    "Combinatorics",
    "Mathematicians",
    "Theorems",
    "Conjectures",
    "Probability theory"
  ],
  science: [
    "Scientific discoveries",
    "Scientific controversies",
    "History of science",
    "Physics",
    "Astronomy",
    "Chemistry",
    "Geology",
    "Meteorology",
    "Astrophysics",
    "Particle physics",
    "Quantum mechanics",
    "Relativity",
    "Famous experiments",
    "Nobel Prize in Physics laureates",
    "Nobel Prize in Chemistry laureates",
    "Space exploration",
    "Natural phenomena",
    "Scientific instruments",
    "Climate science"
  ],
  biology: [
    "Evolution",
    "Ecology",
    "Animal behavior",
    "Natural history",
    "Genetics",
    "Microbiology",
    "Marine biology",
    "Ethology",
    "Zoology",
    "Botany",
    "Parasitology",
    "Evolutionary biology",
    "Symbiosis",
    "Endangered species",
    "Extinction events",
    "Animal cognition",
    "Biomimicry",
    "Neuroscience",
    "Human evolution"
  ],
  history: [
    "Military history",
    "Ancient history",
    "History of Europe",
    "History of Asia",
    "Medieval history",
    "Revolutions",
    "Assassinations",
    "Battles",
    "Historical scandals",
    "Exploration",
    "History of technology",
    "Disasters",
    "Historical hoaxes",
    "Secret societies",
    "Lost civilizations",
    "Codes and ciphers",
    "Historical espionage",
    "Cold War",
    "History of medicine"
  ],
  tech: [
    "History of computing",
    "Inventors",
    "Inventions",
    "Technology companies",
    "Computer science",
    "Artificial intelligence",
    "Cryptography",
    "Robotics",
    "History of the Internet",
    "Software engineering",
    "Telecommunications",
    "Surveillance",
    "Technology accidents",
    "Hacking"
  ],
  bizarre: [
    "Anomalous phenomena",
    "Paranormal",
    "Historical hoaxes",
    "Urban legends",
    "Mass hysteria",
    "Cryptids",
    "Unsolved mysteries",
    "Fringe science",
    "Strange deaths",
    "Medical curiosities",
    "Unusual laws",
    "Human oddities",
    "Bizarre crimes",
    "Cults",
    "Conspiracy theories",
    "Pseudoscience"
  ],
  fiction: [
    "Novels",
    "Authors",
    "Literary movements",
    "Fiction genres",
    "Books by genre",
    "Short story writers",
    "Novelists",
    "History of literature",
    "Literary criticism",
    "Censored books",
    "Lost works",
    "Pseudonymous writers",
    "Writers who died young"
  ],
  political: [
    "Political scandals",
    "Coups",
    "Political movements",
    "Dictators",
    "Revolutions",
    "Elections",
    "Political philosophy",
    "Propaganda",
    "Political assassinations",
    "Cold War",
    "Geopolitics",
    "International relations"
  ]
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function getCategoryMembers(category, limit = 50) {
  const url = new URL(ENDPOINT);
  url.searchParams.set("format", "json");
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "categorymembers");
  url.searchParams.set("cmtitle", `Category:${category}`);
  url.searchParams.set("cmtype", "page");
  url.searchParams.set("cmnamespace", "0");
  url.searchParams.set("cmlimit", String(limit));

  try {
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.query?.categorymembers || []).map((m) => m.title);
  } catch (e) {
    return [];
  }
}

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
  url.searchParams.set("titles", titles.slice(0, 50).join("|"));
  url.searchParams.set("redirects", "1");

  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) return [];
  const data = await res.json();
  return Object.values(data.query?.pages || {});
}

function isUsable(p) {
  if (!p?.extract) return false;
  if (p.extract.length < 220) return false;
  if (/^List of /i.test(p.title || "")) return false;
  if (/^Index of /i.test(p.title || "")) return false;
  if (/disambiguation/i.test(p.extract.slice(0, 200))) return false;
  return true;
}

function toSeed(page, topic) {
  return {
    topic,
    source: `Wikipedia: ${page.title}`,
    signature: `wikicat:${page.title}`,
    title: page.title,
    url: page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
    content: page.extract,
    thumbnailUrl: page.thumbnail?.source || null,
    imageHints: [page.title]
  };
}

async function getSeeds(topic, count) {
  const cats = TOPIC_CATEGORIES[topic];
  if (!cats || !cats.length) return [];

  // Pull from 3 random subcategories so we get variety.
  const picked = shuffle(cats).slice(0, 3);
  const allTitles = [];
  for (const cat of picked) {
    const titles = await getCategoryMembers(cat, 30);
    allTitles.push(...titles);
  }
  const unique = Array.from(new Set(allTitles));
  if (!unique.length) return [];

  const sample = shuffle(unique).slice(0, Math.max(count * 3, 20));
  const seeds = [];
  // Wikipedia API caps titles per request at 50; fetch in chunks.
  for (let i = 0; i < sample.length && seeds.length < count; i += 50) {
    const pages = await fetchExtracts(sample.slice(i, i + 50));
    for (const page of pages) {
      if (seeds.length >= count) break;
      if (!isUsable(page)) continue;
      seeds.push(toSeed(page, topic));
    }
  }
  return seeds;
}

module.exports = { getSeeds };
