/**
 * Centralised env-driven configuration for the Curiosa generator.
 *
 * Required env (one of):
 *   ANTHROPIC_API_KEY           — direct API key (local dev only)
 *   ANTHROPIC_SECRET_ID          — Secrets Manager secret name or ARN
 *                                  (Lambda fetches the key at boot)
 *
 * Other required env:
 *   CURIOSA_BUCKET              — S3 bucket name
 *
 * Optional env:
 *   CURIOSA_MODEL               — claude-opus-4-7 (default), claude-haiku-4-5, ...
 *   CURIOSA_STORIES_PER_DAY     — default 100
 *   CURIOSA_CONCURRENCY         — Anthropic API parallelism (default 6)
 *   CURIOSA_GUARDIAN_API_KEY    — optional Guardian source key
 *   CURIOSA_S3_PREFIX           — default "stories/"
 *   CURIOSA_DEDUP_CAP           — default 100000
 *   CURIOSA_INDEX_CAP           — default 50000
 */
const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager");

function int(envVar, fallback) {
  const v = process.env[envVar];
  if (!v) return fallback;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

const config = {
  bucket: process.env.CURIOSA_BUCKET,
  region: process.env.AWS_REGION || "us-east-1",
  apiKey: process.env.ANTHROPIC_API_KEY || null,
  secretId: process.env.ANTHROPIC_SECRET_ID || null,
  model: process.env.CURIOSA_MODEL || "claude-opus-4-7",
  storiesPerDay: int("CURIOSA_STORIES_PER_DAY", 100),
  concurrency: int("CURIOSA_CONCURRENCY", 6),
  guardianApiKey: process.env.CURIOSA_GUARDIAN_API_KEY || null,
  s3Prefix: process.env.CURIOSA_S3_PREFIX || "stories/",
  dedupCap: int("CURIOSA_DEDUP_CAP", 100000),
  indexCap: int("CURIOSA_INDEX_CAP", 50000),
  topics: ["fiction", "history", "political", "science", "biology", "tech", "bizarre", "maths", "news", "philosophy"]
};

async function loadApiKey() {
  if (config.apiKey) return config.apiKey;
  if (!config.secretId) {
    throw new Error("Set ANTHROPIC_API_KEY or ANTHROPIC_SECRET_ID");
  }
  const client = new SecretsManagerClient({ region: config.region });
  const res = await client.send(new GetSecretValueCommand({ SecretId: config.secretId }));
  const secret = res.SecretString || "";
  // Accept either a plain string or a {"api_key":"..."} JSON shape
  let key = secret;
  try {
    const parsed = JSON.parse(secret);
    if (parsed && typeof parsed === "object" && parsed.api_key) key = parsed.api_key;
  } catch (_) { /* not JSON, treat as raw string */ }
  if (!key || key === "PLACEHOLDER_REPLACE_ME") {
    throw new Error(`Secret ${config.secretId} contains a placeholder — update it`);
  }
  config.apiKey = key;
  return key;
}

function validate() {
  if (!config.bucket) throw new Error("CURIOSA_BUCKET is required");
  if (!config.apiKey && !config.secretId) {
    throw new Error("ANTHROPIC_API_KEY or ANTHROPIC_SECRET_ID is required");
  }
}

module.exports = { config, validate, loadApiKey };
