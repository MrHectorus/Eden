import { getMaxContextTokens, getMaxResponseTokens } from '/script.js';
import { t } from '/scripts/i18n.js';
import { getTextGenModel, getTextGenServer } from '/scripts/textgen-settings.js';
import { adjustHordeGenerationParams, horde_settings } from '/scripts/horde.js';
import { kai_settings } from '/scripts/kai-settings.js';
import { getNovelMaxResponseTokens, nai_settings } from '/scripts/nai-settings.js';
import { personOf } from './engine.js';
import { acceptResponse, buildMessages, prose } from './story.js';
import { trackedReply, trackingMessages } from './tracking.js';
import { fitStory, fitsContext, formattedPrompt } from './context.js';
import { prepareMemory } from './archive.js';
import { workingMemory } from './memory.js';

const trackingBudget = 256;
const trackingTimeout = 30000;

// Read the destination again before tokenization and transmission. Preset conversion is asynchronous.
function connection(ctx) {
    const api = ctx.mainApi;
    const fields = [api, getMaxContextTokens(), getMaxResponseTokens()];
    if (api === 'openai') {
        const settings = ctx.chatCompletionSettings;
        fields.push(settings.chat_completion_source, ctx.getChatCompletionModel(), ctx.customProviders?.active(),
            settings.custom_url, settings.reverse_proxy, settings.vertexai_region, settings.zai_endpoint,
            settings.siliconflow_endpoint, settings.minimax_endpoint, settings.pollinations_endpoint);
    } else if (api === 'textgenerationwebui') {
        fields.push(ctx.textCompletionSettings.type, getTextGenServer(), getTextGenModel());
    } else if (api === 'novel') fields.push(nai_settings.model_novel);
    else if (api === 'kobold') fields.push(kai_settings.api_server);
    else if (api === 'koboldhorde') fields.push(horde_settings.models);
    return JSON.stringify(fields);
}

/**
 * Stream the story, then record the exchange separately with the same connection.
 * @param {object} save Adventure before the reply.
 * @param {string} input Player text.
 * @param {AbortSignal} signal Stop without accepting partial prose.
 * @param {(text: string) => void} preview Show cumulative, temporary text.
 * @param {object} [options] Optional local semantic search and recovery notice.
 * @returns {Promise<object>}
 */
export async function requestReply(save, input, signal, preview, { search, onFailure } = {}) {
    const ctx = SillyTavern.getContext();
    const chat = ctx.mainApi === 'openai';
    const settings = chat ? ctx.chatCompletionSettings : undefined;
    const destination = connection(ctx);
    const checkConnection = () => {
        signal.throwIfAborted();
        if (destination !== connection(SillyTavern.getContext())) {
            throw new Error(t`The model or its limits changed. Send your message again to use the new settings.`);
        }
    };
    const trackLength = ctx.mainApi === 'novel' ? Math.min(trackingBudget, getNovelMaxResponseTokens()) : trackingBudget;
    const budget = {
        context: Number(getMaxContextTokens()), reply: Number(getMaxResponseTokens()),
        count: text => {
            checkConnection();
            return ctx.getTokenCountAsync(text);
        },
        api: ctx.mainApi, signal,
    };
    if (ctx.mainApi === 'koboldhorde' && horde_settings.auto_adjust_context_length) {
        const { maxContextLength } = await adjustHordeGenerationParams(budget.context, budget.reply);
        budget.context = Math.min(budget.context, maxContextLength);
    }
    const semantic = search ? await search(save, input, signal) : [];
    signal.throwIfAborted();
    let prepared;
    try {
        prepared = await prepareMemory(save, input, { semantic, signal });
    } catch (error) {
        signal.throwIfAborted();
        console.warn('Eden could not retrieve older events', error.name);
        onFailure?.(error);
        prepared = workingMemory(save, input);
    }
    const messages = await fitStory(limits => buildMessages(save, input, settings, limits.history, { limits, prepared }), budget);
    if (!messages) throw new Error(t`Shorten the message or preset, reduce the reply length or increase the context size.`);
    signal.throwIfAborted();
    const speaker = personOf(save.world, save.scene.speaker)?.name || 'Narrator';
    const generate = async (packet, tracking) => {
        checkConnection();
        let raw = '';
        const requestSignal = tracking && AbortSignal.any
            ? AbortSignal.any([signal, AbortSignal.timeout(trackingTimeout)]) : signal;
        const prompt = chat ? '' : formattedPrompt(packet, ctx.mainApi);
        if (chat || ctx.mainApi === 'textgenerationwebui') {
            const service = chat ? ctx.ChatCompletionService : ctx.TextCompletionService;
            const payload = chat ? await service.presetToGeneratePayload({}, {}, {
                messages: packet, model: ctx.getChatCompletionModel(), stream: !tracking && Boolean(settings.stream_openai), n: 1,
                ...(tracking && { max_tokens: trackingBudget, temperature: 0.1, include_reasoning: false }),
                user_name: save.start.name, char_name: speaker,
                group_names: [], enable_web_search: false, request_images: false,
            }) : service.presetToGeneratePayload({ genamt: tracking ? trackingBudget : budget.reply }, {}, {
                prompt, model: getTextGenModel(), stream: !tracking && Boolean(ctx.textCompletionSettings.streaming),
                ...(tracking && { temperature: 0.1 }),
                stop: ['\nuser:'], stopping_strings: ['\nuser:'],
            });
            // The global stop strings and tools may contain names from a different open chat.
            if (chat) for (const key of ['tools', 'tool_choice', 'stop', 'logit_bias']) delete payload[key];
            checkConnection();
            const response = await service.sendRequest(payload, true, requestSignal);
            if (typeof response === 'function') {
                for await (const chunk of response()) {
                    signal.throwIfAborted();
                    raw = chunk.text;
                    const text = prose(raw, speaker);
                    if (!tracking && !speaker.startsWith(text)) preview(text);
                }
            } else raw = response.content;
        } else {
            raw = await ctx.generateRaw({
                api: ctx.mainApi, prompt: [{ role: 'user', name: '', content: prompt }],
                trimNames: false, instructOverride: true, responseLength: tracking ? trackLength : null,
            });
        }
        signal.throwIfAborted();
        return raw;
    };
    const raw = await generate(messages, false);
    const event = typeof raw === 'string' && acceptResponse(save, input, raw, false);
    if (!event) throw new Error(t`The model returned no story text. Try sending your message again.`);
    preview(event.body);
    let record = '';
    try {
        const packet = trackingMessages(save, event);
        if (await fitsContext(packet, { ...budget, reply: trackLength })) record = await generate(packet, true);
    } catch (error) {
        signal.throwIfAborted();
        console.warn('Eden Worlds tracking request failed', error.name);
    }
    return trackedReply(save, event, record);
}
