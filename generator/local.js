/**
 * Local entry point — useful for debugging the generator outside Lambda.
 *   $ ANTHROPIC_API_KEY=... CURIOSA_BUCKET=my-bucket \
 *     CURIOSA_STORIES_PER_DAY=4 node local.js
 */
const { handler } = require("./handler");

handler()
  .then((res) => {
    console.log("Done:", JSON.stringify(res, null, 2));
  })
  .catch((err) => {
    console.error("Failed:", err);
    process.exit(1);
  });
