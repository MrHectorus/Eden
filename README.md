# Eden

Eden is an independent, self-hosted LLM frontend derived from [SillyTavern](https://github.com/SillyTavern/SillyTavern). It preserves SillyTavern's backend, provider integrations, character card formats, World Info, macros, and extension ecosystem while adding a conversation-first navigation shell, a character and world Home gallery, custom themes, and Eden branding.

> **Independent derivative notice:** Eden is an independent project based on SillyTavern. It is **not** affiliated with, maintained by, or endorsed by the SillyTavern team. All upstream commits, features, and contributor history inherited in this repository belong to SillyTavern and its contributors, not to Eden.

## Screenshots

*All screenshots below use synthetic, disposable demo characters and sample conversations.*

### Desktop — Home Gallery
![Eden desktop Home gallery with docked sidebar and synthetic demo characters](docs/screenshots/eden-home-desktop.png)

### Desktop — Conversation View
![Eden desktop conversation view with docked sidebar and sample dialogue](docs/screenshots/eden-chat-desktop.png)

### Mobile — Navigation Drawer
![Eden mobile navigation drawer open over a sample conversation](docs/screenshots/eden-mobile-drawer.png)

## What Eden Changes

Compared with upstream SillyTavern (branched from commit `591f1ebe6` / v1.20.x), Eden's modifications are focused on navigation and visual presentation:

- **Eden Navigation shell & Home gallery (`sillytavern-customization/phase-one/`)**
  - **Home screen:** A character portrait gallery with search, favourites, tag/world filtering, sorting, quick create/import actions, and a character action menu (edit, duplicate, export PNG/JSON, delete), paired with **Worlds**, **Personas**, and **Lorebooks** shortcuts.
  - **Conversation-first desktop & mobile navigation:** A collapsible, drag-resizable docked sidebar on wide desktop screens (≥1100 px, `§` toggle shortcut, modal fallback on narrower windows and Moving UI/Waifu modes) and a swipeable, safe-area-aware navigation drawer on mobile with per-device layout selection (`Automatic`, `Mobile`, `Desktop`).
  - **History & search:** Date-grouped saved conversation history and global conversation search backed by SillyTavern's existing chat endpoints.
  - **Safe recovery:** Disable **Eden Navigation** in the Extensions manager or append `#st-shell-stock` to the URL and reload for a one-load return to the stock UI.
- **Themes & visual styling**
  - Built-in Eden shell themes (**Standard** dark forest palette and **Optimizely** light palette) defined in `sillytavern-customization/phase-one/themes.js`.
  - Bundled **Eden Bloom v3** SillyTavern UI theme (`sillytavern-customization/Eden-Bloom-v3.json`) alongside stock theme presets (`sillytavern-customization/stock-themes/`).
  - Custom startup splash screen with an animated Eden CoreSpin loader (`public/css/loader.css`, `public/index.html`, `public/script.js`).
- **Branding & presentation updates**
  - Shared `APP_NAME` branding (`public/scripts/branding.js`) applied to browser titles, PWA manifest (`public/manifest.json`), login page, server startup messages, Basic Auth realm, Electron window title/icon, favicons/app icons, and default Assistant thumbnail fallback (`src/endpoints/thumbnails.js`).

## Installation

### Prerequisites

- [Node.js](https://nodejs.org/) **20 or newer**
- [Git](https://git-scm.com/)

### 1. Clone and run Eden

```sh
git clone https://github.com/MrHectorus/Eden.git
cd Eden
npm ci
npm start
```

You can also use the included platform launchers (`Start.bat` on Windows or `./start.sh` on Linux/macOS). By default, Eden listens on `http://127.0.0.1:8000`.

### 2. Install the bundled Eden Navigation extension and theme

The Eden Navigation shell is packaged under `sillytavern-customization/phase-one/` so it remains modular and reversible. After starting Eden once (which creates `data/default-user/`):

1. Copy the extension runtime files (`index.js`, `home.js`, `themes.js`, `pixel-stars.js`, `style.css`, `worlds.svg`, `persona.svg`, `book.svg`, `lib/`, and finally `manifest.json`) into `data/default-user/extensions/phase-one-navigation/`.
   - **Linux / macOS:**
     ```sh
     mkdir -p data/default-user/extensions/phase-one-navigation
     cp -R sillytavern-customization/phase-one/{index.js,home.js,themes.js,pixel-stars.js,style.css,worlds.svg,persona.svg,book.svg,lib} data/default-user/extensions/phase-one-navigation/
     cp sillytavern-customization/phase-one/manifest.json data/default-user/extensions/phase-one-navigation/
     ```
   - **Windows (PowerShell):**
     ```powershell
     New-Item -ItemType Directory -Force data/default-user/extensions/phase-one-navigation | Out-Null
     Copy-Item -Recurse -Force sillytavern-customization/phase-one/index.js, sillytavern-customization/phase-one/home.js, sillytavern-customization/phase-one/themes.js, sillytavern-customization/phase-one/pixel-stars.js, sillytavern-customization/phase-one/style.css, sillytavern-customization/phase-one/worlds.svg, sillytavern-customization/phase-one/persona.svg, sillytavern-customization/phase-one/book.svg, sillytavern-customization/phase-one/lib data/default-user/extensions/phase-one-navigation/
     Copy-Item -Force sillytavern-customization/phase-one/manifest.json data/default-user/extensions/phase-one-navigation/
     ```
2. *(Optional)* Copy `sillytavern-customization/Eden-Bloom-v3.json` into `data/default-user/themes/` (or import it from **UI Theme** settings) and select **Eden Bloom v3**.
3. Reload Eden in your browser.

For extension details, keyboard shortcuts, and regression checks, see [`sillytavern-customization/phase-one/README.md`](sillytavern-customization/phase-one/README.md).

> **Local data privacy:** User chats, characters, World Info, API keys (`secrets.json`), and `config.yaml` live under your local `data/` directory and root config and are excluded from Git via `.gitignore`. Never commit `data/`, `config.yaml`, or `secrets.json`.

## Upstream Attribution & History

Eden is built directly on top of **SillyTavern**:

- **Upstream repository:** <https://github.com/SillyTavern/SillyTavern>
- **Upstream documentation:** <https://docs.sillytavern.app/>
- **Archived original README:** [`README.upstream.md`](README.upstream.md)

The full upstream Git commit history, copyright notices, and `LICENSE` file have been preserved intact. All commits and contributors in the Git log up through upstream commit `591f1ebe6` are the work of the SillyTavern project and its contributors, not Eden.

### Additional Third-Party Attributions (Eden Customizations)

- **CoreSpin Loader** (`public/css/loader.css`): adapted from `@kumail_ali_r`.
- **Background Pixel Stars** (`sillytavern-customization/phase-one/pixel-stars.js`): adapted from `@uicapsule` on 21st.dev.
- **GSAP** (`sillytavern-customization/phase-one/lib/gsap/`): GreenSock Animation Platform, included under the [GSAP Standard "no charge" license](https://gsap.com/standard-license).

## License

Eden is distributed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**, preserving the license of upstream SillyTavern. See [`LICENSE`](LICENSE) for the full license text.

*Modification notice (AGPL-3.0 Section 5(a)):* This work is a modified version of SillyTavern, modified by the Eden repository maintainer starting December 29, 2026.
