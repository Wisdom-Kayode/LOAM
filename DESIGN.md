---
name: "SeedSpace"
description: "An almanac-meets-studio design system pairing warm parchment and deep ink neutrals with classic serif headlines, Inter body text, tabular monospace metrics, hairline ledger rules, and soft frosted glass."
---

# SeedSpace Creator Studio — Design System & Specification

## Overview

**SeedSpace** is a private creative studio PWA crafted for a solo TikTok creator. The interface harmonizes **old-world botanical craft**—warm paper neutrals, classic Old Style serif headings, hairline ledger dividers, stamp-style stage labels, and subtle engraved seed illustrations—with a **quiet futuristic layer** of frosted glass surfaces, gentle ambient shadows, faint active glows, and crisp monospace telemetry.

The mood is calm, personal, and unhurried. Neutrals dominate every screen; a single muted botanical sage accent appears only for primary actions, active states, and key emphasis.

---

## 1. Design Tokens & Theme

### 1.1 Color Palette

Light mode rests on warm parchment and archival paper (`#FAF9F6` to `#EFEEEA`) with deep charcoal ink (`#1B1C1A`). Dark mode shifts to deep botanical ink (`#121412` to `#292A28`) with soft bone text (`#E3E2DF`), avoiding pure `#000000` so light text never halates.

* **Primary (Botanical Sage):** Reserved for primary actions, active navigation indicators, and key streak highlights.
* **Secondary (Muted Moss):** Used for secondary chips, stage badges, and subtle supporting surfaces.
* **Tertiary (Pressed Rose-Clay):** Used sparingly for gentle nudges, resurfaced ideas, and freeze-credit warmth.
* **Studio Accents:** Settings offers four muted studio accents (Sage, Terracotta, Slate, Ochre) while keeping the overall palette quiet and neutral-dominant.

```yaml
colors:
  accent-sage: "#3B523F"
  accent-terracotta: "#8C5446"
  accent-slate: "#4A5D6E"
  accent-ochre: "#8A6D3B"
  success: "#3B523F"
  warning: "#8A6D3B"
  light:
    primary: "#3B523F"
    on-primary: "#FFFFFF"
    primary-container: "#526A56"
    on-primary-container: "#CEE9D0"
    secondary: "#576157"
    on-secondary: "#FFFFFF"
    secondary-container: "#D8E2D6"
    on-secondary-container: "#151E16"
    tertiary: "#654348"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#7F5A60"
    on-tertiary-container: "#FFD8DD"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF9F6"
    on-background: "#1B1C1A"
    surface: "#FAF9F6"
    surface-dim: "#DBDAD7"
    surface-bright: "#FAF9F6"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F5F3F0"
    surface-container: "#EFEEEA"
    surface-container-high: "#E9E8E5"
    surface-container-highest: "#E3E2DF"
    on-surface: "#1B1C1A"
    surface-variant: "#DFE4DC"
    on-surface-variant: "#434842"
    outline: "#737972"
    outline-variant: "#C3C8C0"
    inverse-surface: "#30312F"
    inverse-on-surface: "#F2F1ED"
    inverse-primary: "#B3CDB5"
  dark:
    primary: "#B3CDB5"
    on-primary: "#1F3524"
    primary-container: "#526A56"
    on-primary-container: "#CEE9D0"
    secondary: "#BFC9BE"
    on-secondary: "#29332B"
    secondary-container: "#424B43"
    on-secondary-container: "#E9F4E7"
    tertiary: "#E9BBC1"
    on-tertiary: "#46282D"
    tertiary-container: "#7F5A60"
    on-tertiary-container: "#FFD8DD"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#121412"
    on-background: "#E3E2DF"
    surface: "#121412"
    surface-dim: "#121412"
    surface-bright: "#383937"
    surface-container-lowest: "#0D0F0D"
    surface-container-low: "#1B1C1A"
    surface-container: "#1F201E"
    surface-container-high: "#292A28"
    surface-container-highest: "#343533"
    on-surface: "#E3E2DF"
    surface-variant: "#434842"
    on-surface-variant: "#C3C8C0"
    outline: "#8D928B"
    outline-variant: "#434842"
    inverse-surface: "#E3E2DF"
    inverse-on-surface: "#30312F"
    inverse-primary: "#4C6450"
```

---

### 1.2 Typography

* **Headings:** **Crimson Pro**, an Old Style Garalde serif evoking botanical field journals and almanacs.
* **UI Copy & Scripts:** **Inter**, offering clean geometric legibility on mobile viewports.
* **Telemetry & Metrology:** **Source Code Pro** with `tabular-nums` for streak counters, time stamps, durations, and calendar indices.

```yaml
typography:
  display-lg:
    fontFamily: "Crimson Pro"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Crimson Pro"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Crimson Pro"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Crimson Pro"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 21px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-lg:
    fontFamily: "Source Code Pro"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.5px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.3px
```

---

### 1.3 Layout & Spacing

Mobile-first single-column layout (`390px` base mobile frame, gracefully centered on wider displays) built on a strict 4px/8px rhythm with 20px outer page margins (`page-margin`).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 20px
```

---

### 1.4 Shapes & Elevation

* **Corners:** Archival card corners (`12px` to `16px`), stamp tags (`4px`–`6px`), and pill geometry (`9999px`) for buttons and navigation pills.
* **Elevation & Borders:** Tonal paper layering with 1px hairline ledger borders (`outline-variant/60`) and soft frosted glass (`backdrop-blur-md`).
* **Paper Grain Texture:** Ambient radial dot grid (`16px 16px` pattern) evoking archival textured stationery.
* **Sage Glow:** Subtle diffused ambient glow (`box-shadow: 0 0 24px -6px rgba(59, 82, 63, 0.18)`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

---

### 1.5 Motion & Micro-interactions

* **Staggered Page Load:** Cards enter with a soft upward drift (`translateY(6px)` to `0`) and opacity fade, staggered by `45ms`.
* **Leaf Sway & Folio Spin:** Continuous subtle organic sway on the botanical brand mark and slow circular rotation on the folio seal.
* **Streak Ring Draw:** Animated stroke-dashoffset transition on the 14-day streak ring.
* **Tap Feedback:** Cards and buttons compress slightly (`scale(0.985)`) on press.
* **Reduced Motion:** Fully honors `prefers-reduced-motion: reduce`.

```yaml
motion:
  state-change:
    duration: 100ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  tab-slide:
    duration: 220ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  card-stagger:
    duration: 280ms
    delay: 45ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

---

## 2. Screen Specifications & Architecture

### 2.1 Shared Shell & Chrome
* **Sticky Top Bar:** Frosted glass banner (`bg-surface/85 backdrop-blur-md`) with the animated botanical seedling mark, Crimson Pro wordmark `SeedSpace`, and an icon button (`tune`) navigating to Settings.
* **Fixed Bottom Dock:** 5-segment mobile navigation dock with active tint highlights:
  1. `Today` (Icon: `today`)
  2. `Ideas` (Icon: `spa`)
  3. `Calendar` (Icon: `calendar_month`)
  4. `Streak` (Icon: `eco`)
  5. `Claude` (Icon: `auto_awesome`)

---

### 2.2 Today Screen
* **Studio Log Header:** Almanac date (`FRI · NOV 20 · STUDIO LOG`), personal greeting (`Morning, Maya`), and rotating engraved folio seal (`14`).
* **Active Rhythm Strip:** 14d streak counter, weekly progress (`2 of 3 posts this week · 2 freezes`), and direct link to Rhythm view.
* **What to Post Today Card:**
  * Elevated card with engraved botanical watermark in background.
  * Headline title (`Morning light setup`) and stamp tag (`SCRIPTED · 0:38`).
  * Hook preview text.
  * Interactive **"Mark as posted"** primary button with instant toggle and undo state, plus a **"Polish"** action linking to Claude AI Studio Helper.
* **Gentle Nudge:** Natural light advisory card (*"Window light peaks at 11:30 AM. A 20-minute film block is plenty..."*).
* **Resurfaced Seed Card:** Resurfaces untouched ideas older than 14 days (*"Coffee pour sound design"*, `SEED · 18d AGO`) with a direct **"Sprout now"** action.

---

### 2.3 Idea Bank Screen
* **Library Header:** Count metric (`25 IDEAS · 4 STAGES`) and `+ New seed` creation button.
* **Sliding Stage Selector:** 4-segment tab bar (`Seed 6`, `Sprout 4`, `Script 3`, `Post 12`) with a smooth sliding indicator pill.
* **Kanban Columns & Cards:** Horizontal snap-scrolling columns displaying idea cards with:
  * Resurface pulse animation on aged ideas (`RESURFACE · 18D`).
  * Telemetry duration chips (`0:30`, `0:20`, `0:45`, `0:25`).
  * Card tap to open the full Idea Panel editor.

---

### 2.4 Calendar Screen
* **Month Header:** Metric badge (`9 POSTED · 4 PLANNED`), current month (`November 2026`), and month navigation controls.
* **Almanac Ledger Grid:** 7-column calendar (M T W T F S S) showing posted dots, planned dots, freeze indicators, and current day highlight with subtle sage glow.
* **Schedule Ledger:** Sequential timeline of upcoming content posts with precise publication times.

---

### 2.5 Streak & Studio Rhythm Screen
* **Hero Botanical Streak Ring:** Concentric SVG rings with animated stroke-dasharray arc, center seedling glyph, large `14` monospace counter, and reassurance copy (*"Rest days are built into your 3-post rhythm—missed days never reset your progress"*).
* **This Week's Ledger:** 7-day Monday–Sunday tracker with completed checkmarks and today's active marker.
* **Freeze Credits Card:** Freeze credit balance (`2 OF 3 LEFT`, `REFILLS DEC 1`), descriptive pause rationale, and interactive **"Use freeze credit"** button with toggle state.

---

### 2.6 AI Helper (Claude Studio Helper) Screen
* **Assistant Header:** `CLAUDE · STUDIO HELPER`, `Script & Research` headline, and live `READY` badge with breathing orb pulse.
* **Prompt Chips:** One-tap action suggestions: `Expand a seed`, `Draft 30s hook`, `Trend pulse`.
* **Interactive Chat & Script Cards:**
  * Structured Claude output cards containing Hook (`0:00–0:04`), timed Shot List, `Copy script`, and `Move to Scripted` quick action.
  * Shimmer animation preview indicating active generation.
* **Composer Dock:** Bottom input bar with placeholder and send button to prompt Claude directly.

---

### 2.7 Settings Screen
* **Creator Identity:** Avatar glyph, creator name (`Maya Lin`), handle (`@mayalin.studio · 3/wk`), and `SOLO` badge.
* **Appearance Switcher:** Direct segmented switch between `Parchment` (Light) and `Deep Ink` (Dark).
* **Studio Accent Choice:** 4 swatch buttons (`Sage`, `Clay`, `Slate`, `Ochre`) that dynamically update the primary accent color.
* **Studio Preferences:** Interactive toggle switches for *Gentle morning nudge* and *Resurface old seeds*.

---

## 3. Voice & Content Strategy

* **Tone:** Calm, observant, and encouraging—like an attentive studio notebook, never an urgent hustle coach.
* **Terminology:**
  * Botanical stages: *Seed* → *Sprouting* → *Scripted* → *Posted*.
  * Consistency: *Rhythm* and *Freeze credit* (avoiding "missed" or "failed").
* **Numbers & Metrology:** All counts, streak numbers, and durations (`0:38`) use tabular monospace formatting.
