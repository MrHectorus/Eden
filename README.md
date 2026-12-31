<div align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="sillytavern-customization/readme/eden-garden.png">
    <img src="sillytavern-customization/readme/eden-garden.gif" alt="Eden’s golden apple waves, winks, and jumps in a moonlit garden" width="900">
  </picture>
  <h1>Eden</h1>
  <p><strong>Pick a character. Step back into their world.</strong></p>
  <p>Eden is a self-hosted AI chat interface built on <a href="https://github.com/SillyTavern/SillyTavern">SillyTavern</a>.</p>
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

## Inside Eden

| Area | What you can do |
| --- | --- |
| 🌿 **Home** | Browse portraits, filter by tag or world, and manage character cards. Select a world’s character count to see its linked portraits. |
| 💬 **Conversations** | Choose **New conversation** to pick a character, or search saved chats for a line you remember. Resize the sidebar on desktop or swipe it open on mobile. |
| 🎨 **Appearance** | Pair a forest, light, or navy theme with drifting light trails, a gradient, or a flat colour. Change both from the palette menu. |
| ⚙️ **Settings** | Switch between model connections, response formatting, and extensions in one full-screen view. Select **Back to Eden** to return to your chat. |

Eden uses SillyTavern’s model providers, character card formats, World Info, macros, and extensions. The [navigation guide](sillytavern-customization/phase-one/README.md) covers keyboard shortcuts, mobile gestures, and chat backups.

## Quick start

### 1. Start the server

Install [Node.js 20 or newer](https://nodejs.org/) and [Git](https://git-scm.com/), then run these commands in a terminal.

```sh
git clone https://github.com/MrHectorus/Eden.git
cd Eden
npm ci
npm start
```

Open [127.0.0.1:8000](http://127.0.0.1:8000). On first launch, Eden creates the default user folder. For later launches, use `npm start`, `Start.bat` on Windows, or `./start.sh` on Linux and macOS.

### 2. Enable Eden Navigation

The bundled extension includes **Standard** with sidebar navigation and **Gallery** with a top bar and portrait browser. Run this command from the Eden folder on Windows, Linux or macOS to install or update both interfaces for the default profile.

```sh
node sillytavern-customization/install.mjs
```

Choose an interface on startup. Switch at the top of **Settings → Preferences** or set a default under **Interface**. Both interfaces open the same library. See [Develop Classic and Gallery separately](sillytavern-customization/sandbox/README.md) to work on each with its own Git branch and sample profile.

Reload the page to open Eden. To try the optional **Eden Bloom v3** theme, import [the theme file](sillytavern-customization/Eden-Bloom-v3.json) under **UI Theme**.

<details>
<summary>How do I get back to the original interface?</summary>

Append `#st-shell-stock` to the URL and reload for one visit. To keep the original interface, disable **Eden Navigation** in the Extensions manager.

</details>

> [!IMPORTANT]
> Keep `data/`, `config.yaml`, and `secrets.json` out of Git. They can contain private chats, character cards, World Info, and API keys.

## Upstream attribution

Eden is an independent derivative of [SillyTavern](https://github.com/SillyTavern/SillyTavern), maintained without affiliation or endorsement by the SillyTavern team. The project preserves the full upstream history, copyright notices, and license. All commits through [`591f1ebe6`](https://github.com/SillyTavern/SillyTavern/commit/591f1ebe6) belong to SillyTavern and its contributors. See the [SillyTavern documentation](https://docs.sillytavern.app/) for the underlying chat features.

### Credits

- **CoreSpin Loader** (`public/css/loader.css`): adapted from `@kumail_ali_r`.
- **Background Pixel Stars** (`sillytavern-customization/phase-one/pixel-stars.js`): adapted from `@uicapsule` on 21st.dev.
- **Home controls** use [Lucide icons](sillytavern-customization/phase-one/lucide-LICENSE.txt). [Shiny Borders Button](https://21st.dev/@muhammad-binsalman/components/shiny-borders-button) and [Border Beam Search](https://21st.dev/@larsen66/components/border-beam-search) inspired the layout.
- **Chivo, Special Gothic Expanded One and Source Serif 4** are bundled with their [font licenses](sillytavern-customization/phase-one/fonts/).
- [Animated Shader Background](https://21st.dev/@minhxthanh/components/animated-shader-background) by `@minhxthanh` inspired Eden's drifting light trails.
- **GSAP** (`sillytavern-customization/phase-one/lib/gsap/`): GreenSock Animation Platform, included under the [GSAP Standard "no charge" license](https://gsap.com/standard-license).

## License

Eden is distributed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**, preserving the license of upstream SillyTavern. See [`LICENSE`](LICENSE) for the full license text.

*Modification notice (AGPL-3.0 Section 5(a)):* This work is a modified version of SillyTavern, modified by the Eden repository maintainer starting December 29, 2026.

## Star history

<p align="center"><a href="https://github.com/MrHectorus/Eden">Star Eden on GitHub</a> · <a href="https://www.star-history.com/?repos=MrHectorus%2FEden&amp;type=date">Explore the interactive chart</a></p>

<p align="center">
  <a href="https://www.star-history.com/?repos=MrHectorus%2FEden&amp;type=date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=MrHectorus/Eden&amp;type=date&amp;theme=dark">
      <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=MrHectorus/Eden&amp;type=date">
      <img src="https://api.star-history.com/chart?repos=MrHectorus/Eden&amp;type=date" alt="Eden's GitHub star history over time" width="760">
    </picture>
  </a>
</p>
