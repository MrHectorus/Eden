import { describe, expect, test } from '@jest/globals';
import { searchIndex, splitPassages } from '../src/vectors/passages.js';

describe('Local embedding passages', () => {
    const count = text => Array.from(text).length + 2;
    test('keeps short records intact, including the two special tokens', () => {
        const input = '船'.repeat(254);
        expect(splitPassages(input, count)).toEqual([input]);
    });

    test('long passages overlap without dropping a phrase or splitting a surrogate pair', () => {
        const input = '🪶航海'.repeat(1700) + ' A secret at the end.';
        const parts = splitPassages(input, count);
        expect(parts.at(-1)).toMatch(/secret at the end\.$/);
        for (const part of parts) {
            expect(count(part)).toBeLessThanOrEqual(256);
            expect(input.includes(part)).toBe(true);
            expect(part).not.toMatch(/[\uD800-\uDFFF]/u);
        }
        for (let i = 1; i < parts.length; i++) expect(parts[i - 1]).toContain(parts[i].slice(0, 20));
    });

    const row = (hash, score) => ({ score, item: { metadata: { hash } } });
    const data = [[row(1, 0.9), row(1, 0.8), row(2, 0.7), row(3, 0.4)], [row(3, 0.95), row(1, 0.94)]];
    const store = { queryItems: async ([id], limit) => data[id].slice(0, limit) };

    test('fills top K with distinct sources even when the strongest passages repeat', async () => {
        expect(await searchIndex(store, [[0]], 2, 0.7, true)).toEqual([row(1, 0.9), row(2, 0.7)]);
        expect(await searchIndex(store, [[0], [1]], 2, 0.7, true)).toEqual([row(3, 0.95), row(1, 0.94)]);
    });

    test('enforces the same cutoff for every source', async () => {
        for (const passages of [true, false]) {
            expect(await searchIndex(store, [[0]], 5, 0.99, passages)).toEqual([]);
            expect(await searchIndex(store, [[0]], 5, 0.9, passages)).toEqual([row(1, 0.9)]);
        }
    });
});
