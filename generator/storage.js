/**
 * S3 read/write for the Curiosa story library.
 *
 *   {prefix}index.json          public manifest
 *   {prefix}seen.json           private dedup set (Lambda-only)
 *   {prefix}{id}.json           full story JSON
 */
const { S3Client, GetObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");
const { config } = require("./config");

const s3 = new S3Client({ region: config.region });

async function getJson(key, fallback = null) {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
    const text = await res.Body.transformToString();
    return JSON.parse(text);
  } catch (err) {
    if (err.name === "NoSuchKey" || err.$metadata?.httpStatusCode === 404) return fallback;
    throw err;
  }
}

async function putJson(key, value, { publicRead = false } = {}) {
  await s3.send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: JSON.stringify(value),
    ContentType: "application/json; charset=utf-8",
    CacheControl: publicRead ? "public, max-age=300" : "no-cache",
    ...(publicRead ? { ACL: "public-read" } : {})
  }));
}

const Storage = {
  s3,

  async getIndex() {
    return (await getJson(config.s3Prefix + "index.json")) || { updated: null, stories: [] };
  },

  async putIndex(index) {
    return putJson(config.s3Prefix + "index.json", index, { publicRead: false });
  },

  async getSeen() {
    return (await getJson(config.s3Prefix + "seen.json")) || { sigs: [] };
  },

  async putSeen(seen) {
    return putJson(config.s3Prefix + "seen.json", seen, { publicRead: false });
  },

  async putStory(story) {
    return putJson(`${config.s3Prefix}${story.id}.json`, story, { publicRead: false });
  }
};

module.exports = Storage;
