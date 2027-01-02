// Every attempt is measured after formatting. Character limits only bound the work before tokenization.
const levels = [
    { history: 14000, quotes: 4, notes: 12, milestones: 8, lore: 6, summaries: 4 },
    { history: 8000, quotes: 3, notes: 6, milestones: 5, lore: 3, summaries: 2 },
    { history: 3800, quotes: 2, notes: 4, milestones: 3, lore: 2, summaries: 1 },
    { history: 1800, quotes: 1, notes: 2, milestones: 2, lore: 1, summaries: 0, brief: true },
    { history: 600, quotes: 1, notes: 1, milestones: 1, lore: 0, summaries: 0, brief: true },
    { history: 0, quotes: 0, notes: 0, milestones: 0, lore: 0, summaries: 0, brief: true, minimal: true, excerpt: true },
    { history: 0, quotes: 0, notes: 0, milestones: 0, lore: 0, summaries: 0, brief: true, minimal: true },
];

export const fullContext = levels[0];

/**
 * @param {object[]} packet Role messages.
 * @param {string} api Active API.
 * @returns {string} Text used by the completion service, or the serialized Chat request.
 */
export function formattedPrompt(packet, api) {
    if (api === 'openai') return JSON.stringify(packet);
    const prompt = packet.map(m => `${m.role}: ${m.content}`).join('\n\n') + '\n\nassistant:';
    // Raw generation expands macros even inside imported fictional data.
    return api === 'textgenerationwebui' ? prompt : prompt.replaceAll('{{', '｛｛').replace(/<(user|char|group)>/gi, '‹$1›');
}

/**
 * @param {object[]} packet Candidate request.
 * @param {object} budget Context size, reply reserve, tokenizer and API.
 * @returns {Promise<boolean>} Includes allowance for provider templates.
 */
export async function fitsContext(packet, { context, reply, count, api, signal }) {
    signal?.throwIfAborted();
    if (!Number.isFinite(context) || !Number.isFinite(reply) || reply < 1 || context <= reply) return false;
    const overhead = Math.min(256, Math.ceil(context / 16)) + (api === 'openai' ? 4 * packet.length : 0);
    const tokens = await count(formattedPrompt(packet, api));
    signal?.throwIfAborted();
    return Number.isFinite(tokens) && tokens > 0 && tokens + overhead + reply <= context;
}

/**
 * @param {(limits: object) => object[]} assemble Build a request at one detail level.
 * @param {object} budget Provider limits and tokenizer.
 * @returns {Promise<object[]|null>} Null if the essential request alone does not fit.
 */
export async function fitStory(assemble, budget) {
    for (const level of levels) {
        const packet = assemble(level);
        if (await fitsContext(packet, budget)) return packet;
    }
    return null;
}
