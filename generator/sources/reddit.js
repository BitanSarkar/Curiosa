/**
 * Reddit seeds — community-curated interesting facts and stories.
 * Reddit's JSON API needs no auth for public subreddits.
 *
 * Subreddits used:
 *   r/todayilearned   — the ultimate "I didn't know that" feed
 *   r/history         — historical stories and discussions
 *   r/science         — science findings with layperson summaries
 *   r/worldnews       — global news
 *   r/philosophy      — philosophical topics
 *   r/biology         — biology findings
 *   r/math            — mathematics
 *   r/technology      — tech news and stories
 *   r/theydidthemath  — interesting mathematical insights
 *   r/interestingasfuck — bizarre and fascinating content
 */

const TOPIC_SUBS = {
  bizarre:    ["todayilearned", "interestingasfuck", "Damnthatsinteresting"],
  history:    ["history", "AskHistorians", "HistoryPorn"],
  science:    ["science", "EverythingScience"],
  biology:    ["biology", "evolution", "nature"],
  tech:       ["technology", "programming", "artificial"],
  maths:      ["math", "theydidthemath"],
  philosophy: ["philosophy", "Existentialism"],
  political:  ["worldnews", "geopolitics"],
  news:       ["worldnews", "news"],
  fiction:    ["books", "literature"],
};

const HEADERS = {
  "User-Agent": "CuriosaBot/0.1 (story generator, contact: curiosa@bitsar.net)",
  "Accept": "application/json",
};

async function fetchSubreddit(sub, sort = "top", time = "week", limit = 25) {
  const url = `https://www.reddit.com/r/${sub}/${sort}.json?t=${time}&limit=${limit}&raw_json=1`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`reddit ${sub} ${res.status}`);
  const data = await res.json();
  return data?.data?.children?.map((c) => c.data) || [];
}

function isUsablePost(post) {
  if (!post) return false;
  if (post.is_self === false && !post.selftext) {
    // Link post — use title + URL only if title is rich enough
    return post.title && post.title.length > 60;
  }
  const text = post.selftext || "";
  // For TIL, the title IS the fact — the body is usually a link or short
  if (post.subreddit === "todayilearned") return post.title && post.title.length > 60;
  return text.length > 150;
}

function postToSeed(post, topic) {
  let content = post.selftext || "";
  // For TIL and link posts, use the title as content (it's the hook)
  if (!content || content === "[removed]" || content === "[deleted]") {
    content = post.title;
  }
  // Combine title + body for richer context
  const fullContent = post.title === content
    ? post.title
    : `${post.title}\n\n${content}`.trim();

  return {
    topic,
    source: `Reddit r/${post.subreddit}`,
    signature: `reddit:${post.id}`,
    title: post.title.slice(0, 200),
    url: `https://reddit.com${post.permalink}`,
    content: fullContent.slice(0, 4000),
    imageHints: post.title.split(/\s+/).slice(0, 5),
  };
}

async function getSeeds(topic, count) {
  const subs = TOPIC_SUBS[topic];
  if (!subs || !subs.length) return [];

  const seeds = [];
  for (const sub of subs) {
    if (seeds.length >= count) break;
    try {
      const posts = await fetchSubreddit(sub, "top", "week", 30);
      for (const post of posts) {
        if (seeds.length >= count) break;
        if (!isUsablePost(post)) continue;
        if (post.score < 100) continue; // only reasonably upvoted posts
        seeds.push(postToSeed(post, topic));
      }
    } catch (err) {
      // Try "hot" as fallback
      try {
        const posts = await fetchSubreddit(sub, "hot", "day", 20);
        for (const post of posts) {
          if (seeds.length >= count) break;
          if (!isUsablePost(post)) continue;
          seeds.push(postToSeed(post, topic));
        }
      } catch (_) {}
    }
  }

  return seeds;
}

module.exports = { getSeeds };
