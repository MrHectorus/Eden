# Eden Navigation

Eden Navigation adds Home and the Conversation First shell to the local Eden checkout. It uses the existing character cards, chats, groups and World Info files.

- **Characters** opens a conversation from a portrait. Scroll the row to browse, or use the arrows when more cards are available. The final **Add Character** slot opens **Create Character** and **Import Character**. Search by name, tag or linked world. Use the star to change favourites and the three-dot menu to edit, duplicate, export or delete a card.
- **Worlds** lists World Info files. Select a world to edit it or its character count to see the linked portraits. Lorebooks opens the editor directly.
- **Settings** at the bottom of the sidebar opens full-screen Preferences. Use the same sidebar to switch between Preferences, Application settings, Extensions, API connections, Response settings and Response formatting. Application settings and Response formatting have shortcuts to each section. Media and backgrounds and Library still open their existing tools. Select **Back to Eden** to return to the previous screen.

- **Mobile:** open the button at top left or swipe right from just inside the left edge; the far-left strip remains available for system gestures. Swipe left on the drawer, tap outside, or use its close button to dismiss it.
- **Desktop** opens the sidebar at 1100 px and wider. The sidebar lists conversations by date. The header includes Temporary Chat on Home and a theme selector. Use the sidebar button to collapse navigation. Narrow desktop windows and the native Moving UI and Waifu modes use a dismissible navigation modal.
- **Layout on this device:** Automatic uses mobile at widths up to 760 px, and up to 1024 px for coarse primary pointers. The manual choice stays local to the browser or installed web app.
- **Home and keyboard:** Use the Eden logo to return to the welcome screen. Press `§` outside editing fields to toggle the sidebar.
- **Motion:** Full animations are enabled by default. Turn on **Reduce motion** in **Application settings** to disable sidebar and panel transitions. Eden saves this choice with the user settings.
- **Sidebar width:** Drag the sidebar's right edge to resize it. It fades as it narrows and collapses at 60% of its default width. Pull the left edge handle to reopen it. The desktop sidebar starts at 244 px and expands up to 15% wider. Releasing up to 20% below the default snaps back to 244 px. The focused handle supports arrow keys, Home, End, and Enter.
- **Conversation history** beside Conversations opens a popup over the current screen. It shows the chat manager for an active character or group and searches all saved chats from Home or Worlds. Use **New Chat**, **Import Chat**, and **Backups** in either view. From Home or Worlds, New Chat starts an Assistant chat, and importing or restoring asks for a destination. Click outside the popup or press Escape to close it. Use **Settings → Conversation history** to search across all chats at any time.
- **Maintenance** requires `index.js`, `home.js`, `settings.js`, `settings.css`, `themes.js`, `pixel-stars.js`, `style.css`, `worlds-banner.webp`, `worlds.svg`, `persona.svg`, `book.svg`, `lib/` and `manifest.json` in `data/default-user/extensions/phase-one-navigation/`. Copy the manifest last. Run `smoke.js` and `release-check.js` against an isolated checkout after an upstream upgrade.
- **Rollback:** Disable **Eden Navigation** in the Extensions manager and reload. For a one-load recovery, open the root URL with `#st-shell-stock` and reload.

Physical iPhone/Safari standalone, iOS keyboard animation, and device haptics need a device check. Browser/device vibration API support is optional; the drawer never depends on it.
