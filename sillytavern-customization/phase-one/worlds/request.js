import { amount_gen } from '/script.js';
import { t } from '/scripts/i18n.js';
import { getTextGenModel } from '/scripts/textgen-settings.js';
import { personOf } from './engine.js';
import { acceptResponse, buildMessages, prose } from './story.js';

/**
 * One request for narrative and optional evidence. No global selection, native chat or preset is changed.
 * @param {object} save Adventure before the reply.
 * @param {string} input Player text.
 * @param {AbortSignal} signal Stop without accepting partial prose.
 * @param {(text: string) => void} preview Show cumulative, temporary text.
 * @returns {Promise<object>}
 */
export async function requestReply(save, input, signal, preview) {
    const ctx = SillyTavern.getContext();
    const chat = ctx.mainApi === 'openai';
    const settings = chat ? ctx.chatCompletionSettings : undefined;
    const capacity = chat ? Number(settings.openai_max_context) - Number(settings.openai_max_tokens) : ctx.maxContext - amount_gen;
    let historySize = 14000;
    let messages = buildMessages(save, input, settings, historySize);
    if (capacity && capacity < 24000) {
        while (await ctx.getTokenCountAsync(messages.map(m => m.content).join('\n')) + 192 > capacity) {
            if (!historySize) throw new Error(t`This scene needs more context. Shorten the introduction or increase the context size.`);
            historySize = historySize > 1000 ? Math.floor(historySize / 2) : 0;
            messages = buildMessages(save, input, settings, historySize);
        }
    }
    signal.throwIfAborted();
    let raw = '';
    const prompt = chat ? '' : messages.map(m => `${m.role}: ${m.content}`).join('\n\n') + '\n\nassistant:';
    if (chat || ctx.mainApi === 'textgenerationwebui') {
        const service = chat ? ctx.ChatCompletionService : ctx.TextCompletionService;
        const payload = chat ? await service.presetToGeneratePayload({}, {}, {
            messages, model: ctx.getChatCompletionModel(), stream: Boolean(settings.stream_openai), n: 1,
            user_name: save.start.name, char_name: personOf(save.world, save.scene.speaker)?.name || 'Narrator',
            group_names: [], enable_web_search: false, request_images: false,
        }) : service.presetToGeneratePayload({ genamt: amount_gen }, {}, {
            prompt, model: getTextGenModel(), stream: Boolean(ctx.textCompletionSettings.streaming),
            stop: ['\nuser:'], stopping_strings: ['\nuser:'],
        });
        // The global stop strings and tools may contain names from a different open chat.
        if (chat) for (const key of ['tools', 'tool_choice', 'stop', 'logit_bias']) delete payload[key];
        signal.throwIfAborted();
        const response = await service.sendRequest(payload, true, signal);
        if (typeof response === 'function') {
            for await (const chunk of response()) {
                signal.throwIfAborted();
                raw = chunk.text;
                preview(prose(raw));
            }
        } else raw = response.content;
    } else {
        // The raw completion path applies native macros to its input, including imported card text.
        const content = prompt.replaceAll('{{', '｛｛').replace(/<(user|char|group)>/gi, '‹$1›');
        raw = await ctx.generateRaw({ prompt: [{ role: 'user', name: '', content }], trimNames: false, instructOverride: true });
    }
    signal.throwIfAborted();
    const event = typeof raw === 'string' && acceptResponse(save, input, raw);
    if (!event) throw new Error(t`The model returned no story text. Try sending your message again.`);
    return event;
}
