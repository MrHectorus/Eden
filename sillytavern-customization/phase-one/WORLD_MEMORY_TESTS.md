# Eden Worlds memory verification

2 January 2027 · [Engineering reference](WORLD_MEMORY.md) · [Player guide](WORLDS.md)

**What the checks establish.** A synthetic adventure continued after 100,000 exchanges, retained its last turn through export and restore, and fit all 21 tested prompt budgets. Ordinary local search supplied the relevant passage in 24 of 24 controlled callbacks. A separate local language model answered all 12 known questions correctly in the final run and admitted uncertainty on four more. A correct prompt cannot guarantee a correct answer.

## Environment and boundaries

- Disposable Windows checkout and test profiles on a Ryzen 5 5600X with 16 GB RAM. Node 26.9.0, Playwright 1.56.1, Chromium, Firefox and WebKit. An isolated session cookie protected the browser fixtures. The repository test suite ran outside the restricted sandbox to allow its Windows junction fixtures.
- All stories, saves, characters added by tests and model inputs were synthetic. The test server ran only in the disposable checkout. No production saves, API keys, paid generations or real settings were used. Tests simulated upstream completions while exercising the actual SillyTavern generation adapters. A separate CPU inference run and two local embedding models used real weights.
- The work began from the local Eden extension, including the existing separate tracking work. The baseline was captured before editing. The older implementation already handled many player disclosures. Its score here measures the particular gap in retrieving material found exclusively in the other person's lines.
- Timings are local measurements, rounded. Disk caches, other work, browser, provider tokenizer and network speed affect them. A cold index load is reported separately from the warm 95th percentile. Mobile tests used touch emulation.

## Results

| Check | Result |
|---|---|
| Repository tests | 881 tests in 57 suites passed after enabling local semantic search by default. |
| Superseded terms and attribution | After 520 turns and 50 other facts, a question using the previous wording found a sale that omitted the item's name. Only witnesses learned of the sale. Group witnesses could also recall someone else's promise without being identified as the person who made it. |
| Static checks | Repository lint, test lint and explicit lint of the extension and Worlds test scripts passed. Five pre-existing test warnings remain in ImageTool, MacroEngine, MacroLexer and ToolCallSwipe. |
| Day 47 farewell | After 20,000 exchanges the phrase “the little thing you gave me before you left” recalled the silver pendant, mother, farewell and sale. The former owner was excluded from current facts. The recipient of a retelling knew only about a trinket. A stranger, a mixed group and a branch before the farewell received none of the private account. |
| Replay | 3,096 deterministic mixed events in 12 batches, including day transitions, reaction reversals, corrections and pins. Each save, reload, prefix rewind and final backup matched a full replay. |
| Audience checks | [Four-person fixture](../sandbox/worlds-witnesses.mjs) with 8,638 events, edits, pins and suggested vector matches. All 37 source audiences were tested against 37 potential receiving scenes. The required reference appeared in all 525 authorized prompts and none of the 844 unauthorized prompts. Every one of the 78,852 marked references passed the independent audience and correction checks. |
| Recovery | Interrupted migration, retry after a lost response, stale revision, failed publication, missing index, damaged checkpoint, damaged original sources and malformed backups were exercised. New commits preserved the previous published revision on staged write failure. Damaged cast, audience and source data failed closed. |
| Browser matrix | Chromium, Firefox and WebKit passed the Gallery 1,440 px streaming and Standard 390 px touch non-streaming flows with Chat and Text Completion. Existing travel, private delivery, receipt, reward, save retry and cross-layout resume worked. |
| Browser memory checks | An earlier 659-event save migrated through the profile file service. Tests covered history paging, search, pins, correction, reaction removal, dates, period navigation, unavailable embeddings, cancellation during story and tracker, malformed tracking, group privacy, reply retry, export, restore and branching. A separate Chromium run exercised real local embedding insertion and query, including the corrected wording. |
| Provider adapters | Each browser passed OpenAI-compatible Chat Completion, Text Generation WebUI, Kobold, NovelAI and Horde with controlled responses. Verified private exclusion, group evidence, tracker isolation and reply budgets. Tested Horde worker limits and a Chat Completion settings change before and during a turn. |
| Overflow | 0 history-driven overflows across three request formats and seven context budgets. An oversized essential message was rejected in a separate check with no partial action saved. |

### Long archive and search

[The disk benchmark](../sandbox/worlds-memory-benchmark.mjs) generates 100,000 exchanges and 800 other events over 800 in-world days. It mixes voices, private and shared audiences, routine dialogue, hundreds of milestones and 24 planted callbacks, including Spanish, Chinese and French. The callback comparison uses a 16,384-token budget with a 2,000-token reply reserve and the `o200k_base` tokenizer. Most filler is repetitive, and several paraphrases exercise a small English vocabulary built into the search. Recall rates apply only to these fixtures.

| Method | Required text in prompt | Timing | Largest formatted prompt |
|---|---:|---|---:|
| Original Worlds, normal dialogue limit | 0/24 | 280 ms p95, full prompt assembly | 10,431 tokens |
| New exact word search | 13/24 | 29.5 ms p95, warm retrieval | 4,783 tokens |
| New local search with related terms | 24/24 | 33.5 ms p95, warm retrieval | 4,318 tokens |

The original run measures the whole synchronous builder. The new retrieval timer includes projecting state, ranking and resolving original evidence. It excludes final formatting and tokenization. The timings are useful for capacity planning but the scopes differ. The original implementation still used at least 7,377 tokens with recent dialogue removed in this fixture.

- Initial archival took 4.0 seconds on the filesystem adapter. Shelf and resume took 3.1 ms across four reads. The active window had 192 events. Cold retrieval took 287 ms, above the 200 ms warm target.
- Sealed turns used 69.23 MB and search pages 24.03 MB. Appending one exchange wrote the active slot and the shelf entry, 138,286 bytes total. The 68,879,004-byte export round-tripped. Peak Node memory during the combined corpus, archive, query and backup run was 882 MiB.
- The same adventure was fitted at 1,024, 2,048, 4,096, 8,192, 16,384, 32,768 and 128,000 tokens for Chat, Text and raw completion formatting. Each check counted the selected packet with the reply and overhead allowance. These measurements do not certify every vendor's hidden templates.

### Browser scale check

[The browser load test](../sandbox/worlds-memory-load.mjs) saved and reopened a separate 100,000-exchange adventure through SillyTavern's profile file routes. Each browser found all 24 requested records, kept the private markers out of the prompts and appended one exchange. In each run the shelf contained only metadata, the active window held 162 events and the 48,351,316-byte export restored all 100,002 events, including the opening and final message.

| Browser | Initial save | Open | Index warmup | Warm search and prompt assembly p95 | Append | Export and parse |
|---|---:|---:|---:|---:|---:|---:|
| Chromium | 16.7 s | 110 ms | 751 ms | 13.7 ms | 29 ms | 3.10 s |
| Firefox | 21.8 s | 245 ms | 1,204 ms | 22 ms | 42 ms | 4.25 s |
| WebKit | 27.6 s | 203 ms | 1,092 ms | 32 ms | 77 ms | 6.38 s |

These are single local runs. The browsers used the test profile in sequence. Chromium started while a separate browser was finishing an embedding check. Search timings exclude warmup, tokenization and model inference.

### Independent answer quality

[The optional answer benchmark](../sandbox/worlds-answers.mjs) used Qwen2.5-1.5B-Instruct Q4_K_M, CPU only, three threads, an 8,192-token context and 96-token reply cap, temperature 0 and seed 42. A separate 100,003-event synthetic history supplied the prompts. These questions also informed development, so this measures regression on familiar examples.

| Question type | Relevant source available | Correct answers |
|---|---:|---:|
| Exact detail | 5/5 | 5/5 |
| Related wording | 4/4 | 4/4 |
| Original versus present ownership | 2/2 | 2/2 |
| Shared group evidence | 1/1 | 1/1 |
| Unknown or inaccessible | 0/4, as intended | 4/4 admitted uncertainty |

An earlier run scored 11/12. The model recalled the twins and midnight but claimed the player's promise as its own. The final prompt identifies who made each explicit promise and which person is now speaking. With that change the answer was “You promised to guard the twins until midnight.” All 16 final responses were also checked against the expected evidence. In exploratory wording tests the model could still confuse implied debts, especially when both parties spoke. Review actual answers alongside any automated score.

### Optional embedding quality

[The vector probe](../sandbox/worlds-vectors.mjs) used real profile-local Transformers endpoints. Four paraphrases without a shared literal phrase concerned rain, bread, rail travel and music. After the nearest-neighbor test, 40 unrelated notes displaced the four sources from the normal top selection. The harness checked whether the required text made it into the final prompt.

| Configured local model | Exact first result | Paraphrase first result | Word search alone | With embeddings |
|---|---:|---:|---:|---:|
| `Cohee/jina-embeddings-v2-base-en` | 4/4 | 1/4 | 0/4 | 1/4 |
| `Xenova/all-MiniLM-L6-v2` | 4/4 | 4/4 | 0/4 | 4/4 |

The former Cohee default failed the optional three-of-four quality gate. On a wider set of 16 questions at a threshold of 0.32 it ranked the correct record first once and included it in six result lists. MiniLM ranked it first 15 times in that run. A separate comparison with the corrected Xenova Jina export found 46 correct prompt inclusions in 48 Worlds paraphrases for both Jina at 0.32 and MiniLM at 0.28. The models returned unrelated hits on 16 and 3 of 16 unanswered questions respectively.

**MiniLM rollout checks.** The isolated server migrated a copy of the old default at startup. With the new settings, the small 16-question probe ranked all 16 first. A repeat of the initial 32 paraphrases put the right text in 31 Worlds prompts and 31 individual chat prompts. All eight exact controls passed in both. For eight questions with no matching source, Worlds returned a semantic match once and individual chats inserted a match four times at their default 0.25 threshold. Results reflect small synthetic English samples.

[The MiniLM browser check](../sandbox/worlds-minilm.mjs) retrieved a detail past character 10,000, verified deletion and deduplication, rebuilt a 35-message chat without its hidden message, and verified that a 0.99 cutoff kept an exact match and excluded an unrelated probe. Chromium also passed the Worlds migration, recall, provider, desktop and touch-emulation checks after the switch. Live hosted generation was outside this run.

### Default settings

The archive tests cover new, restored and legacy adventures, migration from the old automatic false value, and opting out across saves and branches. The Chromium checks cover local chat indexing without a manual toggle, a saved opt-out after reload, and profiles with hosted embeddings or summarization configured. The Worlds checks exercise the toggle and reload with both a working local model and an unavailable service.

## Repeating the checks

Use a fresh disposable checkout containing the source and tests under review. Follow the [repository test guidance](../../AGENTS.md). Install the root and test dependencies there and the Playwright engines required by the test package. The browser scripts require the sandbox cookie. They accept `--alternate-qa` for the isolated port 18936 used in this run. The standard QA launcher uses port 18933. Do not start a test server in a personal installation.

```sh
npm run test:unit --prefix tests -- --runInBand
npm run lint
npm run lint --prefix tests
node sillytavern-customization/sandbox/worlds-witnesses.mjs
node sillytavern-customization/sandbox/worlds-memory-benchmark.mjs
node sillytavern-customization/sandbox/start.mjs --qa
```

With the disposable server running, run the following from the checkout in a second terminal. Repeat all five commands with `--firefox` and `--webkit` for the other engines. The load test creates hundreds of files in the test profile.

```sh
node sillytavern-customization/sandbox/worlds-check.mjs
node sillytavern-customization/sandbox/worlds-check.mjs --text
node sillytavern-customization/sandbox/worlds-providers.mjs
node sillytavern-customization/sandbox/worlds-memory-check.mjs --screenshots
node sillytavern-customization/sandbox/worlds-memory-load.mjs
```

Optional checks may download model weights to the test environment. The embedding probe uses the QA server's configured `extensions.models.embedding`. A separate sandbox on port 18939 can be selected with `--model-qa` for the second model. For the answer probe, place a local GGUF and an isolated installation of `node-llama-cpp` 3.22.5 in the same test directory, then set `EDEN_TEST_GGUF` to the model's absolute path. It is an optional test utility only. The app has no new runtime packages.

```sh
node sillytavern-customization/sandbox/worlds-memory-check.mjs --local-vectors
node sillytavern-customization/sandbox/worlds-vectors.mjs
node sillytavern-customization/sandbox/worlds-minilm.mjs
node sillytavern-customization/sandbox/worlds-answers.mjs
```

## Remaining limits

- History eventually consumes disk space. Loading all search postings, importing a backup or creating a large branch can require substantial memory. The initial conversion and background index warmup take longer than routine saves.
- Exact and related-term retrieval cannot guarantee recall across arbitrary paraphrases or languages. Temporal cues and the small related-word list are primarily English. Corrections, pins and confirmed topics remain available to the player.
- An optional embedding cache can contain private text within the profile. Disabling search stops its use and does not erase the existing files. Exported adventure backups contain historical turns, including corrected and private material.
- One active editor is supported. Concurrent edits from multiple devices, a failing disk, all live provider variants and physical mobile devices were outside the verified scope. The native raw-generation backend may finish processing a stopped request, but the reply is discarded.

## Player-facing wording for review

These English strings are passed through the extension's translation helpers. Sample values stand in for dynamic dates, titles and progress.

| Location | Wording |
|---|---|
| Guide | Eden keeps the full story in your profile. The model receives recent dialogue and selected memories for the current audience. |
| Guide | Open Journal to correct a memory, pin a turn or start a branch. Choose Memories to search older scenes and update facts or promises. |
| Journal and history | Memories · Earlier entries · Later entries · Earlier version · Browse history · Earlier · Later |
| Period selector and summaries | Scenes · Chapters · Arcs · Eras · Scene 1 · Chapter 1 · Arc 1 · Era 1 |
| Memory search | Memories available to the current audience · Search memories · No matching memories. |
| Memory record | Record fact · Update fact · Topic · Status · Memory · Day it happened · Who knows? · Choose audience · Everyone · Save fact |
| Status choices | Current fact · Open promise · Settled promise · Unconfirmed report · Inference · Disputed |
| Topic hint | Use the same topic to update what the selected people know. |
| Source and dates | Pin memory · Unpin memory · Happened on day 2. Learned on day 3. |
| Correction | Undo the model’s mood and relationship changes for this turn |
| Semantic controls | Local semantic search · Enable semantic search · Disable semantic search |
| Semantic hint | Find related memories by meaning. The server may download a model and stores the index in this profile. |
| Record validation | Enter a topic and a memory. · Choose a status and a day up to today. · Choose who knows this fact. |
| Generation | The model or its limits changed. Send your message again to use the new settings. |
| Context limit | Shorten the message or preset, reduce the reply length or increase the context size. |
| Recall warning | Some memories could not be loaded. Recent dialogue is still available. |
| Save progress | Preparing the adventure… Keep this window open. · Saving history… 50% · Checking saved history… |
| Save problems | Could not save the adventure. Check the connection and available storage. |
| Legacy conversion | Could not update this adventure. The original save is intact. Check the connection, storage and portrait files. |
| File version and access | This file needs a different version of Eden Worlds. · Eden couldn’t access the files in this profile. Check the server and try again. |
| Save conflict | This file changed elsewhere. Reload Worlds to use the latest version. · Reload Worlds · Example (branch) |
| Resume | Adventures · Could not open this adventure. Check the connection and reload Worlds. |
| Backups | Choose an Eden adventure backup. · Could not verify the adventure backup. · Could not export this adventure. Check the connection and try again. |
