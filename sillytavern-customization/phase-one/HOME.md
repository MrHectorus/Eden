# Eden Home

## Interface wording

| Location | Labels and messages |
| --- | --- |
| Gallery | Characters · Import Character · Create Character · Pick design · Search characters · Favourites |
| Filters | Filter by tag or world · All filters · Tags · Worlds · Sort characters · Recent · Name · Newest |
| Gallery controls | Previous characters · Next characters · Add Character |
| Empty gallery | No characters yet. · No matching characters. · Clear filters |
| Portrait | Open conversation · Open conversation with {name} · Add to favourites · Remove from favourites · Add {name} to favourites · Remove {name} from favourites |
| Character menu | Character actions · Character actions for {name} · Edit · Duplicate · Export · PNG · JSON · Delete · Delete the character? |
| Shortcuts | Worlds · Explore worlds · Personas · Lorebooks |
| World library | Back to Home · Create world · Search worlds · Characters ({count}) · Show more worlds · No worlds yet. · No matching worlds. |
| Persona library | Back to Home · Manage personas · Search personas · No personas yet. · No matching personas. |
| Navigation | Home · Worlds · Personas · Conversations · New conversation · Search conversations · Settings |
| History | Saved conversations · Search saved conversations · Today · Yesterday · Undated · Conversation · No messages yet · Show more conversations · Manage chat files |
| History status | Loading conversations… · No matching conversations. · No saved conversations yet. · Could not load conversations. · Try again |
| Settings | Application settings · Model configuration · Extensions · Media and backgrounds · Character manager · Personas · Lorebooks · Conversation history · Original start page · Temporary Chat |
| Device | Layout on this device · Automatic · Mobile · Desktop |
| Errors | Could not complete the action. · Wait for the current response or save to finish. · Could not open this conversation. Check that its character or group is available. |

## Regression checks

Use an isolated checkout with disposable data. Keep the existing chat controls and the stock character editor available throughout the checks.

On Home, check that Characters starts at the top and the palette sits beside Create Character. Open Pick design with Enter and close it with Escape. Check that the search field stays still during focus and typing. Confirm the normal header returns in a chat and the character editor. On desktop, collapse the sidebar and reopen it from the left edge with a click, a drag and the keyboard.

1. Check Home with zero characters, one character, and several hundred characters. Confirm the composer and assistant message are hidden. Search by name and tag, combine a world filter with favourites, then clear the filters. Check the horizontal arrows and touch swiping. Open the final Add Character slot and check both actions.
2. Create and import a card. Toggle its star, duplicate it, export PNG and JSON, cancel deletion, then confirm deletion of the disposable copy. Verify that Home returns after deletion.
3. Open a portrait and a saved solo and group conversation. Confirm the correct chat opens, the composer reappears, and the logo and Home both return to the gallery. Check temporary chats separately.
4. Open Worlds, select the count of linked characters, then check the world filter. Open a world in the editor and try both shortcut cards.
5. Test the drawer on a phone viewport, including swipe dismissal, search and scrolling. On desktop check §, the width cap, snap, collapse and drag recovery. Run the sidebar motion check with OS reduced motion emulated and Eden's Reduce motion off.
6. Open Settings and check Character manager, Original start page and configuration tools.
