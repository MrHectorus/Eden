# Eden Worlds · Persistent world memory

**Implemented in Eden · 2 January 2027.** All five development phases are present in the shared Worlds extension. See [the player guide](WORLDS.md) for normal use and [the verification report](WORLD_MEMORY_TESTS.md) for the test results, model limitations and reproducible checks. The original goal, design rationale and estimates remain below for future maintainers.

## Local search in Eden

The local Transformers default is `Xenova/all-MiniLM-L6-v2`. Startup migrates the former `Cohee/jina-embeddings-v2-base-en` default. Other configured models, environment overrides and automatic download settings remain in effect. The change applies to the shared local embedding service. Hosted sources and the generation model keep their existing settings.

- Worlds semantic search defaults on per adventure. Older paged saves stored false even for untouched preferences. The new window records the active default alongside the switch so later opt-outs survive a reload. Imported backups use the current default. Retrieval requests up to six matches with a score of at least 0.28. Audience, corrections and source eligibility still govern recall. Word search remains available while the index warms up or if the model fails.
- Native chat vector storage defaults on for local Transformers without summarization. Saved chat preferences take precedence. Opening an enabled local chat resumes indexing missing messages in batches of 16. Chats configured to summarize messages retain manual **Vectorize All** for a full rebuild, since summarization can involve a paid service. Both result hashes and metadata respect the configured score threshold.
- MiniLM uses its own versioned index per profile and collection. It splits long sources and queries into overlapping passages of up to 256 tokens including special tokens. The best passage per source hash counts toward the result limit. Original saves and older indexes remain intact. The first run may require a model download and extra disk space.
- Native World Info still governs activation and prompt budgets. Ordinary character descriptions use the existing prompt path. Worlds imports keep supported plain lore entries and select up to 500 characters per activated entry, including matches late in the text. Reimport a source to recover material clipped during an older import.

## The player's goal

> if a person using the app where to use a world for a long long time, the models context gets overloaded. They should not need to start over in a new world to continue chatting so we need to create a system that makes it so you essentially could advance a world forward indefinitely.

**A player should be able to keep advancing the same adventure for years without resetting it, manually summarizing it or moving to a larger model.** They should be able to change providers or restore a backup on a new computer and pick up where they left off.

Eden owns the historical record. Each model receives a bounded selection of what matters now. Indefinite play means that history alone cannot exhaust the context window. Disk space remains finite, and a model can still miss a detail or misunderstand evidence.

### A scenario to keep testing

On day 47, Elara privately gives the player her mother's silver pendant before leaving for war. Twenty thousand exchanges later, the player says, “I reach beneath my shirt and pull out the little thing you gave me before you left.”

- In private, Elara can recall the pendant, its origin and the farewell without a keyword match.
- A stranger has no access to the private exchange. Someone who heard a secondhand account knows only what they were told.
- If the player sold the pendant, Eden still remembers the gift and recognizes the ownership conflict.
- Rewind to before the farewell and the gift disappears from that timeline's active knowledge.

## Implementation map

| Phase | Current implementation | Where to start |
|---|---|---|
| 1 · Context | Seven progressively smaller prompt layouts. Each attempts to keep the current message intact, reserve reply space and account for provider formatting. The smallest layout drops all historical evidence if necessary. | [context.js](worlds/context.js), [request.js](worlds/request.js), [story.js](worlds/story.js) |
| 2 · Continuity | Separate dialogue and tracking requests, source-linked highlights, audience-specific revisions of facts and commitments, tentative reports and a distinction between the event day and the day learned. | [engine.js](worlds/engine.js), [tracking.js](worlds/tracking.js), [memory.js](worlds/memory.js) |
| 3 · Storage | Profile-scoped pages and snapshots, migration on the next save, portable exports, interrupted-write recovery and independent branch histories. | [archive.js](worlds/archive.js), [storage.js](worlds/storage.js), [backup.js](worlds/backup.js) |
| 4 · Retrieval | Both sides of each exchange are searchable. Exact terms, related English words, days, named people, places, relevance, pins and unresolved issues influence selection. Local semantic search defaults on. | [memory.js](worlds/memory.js), [semantic.js](worlds/semantic.js) |
| 5 · Inspection and resilience | Journal search, sources, correction, pinning, dated facts, browsing by period, fallback after tracker or index failure, and browser and scale tests. | [index.js](worlds/index.js), [reader.js](worlds/reader.js), [verification](WORLD_MEMORY_TESTS.md) |

### Rules to preserve

- The source of truth is the accepted log in one profile and adventure. Source numbers are absolute and zero-based internally. The Journal shows them starting at one. Use `turnCount`, `readTurns` and `materialize` when a caller needs more than the active turns. A normal turn in a paged save reads the active window and selected source pages. The first conversion from a legacy file requires the complete transcript.
- Use `prepareMemory` for archived saves. It resolves the scene, applies corrections, filters exact witness groups, selects eligible IDs and checks the raw sources a second time. Reuse that selection while fitting different prompt sizes. `workingMemory` is synchronous and sees only the loaded turns.
- A known statement and a confirmed game outcome differ. Claims, guesses and tracker suggestions stay attributed. A reported completion cannot settle a confirmed promise or pay an invoice. Confirmed outcomes still go through the existing actions and relationship rules.
- Use the same normalized topic to revise a recorded fact. Versions are ordered by effective day and source number, after filtering by audience. A match on older wording also retrieves the current version, even if it omits the original name. If two people know different versions, a group can use only their shared evidence. A subsequent disclosure can describe an old event without travelling back to a branch that predates the disclosure.
- A correction affects recall and optionally reaction replay. The original line remains available to the player. A retelling is a new, unverified statement with its own witnesses. Linking to its source in the Journal grants no access to the original dialogue in a prompt.
- Use short extracts of source events for summaries. Close scenes on audience, location or day changes, long gaps, section size and page boundaries. Keep up to three highlights per scene and four per larger period. Group about 25 events per scene, 150 per chapter, 900 per arc and 4,500 per era. These summaries can be rebuilt without additional model calls.
- The optional local embedding job indexes tracked evidence, pins and scene anchors for eligible witness groups. It uses SillyTavern's `transformers` source. A model change uses the server's model-specific collection path. Each query validates the active revision, scene and source IDs. Closing or switching an adventure cancels the job. The next open resumes missing work. A closed browser runs no worker.

### Save format and recovery

The adventure and exported JSON retain the original version-one event format. Version two refers to storage in the profile. All file names below are relative to that profile's `user/files/` directory.

| File | Purpose |
|---|---|
| `eden-voyage-v1-{id}.json` | Original single-file save retained after conversion. |
| `eden-voyage-v2-{id}.json` | Published revision, commit ID, total event count, branch parent and small shelf recap. |
| `eden-edition-{id}.json` | Frozen world, cast, opening and initial player data. |
| `eden-window-{id}-{0 or 1}.json` | Alternating slots for recent turns, scene, revision, sealed page checks and a projection checkpoint. |
| `eden-turns-{id}-{start}.json` | A sealed page of 256 accepted events and a rebuildable checkpoint. |
| `eden-index-{id}-{start}.json` | Rebuildable word postings and source references partitioned by witnesses. Increase `memoryVersion` if the index format or tokenization changes. |

When 320 events accumulate in the window, seal the oldest 256. At least 64 remain after sealing, enough for the reader, current prompt and latest-reply replacement. Publish the shelf entry last. A failed upload leaves the previous published window authoritative. A retry of the same pending turn recognizes a lost success response. The revision check and browser lock limit accidental overwrites. Use one editor at a time.

Before switching a legacy save, verify staged pages and the new window, compare replayed state and test the portable backup. An interruption can reuse staged pages. Keep the original file. Never fabricate missing source events or silently replace a damaged history with a blank adventure. A broken checkpoint or word index can be rebuilt from source. Checksums detect accidental changes only.

Branching creates an independent ID from the selected prefix. Recompute the prefix from the raw turns so later edits, pins and relationship changes cannot cross the fork. Exports retain the evidence and branch reference. They exclude caches, provider settings and the semantic preference. Large exports use page-aligned JSON lines. Import verifies the count and validates each event before accepting the independent copy.

## Starting point before this work

The following baseline included in-progress local changes, particularly the separate relationship tracker. Compare the working tree and installed extension before future changes. Keep shared changes in the tracked project.

| Source | Existing behavior and limit |
|---|---|
| [story.js](worlds/story.js) | Filters evidence by audience, considers up to 30 recent events within an initial 14,000-character budget, ranks up to 12 memories and selects up to four source exchanges. Confirmed milestones can keep growing outside the recent window. |
| [request.js](worlds/request.js) | Reserves reply space and reduces dialogue when the prompt is too large. Shrinking dialogue alone cannot fix an oversized collection of milestones or instructions. |
| [tracking.js](worlds/tracking.js) | In-progress extraction of facts, promises, secrets, plans and relationship signals. Verify availability before depending on it. |
| [engine.js](worlds/engine.js) and [bonds.js](worlds/bonds.js) | Reconstruct state and relationships from accepted events. Replaying a whole adventure costs more as it grows. |
| [storage.js](worlds/storage.js) and [backup.js](worlds/backup.js) | Load complete adventure files and write whole snapshots. Preserve existing save import, validation, revision checks and recovery. |
| [Worlds tests](../../tests/eden-worlds.test.js) | Start here for existing behavior. Extend coverage with synthetic adventures. |

At 100 exchanges per day and 200 tokens per exchange, a year produces roughly 7.3 million tokens. A larger context window postpones the problem. A single repeatedly rewritten summary can gradually lose exact details, mix audiences and perpetuate mistakes.

## Design and rationale

| Layer | Responsibility |
|---|---|
| 1. Recent dialogue | Preserve the latest eligible exchanges verbatim for tone, emotional continuity and unfinished actions. Start around 15–40 exchanges when space allows. |
| 2. Current world state | Track time, location, possessions, finances, relationships, life events, political changes and open commitments. Apply confirmed changes through game rules. Select only relevant, observable facts for the scene. |
| 3. Character knowledge | Record who witnessed, heard, inferred or disputed each fact. Keep direct evidence, rumors and private knowledge distinct. |
| 4. Episodes and chapters | Summarize concluded scenes in the background. Keep source references, participants, consequences, changes and unresolved threads. |
| 5. Historical retrieval | Combine exact text search with optional semantic search. Rank eligible results by relevance, people, place, time, significance and unresolved commitments. Retrieve original exchanges for precise claims. |
| 6. Permanent archive | Preserve accepted events, corrections and branch ancestry. Save incrementally, checkpoint periodically and rebuild derived state or search indexes from the archive when needed. |

### What counts as true

The accepted event log is authoritative. A recorded statement proves someone said something. It does not prove the statement itself. Model-generated memory candidates and summaries cannot independently transfer property, assign consent, change a relationship or establish a death.

For each derived fact, retain the adventure and timeline, source event IDs, relevant people and places, audience, evidence type, effective time, end time or superseding event, and processing version. Distinguish the time something happened from when someone learned it.

For example, Arthur becomes a friend on day 10, betrays the player on day 45, apologizes on day 90, earns forgiveness on day 180 and dies on day 300. All five events remain searchable. A present-day encounter cannot treat him as a living enemy because an old betrayal scored highly.

### How a turn works

1. Resolve the active profile, adventure, timeline, revision, scene, speaker and audience.
2. Load a valid checkpoint and apply subsequent accepted events. Apply corrections before selecting evidence.
3. Restrict eligible evidence **before** searching, ranking, summarizing or activating lore. A group can use only shared knowledge. Keep private summaries separate so they cannot leak through a public recap.
4. Search using the current input and eligible scene context. Combine exact matches with semantic candidates when available. Deduplicate overlapping memories and prefer dated source excerpts when accounts conflict.
5. Assemble the request within the selected provider's budget. Count the final formatted request, reserve reply space and allow for provider overhead.
6. Track the completed reply on the same connection when it fits. Commit only the accepted exchange. Derive summaries and indexes against its revision. Discard stale work after a rewind, edit or branch change.
7. If a background job fails, retain the original exchange, report the failure and retry safely. Keep play available using recent dialogue, confirmed state and local search.

### Context budget example

This is a starting allocation for a 16,384-token model. Rebalance it for the provider, language, scene and requested reply length. Include the current player input in the dialogue allocation.

| Component | Tokens |
|---|---:|
| Instructions and writing style | 1,500 |
| Relevant world information | 1,800 |
| Character and relationship information | 1,500 |
| Recent chapter summary | 1,000 |
| Retrieved historical evidence | 2,000 |
| Active objectives and commitments | 800 |
| Recent dialogue and current input | 5,000 |
| Reserved reply | 2,000 |
| Safety margin | 784 |
| **Total** | **16,384** |

Bound every growing section, including milestones. Keep the current input, essential instructions, immediate scene and directly relevant constraints. Remove duplicates, low-ranked recollections, distant summaries and older dialogue as needed. If the essential request alone exceeds capacity, explain which input or setting needs attention and preserve the save. Never silently truncate a player's action or require a new adventure.

### Consolidation and recovery

- Start with scenes of roughly 20–40 exchanges, chapters of 100–300 and arcs of 500–2,000. Prefer natural scene endings and time jumps. Group arcs into eras when useful.
- Keep original sources reachable at every level. Rebuild a disputed summary from evidence instead of repeatedly summarizing a mistaken paraphrase.
- On rewind or correction, invalidate affected facts, summaries, indexes and checkpoints. Resume from the last unaffected checkpoint. Exclude abandoned futures from retrieval even while rebuilding.
- Load library metadata separately from adventure history. Page journal entries and append new events without rewriting old history.
- Preserve old saves during migration. Verify state and a backup round trip before switching formats. Make interrupted migration resumable and keep the original recoverable.
- Keep exports portable across providers. Rebuild embeddings when the embedding model changes. Never require an external memory service or silently send private history to a new provider.

## Technology decisions

The existing profile file service already supports atomic uploads, prefix lists and profile isolation. The supported app includes Node 20 and has no shared SQLite interface for this extension. SQLite with FTS5 would have required a new server component and a separate migration and backup path. Measured local search met the warm latency target with incremental files. Revisit a database if sustained measurements show the index, directory size or cold network reads becoming the bottleneck.

The extension adds no runtime dependency, hosted memory service, provider or build step. The existing tracker remains the only extra generation after a story reply. If it fails, keep the original text, mark the missed extraction and allow a manual correction. Retrying a failed save never resends dialogue. No automatic replay of chargeable generation calls occurs. Hosted embeddings were excluded to keep private histories on the existing server. A small comparison of two local models showed considerable variation, so semantic search ships disabled.

## Original delivery plan and estimates

Estimates cover one experienced engineer, implementation and targeted tests. They assume the current Worlds architecture remains broadly stable. Each phase should leave a usable system. Follow the repository's review and issue guidance before starting large changes.

| Phase | Deliverable and exit condition | Hours |
|---|---|---:|
| 1. Context management | Bound all prompt sections. Growing history cannot overflow a valid request. | 6–10 |
| 2. Consolidation | Add source-linked scene summaries, evolving facts and commitments. Verify corrections and private recall. | 14–22 |
| 3. Storage | Add incremental saves, checkpoints, migration and recovery. Verify restore and rewind on large saves. | 16–26 |
| 4. Retrieval | Add hybrid ranking and optional embeddings. Measure improvement over keyword search on the same fixtures. | 16–28 |
| 5. Reliability and polish | Exercise branches, failure recovery, memory inspection, provider changes and long-world performance. | 20–34 |
| **Total** | **Before contingency** | **72–120** |

**Recommended first milestone — phases 1 and 2, 20–32 hours.** Through phase 3, allow 36–58 hours. With approximately 20% contingency, the full plan is roughly 86–144 hours, or 2–4 full-time engineering weeks. Re-estimate after measuring the first milestone. A full Chronicle interface would need separate scoping.

### Original operating cost illustration

The implementation uses deterministic source excerpts and optional local embeddings. The hypothetical hosted summary and embedding fees below do not apply to this design. Story and tracking calls still use the chosen provider and its normal rates. Prompt sizes and local storage use vary with the conversation.

Illustrative USD planning assumptions per 1,000 exchanges, using the rates from the original research. Recheck [model pricing](https://developers.openai.com/api/docs/pricing/) and [embedding pricing](https://developers.openai.com/api/docs/models/text-embedding-3-small) before budgeting.

| Work | Calculation | Estimate |
|---|---|---:|
| Embed dialogue | 200,000 tokens at $0.02 per million | $0.004 |
| Summarize every 25 exchanges | 40 calls × 5,000 input and 300 output tokens at $0.10 and $0.50 per million respectively | $0.026 |
| Further consolidation and retrieval | Unmeasured allowance | $0.02–$0.12 |
| **Background memory total** | **Excludes ordinary generation, existing tracking and main prompt changes** | **$0.05–$0.15** |

An extra 2,000 input tokens per request adds two million tokens per 1,000 exchanges, or $2 at $1 per million. Replace less useful context where possible. Measure actual token use, retries and latency. Local inference avoids API charges but consumes compute and power.

At an assumed 2–6 KB per exchange, allow 20–60 MB for 10,000 exchanges, 200–600 MB for 100,000 and 2–6 GB for one million. Measure artwork, indexes, embeddings, backups and checkpoint overhead separately.

## Release criteria

Use synthetic adventures reaching at least 100,000 exchanges. Plant dated facts, private disclosures, exact quotes, paraphrased callbacks, contradictory claims and questions with no known answer. Compare against the original implementation. See [the measured results](WORLD_MEMORY_TESTS.md) for the scope of each check. Retrieval coverage and the model's answers are separate measures.

| Check | Target |
|---|---|
| History-driven overflow | Zero across supported test budgets, including milestone-heavy saves |
| Confirmed state | Exact match with full event replay in deterministic fixtures |
| Privacy and timelines | Zero unauthorized evidence or future events in prompts, summaries or search results |
| Critical recall | At least 95% of answerable benchmark queries retrieve the required evidence within the final prompt budget |
| Time and uncertainty | No superseded facts marked current in deterministic tests. Score model answers and appropriate abstention separately. |
| Retrieval latency | Target p95 under 200 ms on documented reference hardware, excluding remote inference |
| Failure recovery | No accepted history lost after extraction failure, interrupted migration, restart or index rebuild |
| Compatibility | Restore existing saves, switch providers, test private and group scenes, both layouts, Chat and Text Completion, streaming and non-streaming |

Test only with isolated fixtures and disposable installations. Record hardware, model, tokenizer, corpus size, prompt budget, latency and failure cases with each benchmark.

## Future player experience

Normal play requires no memory management. The Journal now includes source inspection, corrections, pins, recorded facts and browsing by period. A standalone Chronicle with dedicated character histories and a visual timeline remains a separate product decision.

## Research and maintenance

- [LongMemEval](https://arxiv.org/abs/2410.10813) informs evaluation of temporal reasoning, updated knowledge, cross-session recall and knowing when evidence is missing.
- [LoCoMo, ACL 2024](https://aclanthology.org/2024.acl-long.747/) motivates testing chronology and causality across long conversations.
- [Staying In Character](https://arxiv.org/abs/2606.25632) examines character-specific knowledge boundaries in narrative roleplay.

These studies inform the design. Maintain Eden's own measurements alongside this document. Update decisions, test results, migration constraints and remaining risks when the behavior changes. Keep [WORLDS.md](WORLDS.md) aligned with shipped behavior.
