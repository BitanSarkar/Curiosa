/**
 * Wikimedia Commons image lookup.
 *
 * Strategy:
 *  1. Search Commons for the model-suggested keywords.
 *  2. For the first File: result, fetch imageinfo to get a real URL,
 *     a thumbnail URL, and license metadata.
 *  3. Fall back to seed.thumbnailUrl if Commons came back empty.
 *  4. Final fallback: null (the frontend renders a glow placeholder).
 *
 * Always emit a "credit" string so downstream renders can attribute.
 */

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";

async function searchImage(keywords) {
  const query = keywords.filter(Boolean).slice(0, 4).join(" ");
  if (!query) return null;

  const searchUrl = new URL(COMMONS_API);
  searchUrl.searchParams.set("action", "query");
  searchUrl.searchParams.set("format", "json");
  searchUrl.searchParams.set("origin", "*");
  searchUrl.searchParams.set("generator", "search");
  searchUrl.searchParams.set("gsrsearch", `filetype:bitmap ${query}`);
  searchUrl.searchParams.set("gsrlimit", "1");
  searchUrl.searchParams.set("gsrnamespace", "6"); // File:
  searchUrl.searchParams.set("prop", "imageinfo");
  searchUrl.searchParams.set("iiprop", "url|extmetadata");
  searchUrl.searchParams.set("iiurlwidth", "1600");

  const res = await fetch(searchUrl, {
    headers: { "User-Agent": "CuriosaBot/0.1 (curiosa generator)" }
  });
  if (!res.ok) return null;
  const data = await res.json();
  const pages = data?.query?.pages;
  if (!pages) return null;

  const page = Object.values(pages)[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;

  const meta = info.extmetadata || {};
  const artist = stripHtml(meta.Artist?.value);
  const license = stripHtml(meta.LicenseShortName?.value);
  const credit = [artist, license].filter(Boolean).join(", ") || "Wikimedia Commons";

  return {
    url: info.thumburl || info.url,
    credit,
    alt: page.title?.replace(/^File:/, "").replace(/\.[a-z]+$/i, "") || ""
  };
}

function stripHtml(html) {
  if (!html) return "";
  return String(html).replace(/<[^>]+>/g, "").trim();
}

async function findImage({ keywords, seedThumbnailUrl, seedSource }) {
  try {
    const found = await searchImage(keywords);
    if (found && found.url) return found;
  } catch (e) {
    // ignore — fall through
  }
  if (seedThumbnailUrl) {
    return {
      url: seedThumbnailUrl,
      credit: seedSource || "Source",
      alt: ""
    };
  }
  return null;
}

module.exports = { findImage };
