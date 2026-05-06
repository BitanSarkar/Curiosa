/**
 * Anthropic SDK wrapper for Curiosa.
 *
 * - Prompt caching on the system block (voice guide).
 * - Streams the response.
 * - Adaptive thinking — Claude decides depth per story.
 *
 * Lazy client: created on first call so config.loadApiKey() can populate the
 * API key from Secrets Manager before we instantiate.
 */
const Anthropic = require("@anthropic-ai/sdk").default;
const { config } = require("./config");
const { VOICE_GUIDE, userMessageFor } = require("./prompts");

let _client = null;
function client() {
  if (!_client) {
    _client = new Anthropic({ apiKey: config.apiKey });
  }
  return _client;
}

function parseJsonResponse(text) {
  let cleaned = text.trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) cleaned = fence[1];
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("No JSON object in model response");
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

// Only Opus 4.7 / 4.6 and Sonnet 4.6 accept adaptive thinking. Haiku and older
// models 400 if you send the field.
function supportsAdaptiveThinking(model) {
  return /^claude-(opus-4-(6|7)|sonnet-4-6)/.test(model);
}

async function generateStory(seed) {
  const params = {
    model: config.model,
    max_tokens: 4096,
    system: [
      { type: "text", text: VOICE_GUIDE, cache_control: { type: "ephemeral" } }
    ],
    messages: [
      { role: "user", content: userMessageFor(seed) }
    ]
  };
  if (supportsAdaptiveThinking(config.model)) {
    params.thinking = { type: "adaptive" };
  }
  const stream = client().messages.stream(params);

  const message = await stream.finalMessage();
  const textBlock = message.content.find((b) => b.type === "text");
  if (!textBlock) throw new Error("Model returned no text block");

  const parsed = parseJsonResponse(textBlock.text);

  // Quality gate: Claude decided this seed has no compelling hook
  if (parsed.skip) {
    const skipErr = new Error(`Skipped: ${parsed.reason || "no hook"}`);
    skipErr.skipped = true;
    throw skipErr;
  }

  if (!parsed.title || !Array.isArray(parsed.body) || !parsed.body.length) {
    throw new Error("Model JSON missing required fields");
  }

  return { parsed, usage: message.usage };
}

module.exports = { generateStory };
