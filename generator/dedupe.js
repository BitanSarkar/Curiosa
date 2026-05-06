/**
 * Seed-signature based dedup. We never re-generate a story for the same
 * external seed (e.g., wiki:Mount_Tambora, arxiv:2401.12345).
 */
const Dedupe = {
  /** Build a Set from the persisted seen-signatures list. */
  load(seenJson) {
    const sigs = (seenJson && Array.isArray(seenJson.sigs)) ? seenJson.sigs : [];
    return new Set(sigs);
  },

  /** Filter seeds we've already used. */
  filter(seeds, seenSet) {
    return seeds.filter((s) => !seenSet.has(s.signature));
  },

  /** Append fresh signatures, capped at the configured size. */
  serialize(seenSet, cap) {
    const sigs = Array.from(seenSet);
    return { sigs: sigs.slice(-cap) };
  }
};

module.exports = Dedupe;
