/**
 * Lambda entry point. Triggered daily by EventBridge.
 *
 * Per invocation:
 *  1. Read existing index + dedup state from S3.
 *  2. Gather seeds from sources, evenly across topics, skipping
 *     already-seen signatures.
 *  3. Generate one Curiosa story per seed via Anthropic API,
 *     bounded concurrency, prompt cache on the system block.
 *  4. Look up a Wikimedia Commons image per story.
 *  5. Write each story JSON to S3, append entries to the index,
 *     append signatures to the seen list.
 *
 * Failure of any single seed/story is logged and skipped — one bad
 * arXiv abstract should not fail the daily run.
 */
const { config, validate, loadApiKey } = require("./config");
const Storage = require("./storage");
const Dedupe = require("./dedupe");
const { gatherSeeds } = require("./sources");
const { generateStory } = require("./claude");
const { findImage } = require("./images");
const { mapLimit } = require("./concurrency");

function slug(str) {
  return String(str).toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "story";
}

function makeStoryId(seed, dateStamp) {
  const sourceTag = (seed.signature.split(":")[0] || "src").slice(0, 8);
  return `${dateStamp}-${sourceTag}-${slug(seed.title)}`;
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10).replace(/-/g, "");
}

function readingMinutes(body) {
  const text = (Array.isArray(body) ? body.join(" ") : body || "");
  return Math.max(1, Math.round(text.split(/\s+/).length / 220));
}

async function handler() {
  validate();
  await loadApiKey();

  console.log(`Curiosa generator: ${config.storiesPerDay} stories, model=${config.model}`);

  const [index, seenJson] = await Promise.all([Storage.getIndex(), Storage.getSeen()]);
  const seenSet = Dedupe.load(seenJson);

  // 1. Gather seeds, evenly across topics
  const perTopic = Math.ceil(config.storiesPerDay / config.topics.length);
  let allSeeds = [];
  for (const topic of config.topics) {
    const fetched = await gatherSeeds(topic, perTopic * 2);
    const fresh = Dedupe.filter(fetched, seenSet);
    allSeeds.push(...fresh.slice(0, perTopic));
    console.log(`[${topic}] ${fresh.length} fresh seeds, taking ${Math.min(perTopic, fresh.length)}`);
  }
  allSeeds = allSeeds.slice(0, config.storiesPerDay);
  console.log(`Total seeds to generate: ${allSeeds.length}`);

  if (!allSeeds.length) {
    console.log("No fresh seeds available. Exiting.");
    return { generated: 0 };
  }

  // 2. Generate stories with bounded concurrency
  const dateTag = dateStamp();
  const newEntries = [];
  let totalUsage = { input: 0, output: 0, cached: 0 };

  let skippedCount = 0;

  const results = await mapLimit(allSeeds, config.concurrency, async (seed) => {
    let parsed, usage;
    try {
      ({ parsed, usage } = await generateStory(seed));
    } catch (err) {
      if (err.skipped) {
        skippedCount++;
        console.log(`[${seed.topic}] SKIPPED "${seed.title}": ${err.message}`);
        return null;
      }
      throw err;
    }

    totalUsage.input  += (usage && usage.input_tokens)            || 0;
    totalUsage.output += (usage && usage.output_tokens)           || 0;
    totalUsage.cached += (usage && usage.cache_read_input_tokens) || 0;

    const image = await findImage({
      keywords: parsed.image_keywords || seed.imageHints || [seed.title],
      seedThumbnailUrl: seed.thumbnailUrl,
      seedSource: seed.source
    });

    const story = {
      id: makeStoryId(seed, dateTag),
      topic: seed.topic,
      title: parsed.title,
      subtitle: parsed.subtitle || "",
      body: parsed.body,
      image: image,
      source: { name: seed.source, url: seed.url || null },
      readingMinutes: readingMinutes(parsed.body),
      generatedAt: new Date().toISOString(),
      seedSignature: seed.signature
    };

    await Storage.putStory(story);

    return { seed, story };
  });

  // 3. Build index entries and dedup updates
  for (const r of results) {
    if (!r || r.error) {
      if (r?.error) console.warn("Generation error:", r.error.message);
      continue;
    }
    const { seed, story } = r;
    seenSet.add(seed.signature);
    newEntries.push({
      id: story.id,
      topic: story.topic,
      title: story.title,
      generatedAt: story.generatedAt
    });
  }

  // 4. Persist updated index + seen list
  const updatedIndex = {
    updated: new Date().toISOString(),
    stories: [...newEntries, ...index.stories].slice(0, config.indexCap)
  };

  await Promise.all([
    Storage.putIndex(updatedIndex),
    Storage.putSeen(Dedupe.serialize(seenSet, config.dedupCap))
  ]);

  console.log(`Generated ${newEntries.length} stories, skipped ${skippedCount} (no hook). Usage: input=${totalUsage.input}, output=${totalUsage.output}, cached_read=${totalUsage.cached}`);

  return {
    generated: newEntries.length,
    skipped: skippedCount,
    totalInIndex: updatedIndex.stories.length,
    usage: totalUsage
  };
}

exports.handler = handler;
