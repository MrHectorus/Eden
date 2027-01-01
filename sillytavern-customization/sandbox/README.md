# Develop Classic and Gallery separately

Run this once from the main checkout to create two independent Git working folders. It leaves existing branches and edits in place.

```sh
node sillytavern-customization/sandbox/setup.mjs
```

Open each folder as its own project. Run `node sillytavern-customization/sandbox/start.mjs --dev --open` from that folder in a separate terminal. On Windows you can also double-click **Open development.cmd** in its sandbox directory.

| Working folder | Branch | Local app | Interface source inside `sillytavern-customization/phase-one/` |
| --- | --- | --- | --- |
| `.eden-worktrees/classic` | `eden/classic` | [Standard](http://127.0.0.1:18934/) | `classic/` |
| `.eden-worktrees/gallery` | `eden/gallery` | [Gallery](http://127.0.0.1:18935/) | `gallery/` |

Save changes under `phase-one/` and reload the matching tab. Each dev server watches only its own working folder. Each has a separate cookie, sample profile, configuration and extension installation. Stop a server with Ctrl+C. Changes to the server or SillyTavern core outside the extension need a fresh test checkout.

Keep variant-specific scripts and styles in their interface directory. Both use the shared shell, library, chat and settings modules one level up. Work on shared files in either branch without changing the other checkout. Commit each change in its own folder. When ready, review and merge that branch into `main`, test both interfaces, then run `node sillytavern-customization/install.mjs` from the main folder. Shared changes reach the other development folder only when you merge them there. Avoid committing sample profiles.

The main installation runs one interface at a time with the same chats and characters. For a one-time choice, use `#eden=classic`, `#eden=gallery` or `#eden=choose`. The app removes the parameter after reading it.

## Shared preview

[Open the preview](http://127.0.0.1:18932/) while its server is running. It uses a separate local copy of Eden and a sample library.

## Start the preview

On Windows, double-click **Open sandbox.cmd**. On macOS, Linux or Windows, run this command from the repository root. The launcher needs Git, Node.js 20+ and npm.

```sh
node sillytavern-customization/sandbox/start.mjs --open
```

Omit `--open` to leave the browser closed. Stop the server with Ctrl+C. The first run creates a local Git clone in `test-results/eden-top-nav`, installs packages there and creates a preview profile. Later launches keep its conversations and preferences. Run with `--prepare` to refresh the extension in a running preview, then reload the page.

The preview uses six original illustrated characters, three example conversations and the built-in starter content. It starts without an AI connection. The launcher installs both interfaces in the ignored clone and applies a [session cookie patch](session.patch) there. The preview starts in Gallery by default. [Open the chooser](http://127.0.0.1:18932/#eden=choose) to try both.

## Try both layouts

- Choose **Gallery** on Characters for one large portrait with the description and actions alongside it. Select a thumbnail, swipe the large portrait or use the arrows. With a thumbnail focused, use ←, →, Home or End. Tap or click the large portrait for details.
- Choose **Cards** to compare the original grid under the same top bar. The layouts share search, filters, sorting and favourites. The preview remembers the last layout.
- Open **Chats** or press `§` to search saved conversations. Try **New Chat**, the palette, or the gear from any page. **All settings** opens the settings sections below the top bar.
- On narrow screens the landscape and grid icons select Gallery and Cards. The navigation moves to a second row.

## Design references

The header keeps Eden's existing logo, theme colours, Chivo controls, Special Gothic Expanded One headings and Source Serif 4 prose. [Wand's library](https://wand.com/games), [Character.AI's Recents](https://support.character.ai/hc/en-us/articles/33030388701211-Community-Update-January-2025) and [21st.dev's navigation example](https://21st.dev/@originui/components/navigation-menu-4) informed the short list of destinations and searchable Chats menu.

The single portrait and thumbnail strip draw on [21st.dev's gallery](https://21st.dev/@shadcnblockscom/components/gallery6), the [Waka Waka catalogue study on Awwwards](https://assets.awwwards.com/awards/gallery/2020/09/live-presentation-jonas-bruno.pdf#page=10) and [portrait layouts on Dribbble](https://dribbble.com/shots/26748503-Lucas-Maciel-Studio-Fashion-Photography-Portfolio). The gallery uses Eden's existing character actions, fonts and settings.

## Interface wording

| Location | Wording |
| --- | --- |
| Startup | Choose your interface · Standard · Sidebar and character cards · Gallery · Top bar and portrait gallery · Remember my choice on this device · Cancel |
| Preferences | Standard · Gallery · Current interface · Preview layouts · On startup · Ask every time |
| Switching | Wait for the current response or save to finish. · Finish editing or clear the draft before switching interfaces. · Settings could not be saved. Try switching again. |
| Recovery | Could not open this interface. Try the other one or reload Eden. · Could not save the startup preference on this device. |
| Brand and navigation | Eden · Open home screen · Application navigation · Characters · Worlds · Personas · Chats |
| Header actions | New Chat · New conversation · Settings · Back to conversation |
| Chats menu | Conversations · Recent chats |
| Settings menu | All settings |
| Library | Gallery · Cards · Favourites |
| Gallery controls | Previous character · Next character · 01 / 07 · Elara, 1 of 7 |

The gallery position and spoken name change with the selected character and filtered total. Buttons for opening conversations, adding characters and managing favourites reuse the existing character controls.

## Check the sandbox

The [Worlds guide](../phase-one/WORLDS.md) covers the separate adventure checks. After starting the QA profile below, run `node sillytavern-customization/sandbox/worlds-check.mjs` to test a save across Gallery and Standard. Add `--webkit` to test WebKit. Replies and saves for this check are simulated in the browser.

Start a separate profile on port 18933 with `node sillytavern-customization/sandbox/start.mjs --qa`. Use a second terminal at the repository root for the following checks.

```sh
npm ci --prefix tests
cd tests
npx playwright install chromium webkit
cd ..
node sillytavern-customization/sandbox/check.mjs
node sillytavern-customization/sandbox/check.mjs --webkit
```

The check uses the sample library to exercise gallery navigation, switching layouts, search, Settings, recent chats and the route back to Characters at three screen widths. It always targets the QA profile on port 18933. To use an existing compatible browser binary, set `EDEN_BROWSER_PATH` to its path. Stop the QA server with Ctrl+C after testing.
