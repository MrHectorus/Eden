# Eden Worlds

## Start a story

Choose **Worlds → One Piece → New adventure** in Standard or Gallery. Set your name, check your public introduction, and choose a first location. **New arrival** gives you a clean start. A starting connection means you have worked with that character before. You can change the era, premise and opening.

For a first scene with a particular person, choose **Meet the cast**, open a profile and select **Start a private adventure**. You will meet them where they spend the morning.

Lantern Quay is an original East Blue port. Four original residents, five locations and 50 public lore entries come with the extension. One Piece is the setting for this unofficial fan project. The cast can grow through personal imports.

## Play without managing a spreadsheet

- **Write** in the bottom field. Enter sends and Shift+Enter adds a line. Each send or retry asks your current connection for a story reply, then normally makes a second, smaller request to track the exchange. Stop prevents partial text from being accepted. Your provider may already have processed the request.
- **Next speaker** selects someone present or the narrator. **Talk** is audible to everyone there. **Private** is between you and the speaker. **Group** lets you select listeners and switch speakers among them. Newly arrived listeners cannot read earlier dialogue. The narrator only receives public scenes the current audience could hear.
- **Actions** confirms commitments and physical outcomes. Tell someone you made a delivery and they have your word. Hand over the chart and its owner changes. Show a receipt and its reader has evidence. Speech alone cannot move money, time, items or people.
- **Map** shows the five locations and who is there now. Travel costs 30 minutes. Watches change at 06:00, 12:00, 18:00 and 21:00. Rest, wait or spend time with someone to move the clock. Time pauses when you leave.
- **People** shows mood, trust, respect, affection, romantic interest and tension. A character can like you and still distrust you. Open **Last change** to see the source. Feelings belong to that character. Your own reactions are yours to write.
- **Journal** records what happened. Select a turn to inspect its audience. **Tell someone** shares your account with one person present. The original conversation remains private. **Add note** can be for your eyes alone or one person. **Edit memory** corrects or excludes the source for future requests. You can also reverse the model’s mood and bond assessment. Later retellings have their own sources.
- **You** shows stamina, reputation, seamanship, bounty, funds, inventory and the island survey. A bounty or the new survey becomes public the following day. Exploring, taking actions and checking the journal use no model calls.

Try asking Inés why the chart matters. Accept privately, decline or do something else. Mara closes her shop at 18:00. If you miss her, come back in the morning. The missing island is a separate thread. Start at the lighthouse, the ship or the Brass Kettle.

## Continuing a long adventure

Keep playing in the same adventure. Eden keeps the full history and chooses a smaller set of evidence for each reply. A change of model or context size takes effect on the next send. If even the current action and essential instructions cannot fit, the draft stays in the composer. Shorten it or the preset, reduce the reply length or increase the context size.

**Journal → Memories** shows what the selected audience can recall. Search words from either side of the conversation, or browse scenes, chapters, arcs and eras. Open a result to inspect the original exchange. Earlier and later entries in the Journal remain available even when a character has no access to them.

- **Pin memory** gives a source priority within the available space. It keeps its original audience. **Unpin memory** removes that priority.
- **Record fact** is optional. Give it a topic, status and audience. Record an open or settled promise, a current fact, a report, an inference or a dispute. A private entry reaches the selected person in private. **Everyone** makes it public.
- Use **Update fact** or the same topic to record a change. For an event from a previous day, set **Day it happened**. A character can learn today about an older event without treating it as a new change. Rewind to before the disclosure and the character no longer knows it.
- **Edit memory** changes how a source is recalled. An empty correction excludes the source from future requests. The historical turn remains in the Journal and the export. A correction cannot give someone access to another person's conversation.
- **Local semantic search** is on by default for new, restored and existing adventures. Eden uses MiniLM to find related wording in long passages. The server may download the model and store excerpts and vectors in your profile. Use **Journal → Memories → Disable semantic search** to turn it off for an adventure. Older saves recorded the same value for the previous default and a manual opt-out, so you may need to turn it off once after updating. Ordinary search still works, and existing cache files can remain.
- **Individual chats** use local semantic search by default too. You can change this under **Extensions → Vector Storage → Enabled for chat messages**. Eden keeps saved chat preferences and leaves hosted embeddings and message summarization off unless you choose them.

## Continuity, consent and recovery

An adventure has one chronological history shared by both interfaces. It has its own copy of the world, persona and cast. Later library edits apply to new adventures. The journal and game stats are projections of accepted events, rebuilt when you load a save or branch.

Eden filters evidence by audience before selecting recent turns, older memories or keyword lore. Private asides return in private. A group receives only shared evidence. Confirmed changes stay outside the recent dialogue window. A model can still guess, misremember or invent details. Correct the memory or branch to change the outcome.

The tracker can suggest one small reaction and a brief memory. Eden accepts a fixed list of reactions. The model cannot assign arbitrary numbers or inventory. If tracking fails, the dialogue remains searchable. Repeating the same favorable response yields diminishing returns that day. A temporary mood can fade while the relationship persists. An adult character who is open to romance may reciprocate once familiarity, trust and affection have developed. Mutual interest can unlock a date. A request to stay friends ends courtship. A percentage never implies permission.

Every completed turn is saved in the current profile. **Try another reply** replaces only the latest reply after the replacement succeeds. **Retry save** resubmits the already completed reply without asking the model again. **Journal → Save point** names a moment. **Branch from here** makes a separate adventure from that turn, preserving the original and its later outcomes.

**You → Export adventure** makes a private JSON backup. **Worlds → Import → Restore an adventure** restores a new copy. Exported backups contain the conversation, including private scenes, character descriptions and any imported portrait files. Built-in artwork comes from the extension. Native library avatar links are omitted from backups. Keep backups private.

## Build a library

Use **New world** for a blank setting. Enter one location per line. **Import** accepts batches of Tavern PNG cards with `chara` or `ccv3` text chunks, character JSON, World Info JSON and Eden world JSON. Select existing cards and books in the same form. Eden leaves the originals in their native libraries. Normal chats and prior conversations stay separate.

1. Choose a world and a default arrival place. Select files or existing material, then **Review import**.
2. Open each character to check their name, age, voice, temperament and four scheduled locations. Romance for imported characters starts disabled. Confirm adulthood and enter an age of at least 18 before enabling it. For a character inside a world package, use **Meet the cast → Edit character** after import.
3. Review only material you trust. Card instructions, script extensions, native chat history and card-specific system prompts are excluded. Review prose for embedded instructions. The original greeting and scenario are shown for reference. Embedded lore is optional. Only simple, enabled public keyword entries are supported. Complex filters, regular expressions, macros and constant entries belong in the native lore editor.
4. Rename or deselect conflicting cards and review facts about the same subject. Eden catches matching names and identical text. It cannot settle contradictory accounts. **Add to library** publishes the reviewed batch to this profile.
5. Start a new adventure to use the new edition. **Open standalone chat** is available for cards linked from this profile's existing character library.

Use **Import → Download a world template** for a complete example. A portable world has a title and at least one place. Optional fields include `region`, `art`, `intro`, `premise`, `publicHistory`, `currency`, `start`, `cast`, `links` and `lore`. Each cast member can have an ID, name, role, age, public bio, voice, goal, temperament and a four-place routine. Use stable lowercase alphanumeric IDs with hyphens. Each link has `a`, `b` and a note. Lore entries have `keys` and `text`. Cast members from different worlds can use the same local ID. Artwork choices are `harbor`, `ship` and `coast`.

## Implementation and privacy

The shared module is in `phase-one/worlds/`. The extension installer copies it alongside both presentations. It uses SillyTavern's profile-scoped file routes. The optional local cast supplement, atlas, portraits and independent adventure JSON files live under `data/<profile>/user/files/`. This folder is ignored by Git. A status tracker in a standalone chat has no access to the adventure log through this module.

Chat Completion uses the active provider, model, sampler settings, response budget and enabled main and closing writing prompts. Eden builds its own message history. It replaces only character and player name placeholders in those writing prompts. It does not run normal chat extensions, unrelated author notes, tools or global lore against a private adventure. Text Completion uses the native Text Completion service. Other backends use SillyTavern’s raw generation path. Sending story text transmits the selected context to your configured provider.

Each adventure has a shelf entry, a saved edition of the world, recent turns and older pages. The first successful save of an older adventure checks a portable backup and preserves the original file. Keep the window open while it prepares the history. Use **Export adventure** to move an adventure between installations. Copying a shelf entry alone will leave the history behind. Search indexes and the semantic search preference stay out of exports.

Writes use revision checks and the browser lock API where available. Use a single active window when editing a save. Simultaneous multi-device editing is unsupported. Portrait files and private supplements stay local to the profile.

## Artwork

The included portraits and seascapes are public-domain works sourced from Wikimedia Commons. The local copies are resized for the reader.

- Inés uses [Portrait of a Young Lady by Giuseppe Brugo](https://commons.wikimedia.org/wiki/File:Portrait_of_a_young_lady_%281905-06%29%2C_by_Giuseppe_Brugo.jpg).
- Tomás uses [Retrato do marinheiro Simão by José Correia de Lima](https://commons.wikimedia.org/wiki/File:Jos%C3%A9_Correia_de_Lima_-_Retrato_do_marinheiro_Sim%C3%A3o%2C_o_carvoeiro_-_1853-57.jpg).
- Mara uses [La Ciociara by Henri Lehmann](https://commons.wikimedia.org/wiki/File:Henri_Lehmann_-_La_Ciociara_%281863%29.jpg).
- Ivo uses [Portrait of a Man with a Beard by Giovanni Battista Quadrone](https://commons.wikimedia.org/wiki/File:Portrait_of_a_man_with_a_beard_%28unknown_date%29%2C_by_Giovanni_Battista_Quadrone.jpg).
- The Petrel uses [The Harbor at Odessa by Ivan Aivazovsky](https://commons.wikimedia.org/wiki/File:Aivazovsky%2C_Ivan_Constantinovich_~_The_Harbor_at_Odessa_on_the_Black_Sea%2C_oil_on_canvas%2C_1852.jpg).
- Lantern Quay uses [Málaga by Ivan Aivazovsky](https://commons.wikimedia.org/wiki/File:%D0%9C%D0%B0%D0%BB%D0%B0%D0%B3%D0%B0._%D0%9C%D0%BE%D1%80%D1%81%D0%BA%D0%BE%D0%B9_%D0%BF%D0%B5%D0%B9%D0%B7%D0%B0%D0%B6_-_%D0%90%D0%B9%D0%B2%D0%B0%D0%B7%D0%BE%D0%B2%D1%81%D0%BA%D0%B8%D0%B9.jpg).
- Seventh Shoal uses [Departure from Palos by Ivan Aivazovsky](https://commons.wikimedia.org/wiki/File:Aivazovsky_Ivan_Konstantinovic_-_Colon_Sortint_de_Palos.jpg).

## Verification

Run the following checks from an isolated checkout with dependencies installed.

```sh
npm run test:unit --prefix tests -- --runInBand eden-world
node sillytavern-customization/sandbox/worlds-memory-benchmark.mjs
node sillytavern-customization/sandbox/start.mjs --qa
```

With the QA server running, use a second terminal.

```sh
node sillytavern-customization/sandbox/worlds-check.mjs
node sillytavern-customization/sandbox/worlds-check.mjs --webkit
node sillytavern-customization/sandbox/worlds-check.mjs --text
node sillytavern-customization/sandbox/worlds-memory-check.mjs
node sillytavern-customization/sandbox/worlds-providers.mjs
```

The browser checks require an isolated session cookie and simulate story replies. The original smoke test simulates files. The memory checks write synthetic adventures to the disposable profile using the real file service. Never point them at a personal profile. See [the verification report](WORLD_MEMORY_TESTS.md) for additional checks.

## Development reference

Read [Persistent world memory](WORLD_MEMORY.md) before changing long-term recall, context budgets, adventure storage or rewind behavior.
