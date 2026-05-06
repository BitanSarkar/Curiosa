/**
 * curiosa-narrate — on-demand neural TTS via Amazon Polly.
 *
 * POST { storyId, text, voice }
 *   storyId  — used as cache key; omit for ephemeral (no caching)
 *   text     — plain text to narrate (long text is chunked automatically)
 *   voice    — Polly VoiceId, default "Joanna"
 *
 * Returns { url } — a 1-hour presigned S3 URL for the generated MP3.
 * Subsequent requests for the same storyId + voice return the cached URL.
 */
"use strict";

const { PollyClient, SynthesizeSpeechCommand }       = require("@aws-sdk/client-polly");
const { S3Client, PutObjectCommand,
        GetObjectCommand, HeadObjectCommand }          = require("@aws-sdk/client-s3");
const { getSignedUrl }                                = require("@aws-sdk/s3-request-presigner");

const REGION = process.env.AWS_REGION || "us-east-1";
const BUCKET = process.env.BUCKET     || "curiosa-bitan-38bcdb88";
const ORIGIN = process.env.ALLOWED_ORIGIN || "https://curiosa.bitsar.net";

const polly = new PollyClient({ region: REGION });
const s3    = new S3Client({ region: REGION });

const CORS = {
  "Access-Control-Allow-Origin":  ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// ── helpers ──────────────────────────────────────────────────────────────────

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

/**
 * Split long text into chunks that Polly can handle (≤ 2 800 chars each),
 * preferring to break at double-newlines then periods then hard cutoff.
 */
function chunkText(text, max = 2800) {
  if (text.length <= max) return [text];
  const chunks = [];
  let rest = text.trim();
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n\n", max);
    if (cut < 200) cut = rest.lastIndexOf(". ",  max);
    if (cut < 200) cut = max;
    else           cut += (rest[cut] === "\n" ? 2 : 2); // include terminator
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

// ── main handler ─────────────────────────────────────────────────────────────

exports.handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod || "POST";

  // CORS preflight
  if (method === "OPTIONS") {
    return { statusCode: 200, headers: CORS, body: "" };
  }

  let body = {};
  try { body = JSON.parse(event.body || "{}"); } catch { /* ignore */ }

  const { storyId, text, voice = "Joanna" } = body;

  if (!text || typeof text !== "string") {
    return { statusCode: 400, headers: { ...CORS, "Content-Type": "application/json" },
             body: JSON.stringify({ error: "text is required" }) };
  }

  const cacheKey = storyId ? `narrations/${storyId}_${voice}.mp3` : null;

  // ── cache hit ──────────────────────────────────────────────────────────────
  if (cacheKey) {
    try {
      await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: cacheKey }));
      const url = await getSignedUrl(
        s3, new GetObjectCommand({ Bucket: BUCKET, Key: cacheKey }),
        { expiresIn: 3600 }
      );
      return {
        statusCode: 200,
        headers: { ...CORS, "Content-Type": "application/json" },
        body: JSON.stringify({ url, cached: true }),
      };
    } catch { /* not cached yet — fall through */ }
  }

  // ── synthesise ─────────────────────────────────────────────────────────────
  const chunks  = chunkText(text);
  const buffers = await Promise.all(chunks.map(async (chunk) => {
    const resp = await polly.send(new SynthesizeSpeechCommand({
      Engine:       "neural",
      OutputFormat: "mp3",
      VoiceId:      voice,
      Text:         chunk,
      TextType:     "text",
    }));
    return streamToBuffer(resp.AudioStream);
  }));

  const audio  = Buffer.concat(buffers);
  const key    = cacheKey || `narrations/tmp_${Date.now()}_${voice}.mp3`;

  await s3.send(new PutObjectCommand({
    Bucket:      BUCKET,
    Key:         key,
    Body:        audio,
    ContentType: "audio/mpeg",
  }));

  const url = await getSignedUrl(
    s3, new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    { expiresIn: 3600 }
  );

  return {
    statusCode: 200,
    headers: { ...CORS, "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  };
};
