# Eden Navigation

Eden Navigation adds Home and the Conversation First shell to the local Eden checkout. It uses the existing character cards, chats, groups and World Info files.

## Choosing an interface

**Standard** uses the sidebar and card grid described below. **Gallery** uses a top bar, a Chats menu and a large portrait with a thumbnail strip. Choose **Cards** inside Gallery for the grid with the top bar.

By default, Eden asks at startup. **Remember my choice on this device** saves the choice for this account in this browser. Select **Standard** or **Gallery** at the top of **Settings → Preferences**. A remembered choice follows the switch. Under **Interface**, use **Preview layouts** to compare the screens or **On startup** to set a default. Switching reloads the page. Finish your draft and let replies finish first. Open `#eden=choose` to bring back the chooser once.

Both interfaces share chats, characters, provider settings and general preferences. Each keeps its own Eden theme, background, star gradient and device layout. Standard retains existing appearance settings. For isolated development, use the [worktree guide](../sandbox/README.md).

## Characters and chats

- **New conversation** opens a searchable character picker. Select a portrait there to start a fresh chat.
- **Characters** on Home shows up to eight portraits per page in two rows, with fewer columns on smaller screens. Scroll over the cards, swipe sideways or use the arrows to turn pages. The counter below the cards shows your position when there is more than one page.
- Each portrait shows **Chats**, **Messages** and **Last chat**. Select it to see character details. Hover over a portrait, focus it with the keyboard or tap its chevron to reveal **Start chat** or **Resume chat**.
- In a chat, select an avatar to open a floating portrait. Drag the image to move it and the lower-left handle to resize it. Click the handle to reset the size. With the portrait focused, use the arrow keys to move it and `+` or `−` to resize it. Select **×** or the avatar again to close it. Moving UI keeps its own portrait controls.
- Character replies appear gradually, including when a provider returns the entire reply at once. Click the text to show the rest immediately. **Settings → Preferences → Auto-scroll Chat** follows new text until you scroll up. Scroll to the bottom to resume.
- Search by name, tag or linked world. Use the star to change favourites and the three-dot menu to edit, duplicate, export or delete a card.
- Select the plus in any empty slot to create or import a character. These slots appear on the last page when no search or filter is active.
- **Worlds** opens [adventures and the world importer](WORLDS.md). Choose **One Piece → New adventure** to start at Lantern Quay. Under **Lorebooks**, select a book to edit it or its character count to see the linked portraits.
- **Personas** opens from the sidebar or the Home card. Search saved personas by name. **Manage personas** and **Settings → Personas** open the native editor.
- **Settings** at the bottom of the sidebar opens full-screen Preferences. Use the same sidebar to switch between Preferences, Application settings, Extensions, API connections, Response settings and Response formatting. In Application settings and Response formatting, select a section to see its controls or **All** to see every section. Searching in Application settings shows matches across all sections. Media and backgrounds and Library still open their existing tools. Select **Back to Eden** to return to the previous screen.

## Layout and appearance

- **Mobile** opens the drawer with the top-left button or a swipe from just inside the left edge. The far-left strip stays available for system gestures. Swipe left, tap outside, or use the close button to dismiss the drawer.
- **Desktop** opens the sidebar at 1100 px and wider. The sidebar lists conversations by date. Home opens directly on Characters. The palette beside Create Character opens **Pick design**. Use the sidebar button to collapse navigation. On Home, click or drag the left edge to reopen it. Narrow desktop windows and the native Moving UI and Waifu modes use a dismissible navigation modal.
- **Layout on this device:** Automatic uses mobile at widths up to 760 px, and up to 1024 px for coarse primary pointers. The manual choice stays local to the browser or installed web app.
- **Home and keyboard:** Click the Eden logo or press `H` with the sidebar open to return to Home. Press `§` to toggle the sidebar. Both shortcuts pause while you type in a field.
- **Background** in Preferences or the palette menu offers **Animated** (default), **Pixel stars**, **Gradient** and **Flat colour**. Turn off **Gradient behind stars** in either place to keep the stars over a plain background or chat wallpaper. Both choices follow your profile across Home, Worlds, Settings and chats.
- **Animation is on by default**, even when the device requests reduced motion. Enable **Settings → Preferences → Reduce motion** to pause the stars, show replies as they arrive and disable sidebar and panel transitions.
- **Sidebar width:** Drag the sidebar's right edge to resize it. It fades as it narrows and collapses at 60% of its default width. Pull the left edge handle to reopen it. The desktop sidebar starts at 244 px and expands up to 15% wider. Releasing up to 20% below the default snaps back to 244 px. The focused handle supports arrow keys, Home, End, and Enter.
- **Conversation history** beside Conversations groups saved chats by character or group. Expand a row to open, rename, export or delete a chat. Search expands matching rows. **New Chat** starts a chat with the active character or group, or with the Assistant when none is selected. **Import Chat** and **Backups** let you choose a destination. Click outside the popup or press Escape to close it. **Settings → Conversation history** keeps the date-based search and the original **Manage chat files** shortcut.

## Maintenance

- Follow the [installation steps](../../README.md#2-enable-eden-navigation) to copy the runtime files into `data/default-user/extensions/phase-one-navigation/`. Copy the manifest last. Run `smoke.js` and `release-check.js` against an isolated checkout after an upstream upgrade.
- **Rollback:** Disable **Eden Navigation** in the Extensions manager and reload. For a one-load recovery, open the root URL with `#st-shell-stock` and reload.

Physical iPhone/Safari standalone, iOS keyboard animation, and device haptics need a device check. Browser/device vibration API support is optional; the drawer never depends on it.
