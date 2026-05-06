/**
 * PubMed E-utilities seeds — recent biology / medicine abstracts.
 * Two-step: esearch returns IDs, esummary returns titles + abstracts.
 */
const ESEARCH = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi";
const ESUMMARY = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi";
const EFETCH = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi";

async function getSeeds(topic, count) {
  if (topic !== "biology") return [];

  const searchUrl = `${ESEARCH}?db=pubmed&term=${encodeURIComponent("review[pt] AND ((biology) OR (genetics) OR (ecology))")}&retmode=json&sort=date&retmax=${count * 2}`;
  const search = await (await fetch(searchUrl)).json();
  const ids = search?.esearchresult?.idlist || [];
  if (!ids.length) return [];

  const summaryUrl = `${ESUMMARY}?db=pubmed&id=${ids.join(",")}&retmode=json`;
  const summary = await (await fetch(summaryUrl)).json();

  const fetchUrl = `${EFETCH}?db=pubmed&id=${ids.join(",")}&rettype=abstract&retmode=text`;
  const abstractsText = await (await fetch(fetchUrl)).text();
  const abstractById = splitAbstracts(abstractsText, ids);

  return ids.slice(0, count).map((id) => {
    const item = summary.result?.[id];
    if (!item) return null;
    const title = item.title || "";
    const abstract = abstractById[id] || "";
    if (abstract.length < 200) return null;
    return {
      topic,
      source: `PubMed: PMID ${id}`,
      signature: `pubmed:${id}`,
      title,
      url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      content: abstract,
      imageHints: title.split(/\s+/).slice(0, 4)
    };
  }).filter(Boolean);
}

function splitAbstracts(text, ids) {
  // Best-effort: split by blank-line groups; align by ID prefix where present.
  const out = {};
  const blocks = text.split(/\n\s*\n\s*\n/);
  ids.forEach((id, idx) => {
    out[id] = (blocks[idx] || "").trim().slice(0, 4000);
  });
  return out;
}

module.exports = { getSeeds };
