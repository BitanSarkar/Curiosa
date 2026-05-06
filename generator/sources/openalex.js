/**
 * OpenAlex seeds — open academic metadata. Useful for science/biology when
 * arXiv or PubMed are thin. Free, no key.
 */
const TOPIC_FIELDS = {
  science:    ["physics", "earth and planetary sciences", "chemistry"],
  biology:    ["biological sciences", "biochemistry, genetics and molecular biology"],
  history:    ["arts and humanities"],
  political:  ["social sciences"],
  maths:      ["mathematics"],
  philosophy: ["philosophy"]
};

async function getSeeds(topic, count) {
  const fields = TOPIC_FIELDS[topic];
  if (!fields) return [];

  // OpenAlex prefers `search=` for free text and `filter=` only for typed
  // filters. Comma-separating multiple filter values means AND.
  const url = `https://api.openalex.org/works` +
    `?search=${encodeURIComponent(fields[0])}` +
    `&filter=from_publication_date:${recentDate(180)},has_abstract:true` +
    `&sort=cited_by_count:desc` +
    `&per_page=${Math.min(50, count * 2)}`;

  const res = await fetch(url, {
    headers: { "User-Agent": "CuriosaBot/0.1 (mailto:hello@example.com)" }
  });
  if (!res.ok) throw new Error(`openalex ${res.status}`);
  const data = await res.json();
  const results = data.results || [];

  return results.slice(0, count).map((w) => {
    const abstract = inverseIndexToText(w.abstract_inverted_index);
    if (!abstract || abstract.length < 200) return null;
    const id = (w.id || "").split("/").pop();
    return {
      topic,
      source: `OpenAlex: ${w.title}`,
      signature: `openalex:${id}`,
      title: w.title,
      url: w.id,
      content: abstract,
      imageHints: (w.title || "").split(/\s+/).slice(0, 4)
    };
  }).filter(Boolean);
}

function recentDate(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function inverseIndexToText(idx) {
  if (!idx) return "";
  const positions = [];
  for (const word of Object.keys(idx)) {
    for (const pos of idx[word]) positions[pos] = word;
  }
  return positions.filter(Boolean).join(" ");
}

module.exports = { getSeeds };
