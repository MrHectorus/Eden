---
name: Eden Navigation
description: Conversation-first navigation for Eden on mobile and desktop.
colors:
  forest-bg: "#152a1c"
  emerald-depth: "#024537"
  chat-bg: "#131313"
  forest-raised: "#1b3626"
  primary-text: "#fff6e5"
  secondary-text: "#e2daca"
  muted-text: "#c4beae"
  quiet-line: "rgb(207 233 240 / 12%)"
  control-line: "#7ca692"
  matcha-accent: "#b7d98e"
  jade-accent: "#7fbf9a"
  sky-focus: "#cfe9f0"
  accent-ink: "#fff6e5"
  accent-surface: "#131313"
  accent-pressed: "#232524"
typography:
  body:
    fontFamily: "'Chivo', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.35
  title:
    fontFamily: "'Special Gothic Expanded One', 'Chivo', sans-serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  mobileTitle:
    fontFamily: "'Special Gothic Expanded One', 'Chivo', sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  sectionTitle:
    fontFamily: "'Special Gothic Expanded One', 'Chivo', sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  subtitle:
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "'Special Gothic Expanded One', 'Chivo', sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "0.01em"
  input:
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.35
  resultTitle:
    fontSize: "14px"
    fontWeight: 620
    lineHeight: 1.35
  metadata:
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.35
rounded:
  sm: "10px"
  md: "12px"
spacing:
  sm: "8px"
  md: "16px"
components:
  button-primary:
    backgroundColor: "{colors.accent-surface}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
  navigation-row:
    backgroundColor: "transparent"
    textColor: "{colors.primary-text}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
---

# Design System: Eden Navigation

## Overview

**Creative North Star: "The conversation stays in front."**

The shell is a quiet forest navigation layer around the existing Eden workspace. The wordmark uses Special Gothic Expanded One without a navbar logo icon; body copy uses Chivo. Matcha and Jade mark the primary action, Sky marks keyboard focus, and fine translucent separators keep the interface functional rather than decorative. Native conversation, character, and settings surfaces remain authoritative.

**Key Characteristics:**
- Conversation-first mobile layout with safe-area awareness.
- Three grouped navigation destinations: Conversations, Library, and Workspace.
- Docked desktop navigation only when the native gutter fits; otherwise a modal drawer.
- One signature interaction: a touch-tracked drawer with a short, decisive snap.

## Colors

Anchored on `#152a1c` (main forest) transitioning into `#024537` (emerald depth), layered with a dark-calibrated **Bloom Field** 5-stop cosine radial mesh (`#EEF6E3` Green tea, `#B7D98E` Matcha, `#7FBF9A` Jade, `#CFE9F0` Sky) and **Raycast** hairline precision. Every contrast pair is mathematically verified across the entire 2D mesh grid (`>= 9.2:1` primary text, `>= 5.6:1` muted text, `>= 4.8:1` search boundary).

### Primary
- **Matcha (`#B7D98E`) & Jade (`#7FBF9A`):** primary actions, active icons, links, and selection.
- **Sky (`#CFE9F0`):** keyboard focus outline and low-alpha (`12%`) Raycast hairline dividers.

### Neutral & Surface
- **Chat Area (`#131313`):** deep obsidian chat canvas.
- **Forest (`#152a1c`):** main drawer and header base.
- **Emerald Depth (`#024537`):** secondary Bloom Field mesh gradient stop.
- **Raised Forest (`#1b3626`):** search field and hovered navigation rows.
- **Primary text** (`#FFF6E5`) for headings, labels, controls and navigation.
- **Secondary text** (`#E2DACA`) for helper text, portrait subtitles and dropdown choices.
- **Muted text** (`#C4BEAE`) for placeholders and metadata.

The Standard theme uses these shades in Eden pages, native panels and detached menus. Keep settings overrides outside the conversation and composer so their emphasis, quote and input colors stay independent.
- **Quiet Line (`rgb(207 233 240 / 12%)`):** translucent separators and subtle borders.
- **Control Line (`#7ca692`):** visible search-field boundary (`5.60:1` outer / `4.82:1` inner).

**The One Accent Rule.** Matcha/Jade identify action and Sky identifies focus; they do not recolor native Eden panels.

## Typography

**Display / Headers Font:** Special Gothic Expanded One (single regular 400 weight).
**Body Font:** Chivo (400–700 weights, system sans fallback).

**Character:** crisp wide-set headers paired with legible neo-grotesque body copy that stays subordinate to the conversation.

### Hierarchy
- **Brand Wordmark** (`Special Gothic Expanded One`, 400, 20px, -0.02em): top-left navigation wordmark.
- **Drawer / Section Titles** (`Special Gothic Expanded One`, 400, 15px–16px, 1.2 line-height): the current navigation view or submenu.
- **Mobile Title** (`Special Gothic Expanded One`, 400, 15px): the current conversation or native panel.
- **Subtitle** (`Chivo`, 400, 11px): secondary mobile-header context.
- **Body** (`Chivo`, 400, 15px, 1.35 line-height): navigation rows, chat body, and controls.
- **Group Headings** (`Special Gothic Expanded One`, 400, 11px): navigation group headings.
- **Input** (`Chivo`, 400, 16px): search text, preventing iOS focus zoom.
- **Result Title** (`Chivo`, 620, 14px): saved-conversation names.
- **Metadata** (`Chivo`, 400, 13px): result previews, status messages, and secondary actions.

## Layout

Mobile uses a slim safe-area-aware header, a drawer up to 327px wide, and the original conversation and composer beneath it. Automatic layout selects mobile at 760px and below, and at 1024px and below for coarse pointers.

Conversation First aligns the recent chats and composer in the native workspace. A 244px sidebar opens by default at viewport widths of 1100px and up. The sidebar provides access to the native settings panels. The header includes Temporary Chat and Docs. At narrower widths or in Moving UI and Waifu modes, navigation opens as a dismissible modal with a scrim, inert background, focus trap, and Escape recovery.

## Elevation & Depth

The shell uses no drop-shadow vocabulary. Depth comes from the `#152a1c` → `#024537` Bloom Field tonal mesh, translucent 1px Sky hairlines, a `1px` top inner sheen (`inset 0 1px 0 rgb(238 246 227 / 9%)`) on elevated controls, frosted `12px` blur on the desktop top bar, and a `3px` modal scrim blur.

## Shapes

Rows and fields use gently rounded 10px corners; icon buttons use 12px corners. Borders stay at 1px. Icons are authored SVG outlines with a consistent 1.55 stroke and rounded caps.

## Components

### Buttons
- **Primary ("New conversation") & top navbar buttons:** fine monochrome granite grain over a barely perceptible dark gradient (`#212221 → #1c1d1c → #191a19`), shifting subtly lighter on hover (`#2a2c2a → #242624 → #212221`), with a `1px` hairline border and `1px` inner top sheen.
- **Navigation rows:** transparent at rest, raised forest (`#1b3626`) on hover, quiet-line pressed state, minimum 44px target height.
- **Focus:** a 2px Sky outline with a 2px inward offset.

### Inputs / Fields
- **Search:** raised forest, 10px radius, visible control-line boundary, 16px input text to avoid iOS zoom.
- **Focus:** the shared sage focus ring; placeholder and body text retain at least 4.5:1 contrast.

### Navigation
- **Mobile:** modal drawer with touch tracking, scrim, focus trap, and reduced-motion support.
- **Desktop:** non-modal docked navigation when space permits; modal fallback otherwise.
- **Native destinations:** open the existing Eden panel and move focus into that panel after its asynchronous opening completes.

## Do's and Don'ts

### Do:
- **Do** preserve native Eden panels, data formats, provider integrations, and extensions.
- **Do** keep layout overrides device-local and preserve safe-area insets.
- **Do** invalidate stale search rows as soon as the query changes and restore focus after pagination.
- **Do** honor reduced-motion preferences and provide a stock-shell recovery fragment.

### Don't:
- **Don't** remount or redesign the conversation and native settings screens.
- **Don't** dock the desktop drawer over native controls.
- **Don't** allow stale conversation rows to remain actionable during search debounce.
- **Don't** introduce raster assets or a replacement app-wide design system.
