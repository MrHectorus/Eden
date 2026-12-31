# Eden Home

## Interface wording

| Location | Labels and messages |
| --- | --- |
| Gallery | Characters · Import Character · Create Character · Pick design · Search characters · Favourites |
| Filters | Filter by tag or world · All filters · Tags · Worlds · Sort characters · Recent · Name · Newest |
| Gallery controls | Previous characters · Next characters · {page} / {pages} · Page {page} of {pages} · Add Character |
| Portrait activity | Chats · Messages · Last chat · Today · Never · Undated |
| Empty gallery | No characters yet. · No matching characters. · Clear filters |
| Portrait | View details for {name} · Show card actions · Open chat · Start chat · Resume chat · Open conversation with {name} · Close |
| Portrait controls | Previous image · Next image · Add to favourites · Remove from favourites · Add {name} to favourites · Remove {name} from favourites |
| Character menu | Character actions · Character actions for {name} · Edit · Duplicate · Export · PNG · JSON · Delete · Delete the character? |
| Shortcuts | Worlds · Explore worlds · Personas · Lorebooks |
| World library | Back to Home · Create world · Search worlds · Characters ({count}) · Show more worlds · No worlds yet. · No matching worlds. |
| Persona library | Back to Home · Manage personas · Search personas · No personas yet. · No matching personas. |
| Navigation | Home · Worlds · Personas · Conversations · New conversation · Search conversations · Settings |
| History | Saved conversations · Search saved conversations · Today · Yesterday · Undated · Conversation · No messages yet · Show more conversations · Manage chat files |
| History popup | 1 chat · {count} chats · Rename chat file · Export JSONL chat file · Download chat as plain text document · Delete chat file |
| History status | Loading conversations… · No matching conversations. · No saved conversations yet. · Could not load conversations. · Try again |
| Settings | Application settings · Model configuration · Extensions · Media and backgrounds · Character manager · Personas · Lorebooks · Conversation history · Original start page · Temporary Chat |
| Device | Layout on this device · Automatic · Mobile · Desktop |
| Errors | Could not complete the action. · Wait for the current response or save to finish. · Could not open this conversation. Check that its character or group is available. |

## Regression checks

Use an isolated checkout with disposable data. Keep the existing chat controls and the stock character editor available throughout the checks.

On Home, check that Characters starts at the top and the palette sits beside Create Character. Open Pick design with Enter and close it with Escape. Check that the search field stays still during focus and typing. Confirm the normal header returns in a chat and the character editor. On desktop, collapse the sidebar and reopen it from the left edge with a click, a drag and the keyboard.

1. Check Home with zero, four, eight, nine and several hundred characters. On a wide screen, four portraits should leave four faint Add Character slots below them. Check both actions on each slot. Eight portraits should fill two rows without a next page. With nine, check the page counter, arrows, wheel and touch swipe. Try Reduce motion. Search by name and tag and combine a world filter with favourites. Check that empty slots disappear while filtering and return after clearing the filters.
2. Create and import a card. Toggle its star, duplicate it, export PNG and JSON, cancel deletion, then confirm deletion of the disposable copy. Verify that Home returns after deletion.
3. Open portrait details with a click, a tap and the keyboard. Check Close and Escape, then open a chat from the dialog and directly from a card. Check saved solo and group conversations and temporary chats. Confirm the composer reappears in chat and stays hidden with the assistant message on Home. Verify the logo and Home both return to the gallery.
4. Hold the pointer near the lower edge of Worlds. Check that the landscape zooms once, the button stays still and Reduce motion skips the zoom. Open Worlds, select the count of linked characters, then check the world filter. Open a world in the editor and try both shortcut cards.
5. Test the drawer on a phone viewport, including swipe dismissal, search and scrolling. On desktop check §, the width cap, snap, collapse and drag recovery. Run the sidebar motion check with OS reduced motion emulated and Eden's Reduce motion off.
6. Open Settings and check Character manager, Original start page and configuration tools.
