export const miniLM = 'Xenova/all-MiniLM-L6-v2';
const passageTokens = 256;

/**
 * Split original text, keeping enough overlap to match phrases spanning a boundary.
 * Counting with the installed tokenizer also covers punctuation and space-free languages.
 * @param {string} text Original text.
 * @param {(text: string) => number} count Includes the tokenizer's special tokens.
 * @returns {string[]} Ordered source excerpts.
 */
export function splitPassages(text, count) {
    // Limit the first tokenizer call even for an entire book pasted into one entry.
    if (text.length <= 4096 && count(text) <= passageTokens) return [text];
    const chars = Array.from(text);
    if (chars.length < 2) throw new RangeError('A single character exceeds the passage token limit.');
    const middle = Math.floor(chars.length / 2);
    const radius = Math.floor(middle / 3);
    const overlap = Math.min(32, radius);
    let at = middle;
    for (let distance = 0; distance < radius; distance++) {
        const left = middle - distance, right = middle + distance;
        if (/\s/u.test(chars[left])) {
            at = left;
            break;
        }
        if (/\s/u.test(chars[right])) {
            at = right;
            break;
        }
    }
    const before = chars.slice(0, at + overlap).join('');
    const after = chars.slice(at - overlap).join('');
    return [...splitPassages(before, count), ...splitPassages(after, count)];
}

/**
 * Each source can have many indexed passages. Return only its strongest match.
 * @param {import('vectra').LocalIndex} store Local index.
 * @param {number[][]} vectors One vector per query passage.
 * @param {number} topK Maximum unique matches.
 * @param {number} threshold Minimum similarity for both hashes and metadata.
 * @param {boolean} passages Whether the index uses multiple vectors per source.
 * @returns {Promise<object[]>} Best matching rows in descending relevance order.
 */
export async function searchIndex(store, vectors, topK, threshold, passages) {
    if (!passages) {
        const rows = await store.queryItems(vectors[0], topK);
        return rows.filter(row => row.score >= threshold);
    }
    const best = new Map();
    for (const vector of vectors) {
        // Fetch more only if repeated passages consume the result limit.
        for (let limit = topK; limit > 0; limit *= 2) {
            const rows = await store.queryItems(vector, limit);
            for (const row of rows) {
                if (row.score < threshold) break;
                const hash = row.item.metadata.hash;
                if (!best.has(hash) || best.get(hash).score < row.score) best.set(hash, row);
            }
            if (rows.length < limit || rows.at(-1).score < threshold || new Set(rows.map(row => row.item.metadata.hash)).size >= topK) break;
        }
    }
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, topK);
}
