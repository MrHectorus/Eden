<div align="center">
  <img src="sillytavern-customization/readme/eden-garden.png" alt="A golden pixel-art apple waves from a moonlit garden" width="900">
  <h1>Eden</h1>
  <p><strong>A home for your characters, worlds, and AI conversations.</strong></p>
  <p>An independent, self-hosted frontend built on <a href="https://github.com/SillyTavern/SillyTavern">SillyTavern</a>.</p>
  <p>
    <a href="https://github.com/MrHectorus/Eden/stargazers"><img src="https://img.shields.io/github/stars/MrHectorus/Eden?style=flat-square&amp;logo=github&amp;label=stars&amp;color=946411" alt="GitHub stars"></a>
    <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-20%2B-32664e?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 20 or newer"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-32664e?style=flat-square" alt="AGPL 3.0 license"></a>
  </p>
  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="sillytavern-customization/phase-one/README.md">Eden Navigation guide</a> ·
    <a href="#star-history">Star history</a> ·
    <a href="https://github.com/MrHectorus/Eden/issues">Issues</a>
  </p>
</div>

## What Eden adds

- **🌿 Character and world gallery.** Browse portraits, find characters by tag or world, and create, import, edit, or export cards from Home. Jump to Worlds, Personas, and Lorebooks from the same sidebar.
- **💬 Conversation-first navigation.** Resize the desktop sidebar or swipe to open it on mobile. Browse saved chats by date, search across conversations, and open the chat manager for imports and backups.
- **⚙️ Full-screen settings.** Switch between Preferences, Extensions, API connections, response controls, formatting, and application settings from one screen.
- **🎨 Eden themes.** Choose the forest-green Standard, light Optimizely, or navy Preset palette. Eden Bloom v3 is included as a separate SillyTavern UI theme.

Eden uses SillyTavern's provider integrations, character card formats, World Info, macros, and extension ecosystem. To return to the stock interface for one load, append `#st-shell-stock` to the URL and reload. For a lasting change, disable **Eden Navigation** in the Extensions manager.

## Quick start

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

1. Copy the extension runtime files (`index.js`, `home.js`, `settings.js`, `settings.css`, `themes.js`, `pixel-stars.js`, `style.css`, `worlds-banner.webp`, `worlds.svg`, `persona.svg`, `book.svg`, `lib/`, and finally `manifest.json`) into `data/default-user/extensions/phase-one-navigation/`.
   - **Linux / macOS:**
     ```sh
     mkdir -p data/default-user/extensions/phase-one-navigation
     cp -R sillytavern-customization/phase-one/{index.js,home.js,settings.js,settings.css,themes.js,pixel-stars.js,style.css,worlds-banner.webp,worlds.svg,persona.svg,book.svg,lib} data/default-user/extensions/phase-one-navigation/
     cp sillytavern-customization/phase-one/manifest.json data/default-user/extensions/phase-one-navigation/
     ```
   - **Windows (PowerShell):**
     ```powershell
     New-Item -ItemType Directory -Force data/default-user/extensions/phase-one-navigation | Out-Null
     Copy-Item -Recurse -Force sillytavern-customization/phase-one/index.js, sillytavern-customization/phase-one/home.js, sillytavern-customization/phase-one/settings.js, sillytavern-customization/phase-one/settings.css, sillytavern-customization/phase-one/themes.js, sillytavern-customization/phase-one/pixel-stars.js, sillytavern-customization/phase-one/style.css, sillytavern-customization/phase-one/worlds-banner.webp, sillytavern-customization/phase-one/worlds.svg, sillytavern-customization/phase-one/persona.svg, sillytavern-customization/phase-one/book.svg, sillytavern-customization/phase-one/lib data/default-user/extensions/phase-one-navigation/
     Copy-Item -Force sillytavern-customization/phase-one/manifest.json data/default-user/extensions/phase-one-navigation/
     ```
2. *(Optional)* Copy `sillytavern-customization/Eden-Bloom-v3.json` into `data/default-user/themes/` (or import it from **UI Theme** settings) and select **Eden Bloom v3**.
3. Reload Eden in your browser.

For extension details, keyboard shortcuts, and regression checks, see [`sillytavern-customization/phase-one/README.md`](sillytavern-customization/phase-one/README.md).

> **Local data privacy:** User chats, characters, World Info, API keys (`secrets.json`), and `config.yaml` live under your local `data/` directory and root config and are excluded from Git via `.gitignore`. Never commit `data/`, `config.yaml`, or `secrets.json`.

## Upstream attribution

Eden is built directly on top of **SillyTavern**:

- **Upstream repository:** <https://github.com/SillyTavern/SillyTavern>
- **Upstream documentation:** <https://docs.sillytavern.app/>

Eden is maintained independently of the SillyTavern team and has no affiliation or endorsement. The full upstream Git history, copyright notices, and `LICENSE` file are preserved. Commits up through [SillyTavern `591f1ebe6`](https://github.com/SillyTavern/SillyTavern/commit/591f1ebe6) are the work of the SillyTavern project and its contributors.

### Additional Third-Party Attributions (Eden Customizations)

- **CoreSpin Loader** (`public/css/loader.css`): adapted from `@kumail_ali_r`.
- **Background Pixel Stars** (`sillytavern-customization/phase-one/pixel-stars.js`): adapted from `@uicapsule` on 21st.dev.
- **GSAP** (`sillytavern-customization/phase-one/lib/gsap/`): GreenSock Animation Platform, included under the [GSAP Standard "no charge" license](https://gsap.com/standard-license).

## License

Eden is distributed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**, preserving the license of upstream SillyTavern. See [`LICENSE`](LICENSE) for the full license text.

*Modification notice (AGPL-3.0 Section 5(a)):* This work is a modified version of SillyTavern, modified by the Eden repository maintainer starting December 29, 2026.

## Star history

<p align="center">
  <img src="sillytavern-customization/readme/eden-apple-expressions.png" alt="Eden's golden apple mascot looking sleepy, curious, and excited" width="660">
</p>

If Eden earns a place in your setup, [give the repo a star](https://github.com/MrHectorus/Eden). The chart updates as Eden gains stars.

<p align="center">
  <a href="https://www.star-history.com/?repos=MrHectorus%2FEden&amp;type=date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=MrHectorus/Eden&amp;type=date&amp;theme=dark">
      <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=MrHectorus/Eden&amp;type=date">
      <img src="https://api.star-history.com/chart?repos=MrHectorus/Eden&amp;type=date" alt="Eden's GitHub star history over time" width="760">
    </picture>
  </a>
</p>

[Open the interactive Star History chart](https://www.star-history.com/?repos=MrHectorus%2FEden&type=date).
