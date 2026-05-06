/**
 * Topic → ordered list of source modules.
 *
 * Source priority:
 *  1. High-hook sources first (Atlas Obscura, Reddit, long-form magazines)
 *  2. Global news for current-events topics
 *  3. Wikipedia categorical (topic-targeted, good depth)
 *  4. Wikipedia featured + On This Day (the "memory" layer)
 *  5. Random Wikipedia as variety filler
 *  6. arXiv / PubMed only as final fallback — rarely hookable
 *
 * The first source that fills the quota wins; later ones fill the remainder.
 */
const atlasobscura      = require("./atlasobscura");
const reddit            = require("./reddit");
const magazines         = require("./magazines");
const globalnews        = require("./globalnews");
const wikipedia         = require("./wikipedia");
const wikipediaFeatured = require("./wikipedia_featured");
const wikipediaCat      = require("./wikipedia_categorical");
const wikipediaNews     = require("./wikipedia_news");
const guardian          = require("./guardian");
const hackernews        = require("./hackernews");
const arxiv             = require("./arxiv");
const pubmed            = require("./pubmed");

const TOPIC_SOURCES = {
  // Weird, wonderful, counterintuitive — Atlas Obscura is made for this
  bizarre:    [atlasobscura, reddit, magazines, wikipediaCat, wikipedia],

  // Deep history: Smithsonian + Wikipedia memory layer + curated Wikipedia
  history:    [magazines, wikipediaFeatured, wikipediaCat, wikipedia, guardian],

  // Global events and current affairs
  political:  [globalnews, guardian, reddit, wikipediaCat, wikipedia],

  // Science: Quanta for depth, BBC for currency, Reddit r/science for accessibility
  science:    [magazines, reddit, globalnews, wikipediaFeatured, wikipediaCat, wikipedia, arxiv],

  // Biology: Quanta biology + Smithsonian nature + Reddit
  biology:    [magazines, reddit, wikipediaFeatured, wikipediaCat, wikipedia, pubmed],

  // Tech: Quanta CS + Hacker News + BBC Tech
  tech:       [magazines, hackernews, globalnews, reddit, wikipediaCat, wikipedia],

  // Maths: Quanta is the gold standard for narrative math writing
  maths:      [magazines, reddit, wikipediaCat, wikipedia],

  // News: global first, then curated
  news:       [globalnews, guardian, wikipediaNews, hackernews, reddit],

  // Philosophy: Aeon is purpose-built for this
  philosophy: [magazines, reddit, wikipediaCat, wikipedia],

  // Fiction and authors
  fiction:    [magazines, reddit, wikipediaCat, wikipedia, guardian],
};

async function gatherSeeds(topic, target) {
  const sources = TOPIC_SOURCES[topic] || [wikipedia];
  const seeds = [];
  const sigsSeen = new Set();

  for (const src of sources) {
    if (seeds.length >= target) break;
    const need = target - seeds.length;
    try {
      const fresh = await src.getSeeds(topic, need * 2); // over-fetch, deduplicate
      for (const seed of fresh) {
        if (seeds.length >= target) break;
        if (!seed || !seed.signature) continue;
        if (sigsSeen.has(seed.signature)) continue;
        sigsSeen.add(seed.signature);
        seeds.push(seed);
      }
    } catch (err) {
      console.warn(`[${topic}] source error:`, err.message);
    }
  }

  return seeds;
}

module.exports = { gatherSeeds };
