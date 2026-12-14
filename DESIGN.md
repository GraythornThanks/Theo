---
version: alpha
name: Icemint Contour
description: "A light, unhurried iOS style: ice-white pages, thin white cards with one soft shadow, low 5–8pt corners, titles that start Bold and finish Light, one clear teal for the action and for progress, four pastels for equal choices, and one black contour drawing per screen with a single teal piece in it."
colors:
  primary: "#2BB7BA"
  on-primary: "#FFFFFF"
  primary-soft: "#BFE9EA"
  ink: "#1F2326"
  light:
    page: "#F5F8FA"
    card: "#FFFFFF"
    band: "#D8EFEC"
    text: "#2A2F33"
    secondary: "#5C686E"
    tertiary: "#7C888E"
    hairline: "#E1E7EB"
    ring-rest: "#C3CCD2"
    tab-rest: "#56626A"
  pastel:
    lavender: "#E7E7F5"
    cream: "#FDF3E1"
    ice: "#D9EDF0"
    blush: "#FFDEDA"
    mint: "#D8EFEC"
  dark:
    page: "#12181B"
    card: "#1B2428"
    band: "#17302F"
    text: "#EEF3F5"
    secondary: "#A5B1B6"
    tertiary: "#7C888E"
    primary: "#3CC6C9"
typography:
  hero-figure: { fontFamily: SF Pro, fontSize: 46px, fontWeight: 700, lineHeight: 1.1 }
  hero-unit: { fontFamily: SF Pro, fontSize: 20px, fontWeight: 300 }
  detail-title: { fontFamily: SF Pro, fontSize: 30px, fontWeight: "700 + 300", lineHeight: 1.15 }
  screen-title: { fontFamily: SF Pro, fontSize: 27px, fontWeight: "700 + 300", lineHeight: 1.15 }
  tile-figure: { fontFamily: SF Pro, fontSize: 22px, fontWeight: 700 }
  section-head: { fontFamily: SF Pro, fontSize: 17px, fontWeight: 600 }
  button: { fontFamily: SF Pro, fontSize: 17px, fontWeight: 600 }
  option: { fontFamily: SF Pro, fontSize: 16px, fontWeight: 500 }
  row: { fontFamily: SF Pro, fontSize: 15.5px, fontWeight: 400 }
  item-title: { fontFamily: SF Pro, fontSize: 15px, fontWeight: 500 }
  meta: { fontFamily: SF Pro, fontSize: 13.5px, fontWeight: 400 }
  chart-label: { fontFamily: SF Pro, fontSize: 12px, fontWeight: 400 }
  tab-label: { fontFamily: SF Pro, fontSize: 10.5px, fontWeight: 600 }
rounded:
  bar: 4px
  icon-tile: 5px
  button: 6px
  pastel: 6px
  card: 8px
  full: 9999px
spacing:
  page-margin: 22px
  card-padding: 18px
  card-gap: 12px
  head-to-content: 12px
  section-gap: 30px
  button-height: 52px
  row-height: 62px
---

# Design System: Icemint Contour (iOS)

All dimensions are iOS points (the front matter writes them as `px`; 1px = 1pt), measured on a 393–440pt-wide iPhone. This file describes a *style*. The screens it was measured from (a question step, a today screen, a weekly summary, a plan detail) are examples only — carry the treatment to whatever the product is, and never copy their subject matter or wording.

## 1. Visual Theme & Atmosphere

Icemint Contour feels like cool morning air. The page is a very pale ice white (`#F5F8FA`), and thin pure-white cards sit on it almost weightlessly: 8pt corners, no border, one barely-there shadow. Corners are low and crisp (5–8pt), never bubbly; buttons are squared-off teal slabs, not pills. A screen is made of a few large, calm pieces rather than many small ones.

The voice is set by the titles: one line in a single grotesk where **the key word is Bold and the rest is Light**, 27–30pt, in one dark grey. Nothing else in the type is loud.

Colour is rationed. There is one saturated colour, a clear teal (`#2BB7BA`): it marks the one thing to do, where you are, and one small piece of every picture. Around it sit four whisper-quiet pastels — lavender, cream, ice blue, blush — used only as the *whole fill* of a row or tile when several items are equal siblings, plus a mint that can flood a hero band.

The signature is the **contour drawing**: one quiet picture per screen in 1.5pt near-black line with round ends, shapes filled white, standing on a ground line in front of one pale disc — and exactly one piece of it filled teal. Small icons speak the same language: a thin dark outline over a teal fill.

**Key Characteristics:**
- Ice-white page `#F5F8FA`; pure-white cards, 8pt radius, no border, one soft shadow (ink 7%, blur 8, y 3)
- Titles mix two weights in one line: key word Bold, the rest Light, 27–30pt
- One teal `#2BB7BA`: main button, progress, active tab, done ticks, the highlighted bar, one piece per drawing
- Full-width teal buttons with 6pt corners — never pills
- Four pastels fill whole rows or tiles of equal siblings; mint floods hero bands
- "Selected / current" is a 1.5pt ink outline plus a bolder label — not a colour change
- Two-tone icons (ink outline over teal fill); 44pt outlined pastel icon tiles
- One contour drawing per screen: black line, white fills, pale disc, ground line, one teal piece

## 2. Color Palette & Roles

### Accent (the only saturated colour)
- **Teal** (`#2BB7BA`): fill of the primary button; fill of progress lines; active tab icon and label; filled "done" circle; the one highlighted bar in a chart; the fill layer of two-tone icons; one piece in each drawing. Text on teal is white `#FFFFFF`.
- **Teal Soft** (`#BFE9EA`): resting bars in a chart; nothing else.
- Dose: teal covers roughly 5–8% of a screen. One filled teal button per screen (each card in a carousel may carry its own). Teal is never a card background, never a page band, never body-text colour, and there is no second accent hue.

### Canvas & Surfaces (Light)
- **Page** (`#F5F8FA`): every screen background, behind the status bar and down to the home indicator.
- **Card** (`#FFFFFF`): cards, rows, the tab bar, the disc behind a drawing when it sits on mint.
- **Mint Band** (`#D8EFEC`): a full-width hero band at the top of a detail screen (it runs under the status bar); also a pastel for icon tiles and drawing fills.
- **Hairline** (`#E1E7EB`): progress-line track, chart baseline, dividers inside a card.

### Pastels (whole-row / whole-tile fills)
Lavender `#E7E7F5` → Cream `#FDF3E1` → Ice Blue `#D9EDF0` → Blush `#FFDEDA`, used in this order and cycled; Mint `#D8EFEC` is the fifth, for icon tiles and bands.

Pastels carry no meaning (blush is not "error"); they only tell equal siblings apart. They fill option rows, stat tiles and 44pt icon tiles. They are never the page background, never a button, never a text colour. Text on a pastel stays `#2A2F33` / `#5C686E`.

### Text & Line
- **Ink** (`#1F2326`): every outline — drawings, icon strokes, the selected-state outline, icon-tile borders, nav glyphs.
- **Text** (`#2A2F33`): titles, row labels, figures. Never pure black.
- **Secondary** (`#5C686E`): subtitles, meta, units' captions, axis labels.
- **Tertiary** (`#7C888E`): placeholders, disabled, "no data" marks.
- **Ring Rest** (`#C3CCD2`): the outline of a not-yet-reached step circle, unchecked boxes.
- **Tab Rest** (`#56626A`): inactive tab icons and labels.

### Dark Appearance
Light is the home appearance. Dark values are in the front matter; drawing outlines flip to `#EEF3F5`, white fills become the card colour, pastels become 16% tints over the card.

### Semantic
- Error: text `#C4483E` on a Blush row or under a field. Success needs no new colour — it is the teal tick.

## 3. Typography Rules

### Font Family
- **Everything**: `SF Pro` (system font) — a plain humanist grotesk. Weights used: 300 Light, 400 Regular, 500 Medium, 600 Semibold, 700 Bold.
- **Chinese**: `PingFang SC` for all text (SF Pro has no Chinese glyphs). Wherever this file says 700 next to 300 — titles, figure + unit — Chinese text uses PingFang SC Semibold (600) against Light (300); every other 700 in this file is also 600 for Chinese; digits stay 700.
- No serif, no rounded face, no monospace. Figures are proportional.

### Hierarchy

| Role | Size | Weight | Colour | Notes |
|------|------|--------|--------|-------|
| Hero Figure | 46pt | 700 | Text | One per screen; followed by a 20pt Light unit on the same baseline |
| Detail Title | 30pt | 700 + 300 | Text | Title under a hero band; first word Bold, rest Light |
| Question Title | 29pt | 300 + 700 | Text | Centred, two lines; one key word Bold |
| Screen Title | 27pt | 700 + 300 | Text | Top of a tab screen, left-aligned |
| Tile Figure | 22pt | 700 | Text | In a stat tile; unit 15pt Light after it |
| Section Head | 17pt | 600 | Text | Plain line above a group of cards |
| Card Title | 17pt | 600 | Text | Title inside a feature card |
| Button | 17pt | 600 | White | On teal |
| Option Label | 16pt | 500 (700 when selected) | Text | In pastel option rows |
| Row Label | 15.5pt | 400 (700 when current) | Text | In white rows |
| Item Title | 15pt | 500 | Text | In compact cards |
| Subtitle | 15.5pt | 400 | Secondary | One line under a detail title |
| Meta | 13–14pt | 400–500 | Secondary | Durations, counts, "this week" |
| Chart Label | 12pt | 400 (700 on the highlight) | Secondary / Text | Axis and bar labels |
| Tab Label | 10.5pt | 600 | Tab Rest / Teal | Under tab icons |

### Principles
- **Bold meets Light inside a line.** A title is never Bold all the way through and never Light all the way through. Put Bold on the one word that names the thing ("**Today's** pages", "**Your** week", "When do you **read** best?"); the rest is Light. Same size, same colour — only the weight changes. In Chinese, bold the first two-to-four-character word: "**今日**练习".
- **The same trick, smaller, for numbers.** A figure is Bold and its unit is Light, one or two steps smaller, on the same baseline: **126** minutes, **12** days.
- **Everything else is quiet.** Below the title nothing exceeds Semibold 17pt; hierarchy comes from size and Secondary grey, not colour.
- **No uppercase labels, no letter-spacing tricks, no teal text.** Sentence case everywhere.

## 4. Component Stylings

Each component says what it is for. Build anything not listed from the same parts: white 8pt card, pastel 6pt fill, teal 6pt slab, 1.5pt ink outline.

### Buttons

**Primary Button (teal slab)**
- Full width of its container, 52pt tall (50pt inside a card), 6pt continuous radius, fill `#2BB7BA`, no shadow, no border
- Label white 17pt Semibold, centred; optional 13pt solid glyph (a play triangle, a plus) 8pt before the label
- Pressed: opacity 0.85
- For: the one thing this screen is for — start, continue, save. One per screen; pin it above the home indicator on step and detail screens (22pt side margin, 12pt above, on a plain Page-colour strip — content scrolls behind it; no fade, no shadow).
- Not for: secondary or destructive actions; never two side by side.

**Secondary Button**
- Same shape; fill white, 1.5pt Ink `#1F2326` outline, label 17pt Semibold Text. Use sparingly, stacked under a primary button, 10pt gap.

**Text Action**
- 15pt Medium, Text `#2A2F33`, optionally with a 14pt chevron in Secondary. "See all" beside a section head is 13.5pt Medium Secondary. No teal text links.

**Icon Button**
- A bare glyph, no circle behind it. In a top bar: 18–22pt in a 44pt hit area; plain Ink line glyph for back / more, a two-tone icon for a feature action (bookmark, settings).

**Floating Action Button** (not in the measured screens; draw it this way when the product needs quick-add)
- 56pt square with 8pt radius, fill teal, white 24pt plus glyph, shadow ink 14% blur 12 y 4; bottom-trailing, 22pt from the edge, 16pt above the tab bar. It then counts as the screen's teal button — any other button on that screen becomes Secondary.

### Core Atoms

**Two-Tone Icon**
- A thin line icon (1.5pt stroke, Ink `#1F2326`) whose closed body is filled teal at 85% opacity. With stroke-icon libraries: `stroke="#1F2326" strokeWidth={1.5} fill="#2BB7BA"`. (1.5 is the library's nominal stroke; do not rescale it per size.) Inner strokes stay Ink on top of the fill. Pick glyphs with one closed body (bookmark, moon, flame, leaf, book, clock, envelope, heart, drop) — open glyphs (arrows, chevrons, plus, check, ellipsis) stay plain Ink line.
- Sizes: 25pt in option rows, 22–23pt in the top bar and stat tiles, 20pt in an icon tile.

**Icon Tile**
- 44×44pt, 5pt radius, pastel fill, 1.2pt Ink outline, a 20pt two-tone icon centred. No shadow.
- For: the leading or trailing mark of a white row or compact card — it gives a white row its one spot of colour. Vary the pastel between neighbouring tiles.
- Not for: stat tiles and option rows (they are already pastel; put a bare two-tone icon there).

**Progress Line**
- 4pt tall; track Hairline `#E1E7EB`, fill teal from the leading edge.
- Two forms: (a) capsule ends, inset 22pt, 14pt under the status bar, on a step screen; (b) square ends, full-bleed, as the bottom edge of a hero band. Inside a card it is the capsule form, card-width.
- Always a line. Rings and thick bars are not this style's first choice; if a ring is required: 6pt stroke, Hairline track, teal arc, round caps, Bold figure in the centre.

**Step Circle**
- 28pt circle. Done: teal fill, white 12pt bold check. Current: white fill, 1.5pt Ink ring, the number in 13pt Bold. Upcoming: no fill, 1.2pt `#C3CCD2` ring, number 13pt Regular Secondary.
- A plain checkbox uses the same three looks without the number.

**Tag / Chip** (not in the measured screens)
- 28pt tall, 6pt radius, pastel fill, 13pt Medium Text, 10pt side padding; a selected chip adds the 1.5pt Ink outline. Not a pill.

### Cards & Rows

**White Card (the base surface)**
- Fill `#FFFFFF`, 8pt continuous radius, shadow `rgba(31,35,38,0.07)` blur 8 y 3, **no border**; padding 17–22pt.
- Everything white on the page is this card. Cards never nest, and never get a coloured fill or a coloured edge.

**Feature Card (hero of a home screen)**
- White Card, padding 22pt. Top to bottom, centred: title 17pt Semibold → 5pt → subtitle 14pt Secondary → 14pt → contour drawing 150–240pt tall → 16pt → Primary Button 50pt.
- The measured screen puts these in a horizontal carousel: 310pt wide, 14pt gap, the next card peeking 50pt at the trailing edge. With a single item, make one card the full content width.
- Compact form, when the screen must also show numbers and lists near the top: padding 18pt, drawing 110–130pt, the rest unchanged (about 270pt in all).
- For: the one recommended thing today — a session, a lesson, a plan, an order to resume. Not for lists or numbers.

**Row Card**
- White Card, one line, 62–63pt tall, 16pt side padding, 13pt gap between rows. Leading: a Step Circle or an Icon Tile (14pt gap to the label). Label 15.5pt Regular. Trailing: meta 13.5pt Secondary, or an Icon Tile, or a 16pt chevron in Tertiary.
- The **current** row gets a 1.5pt Ink outline (drawn inside the edge, so content does not shift) and a Bold label; done rows keep Regular labels and full-strength text (no strike-through, no dimming). Exactly one current row per list.
- For: steps of a plan, lessons, settings, recent items, a single prompt ("Log tonight's pages" with a trailing Icon Tile). Each row is its own floating card.
- Steps of a plan stay separate Row Cards however many there are. Long lists of records (more than ~6 rows, e.g. transactions or messages): put the rows in **one** White Card, 56pt each, separated by 1pt Hairlines inset 16pt. With an Icon Tile leading, a row can carry two lines: 15pt Medium title + 13pt Secondary meta, value trailing in 15.5pt Semibold Text.

**Compact Card**
- White Card, padding 17pt: Icon Tile, 14pt gap, then title 15pt Medium over subtitle 13pt Secondary (3pt apart).
- Two side by side with a 12pt gap; titles are short (one line, truncate with an ellipsis). For: shortcuts, quick actions, small picks, categories. Four quick actions make a 2×2 grid.

**Option Row (pastel)**
- 60pt tall, 6pt radius, whole row filled with a pastel (lavender, cream, ice blue, blush in order), soft shadow as cards; 20pt side padding; label 16pt Medium leading, 25pt two-tone icon trailing; 13pt gap between rows. Inset 36pt from the screen edges — narrower than the page margin.
- Selected: 1.5pt Ink outline and the label goes Bold. The fill does not change and no tick appears.
- For: a short set (3–5) of equal choices — onboarding answers, moods, goals, filters on a picker sheet. Not for navigation lists or data.

**Stat Tile (pastel)**
- 92pt tall, 6pt radius, pastel fill, soft shadow, 16pt side padding. Leading stack: label 13pt Medium Secondary, 5pt, figure 22pt Bold + unit 15pt Light. Trailing: a 23pt two-tone icon, vertically centred.
- Two across with 12pt gaps (one row of two, or 2×2), one pastel each in order; a short form is 76pt tall. For: 2–4 equal small numbers (streak, total, best, count) — on a summary screen *and* on a home screen; this is the style's default way to show a small number. Keep to four per screen; a fifth number goes in a Row Card.

**Hero Band**
- Full-bleed Mint `#D8EFEC` from the very top of the screen, about 290pt tall including the status-bar area (the progress line is extra). Contains a 44pt top bar (back arrow 18pt Ink left, 13.5pt Medium Text caption centred — this is where progress is put into words, "Day 3 of 10" — ellipsis right) and the contour drawing, 180–220pt tall, centred, in front of a white disc; its shapes are white, Cream or Blush plus the one Teal, never Mint on mint. The band's bottom edge is the full-bleed Progress Line (or nothing, if there is no progress).
- For: the head of a detail screen. Below it the page continues in ice white: Detail Title 22pt under the band, Subtitle 6pt under that, content 20pt further.

### Data

**Hero Figure Card**
- White Card, padding 18pt. First line: figure 46pt Bold + unit 20pt Light on one baseline, and a 13pt Medium Secondary caption (the period) at the trailing edge of the same baseline. The chart follows 10pt below.
- The figure is the total (or latest value) of exactly what the chart plots — same quantity, same period. A different number (a streak beside a minutes chart) belongs in a Stat Tile, not here.
- One per screen. For: the single number the screen is about.

**Bar Chart**
- Bars 26pt wide for 7 slots (scale down for more; never thinner than 6pt), top corners 4pt, bottom corners square, fill Teal Soft `#BFE9EA`. Exactly one bar — the peak or today — is solid Teal with its value above it in 12pt Bold Text. A slot with no value shows a short 1.5pt Tertiary dash sitting just above the baseline.
- 1pt Hairline baseline; optionally one dashed reference line (1pt, Ink at 55%, dash 3/4) for a goal or average, with its value at the trailing edge in 12pt Secondary. Slot labels under the bars in 12pt Secondary; the highlighted slot's label is Bold Text. No grid, no y-axis line, no legend, no gradient.
- Height 240pt as the screen's main chart; 64–90pt as a mini chart on a home screen (drop the reference line and the value label, keep the one solid bar).
- A line chart, if required: 2pt teal line, round joins, no area fill; one 8pt dot (white fill, 2pt teal ring) on the current point.

**Summary Row**
- A Row Card with a mint Icon Tile leading and one plain sentence in 15.5pt Regular ("Six of seven evenings"). For: the one-line takeaway under the numbers.

### Navigation

**Screen Header (tab screens)**
- No bar, no background. The two-weight Screen Title (27pt) sits at the 22pt margin, 10pt under the status bar, with one 22pt two-tone icon at the trailing edge on the same line. First content 18pt below.

**Top Bar (pushed screens)**
- 44pt, transparent: back arrow 18pt Ink leading, optional 13.5pt Medium caption centred, one glyph trailing. No large title in the bar — the title lives in the content.

**Tab Bar**
- White, full-width, soft shadow cast upward (ink 6%, blur 8, y −2), no top hairline. 3–5 items; each a 19–22pt solid single-colour glyph (with a line-icon library, set fill and stroke to the same colour) over a 10.5pt Semibold label, 4pt apart, 9pt top padding; about 54pt tall plus the home-indicator area. Inactive `#56626A`; active Teal for both glyph and label. No pill, no dot, no raised centre button.
- The measured tab screens have one; step screens and detail screens do not.

**Segmented Control** (not in the measured screens)
- A row of equal segments on the page, 36pt tall, 6pt radius each, 8pt gaps: resting = White Card look with 14pt Medium Secondary label; selected = white with the 1.5pt Ink outline and Bold Text label. Not a grey trough with a sliding thumb.

### Input Fields

**Text Field**
- White Card look, 52pt tall, 8pt radius, 16pt side padding, 15.5pt Regular; placeholder Tertiary. Focus: 1.5pt Ink outline (the same "current" device). Label above in 13pt Medium Secondary.

**Search Field**
- Same field, 46pt tall, with an 18pt Ink line magnifier leading.

**Toggle**
- System switch; on-tint Teal, off-track Hairline.

### Contour Drawing (the signature)

- **Line**: 1.5pt Ink `#1F2326`, round caps and joins, on every edge. **Fill**: white by default; a few shapes may take Mint, Cream or Blush (not Mint when the drawing stands on a mint band); **exactly one shape is Teal** (a garment, a book, a cushion, a leaf). No gradients, no grey shading, no drop shadows, no textures.
- **Stage**: one pale disc behind the subject, without outline — Cream `#FDF3E1` on the page or a white card, white on a mint band; diameter about 55–65% of the drawing's width, centred behind the subject with its lowest point at or just past the ground line (or smaller and higher, like a sun). In a drawing under 150pt tall, size the disc by height instead: about 90% of the drawing's height. One straight ground line under everything, running wider than the subject and the disc. Optionally two or three tiny marks (steam curls, grass ticks, a cloud).
- **Subject**: either a faceless figure (white oval face, a solid Ink hair mass, tube-like limbs, no features, no skin tone) doing the product's activity, or a still life of three to six objects from the product's world. Scale: large — 150–280pt tall, filling most of its container's width; when in doubt, draw it bigger. One drawing per screen.
- **Where**: at the bottom of a step screen above the button; inside the Feature Card; inside the Hero Band. It never sits behind text.
- **Without illustration assets**, build a still life from primitives: rounded rectangles, circles and ovals, each with a 1.5pt Ink border and a white fill, standing on a 1.5pt ground line in front of the disc — for example a stack of three slabs (100×20pt, 3pt radius; one Teal, one white, one Blush), a mug (28pt square, 5pt radius, with two short steam strokes), a pot with two leaf ovals. Keep it geometric and tidy. If even that is out of reach, place one 72–96pt two-tone icon on the disc with the ground line under it — never a photo, emoji or grey placeholder box.

## 5. Layout Principles

### Spacing System
- Base unit 4pt; common values 4, 8, 12, 14, 16, 18, 22, 30, 36
- Page margin 22pt on every screen (option rows inset 36pt; hero bands and carousels full-bleed)
- Sibling cards 12–13pt apart; inside a card 17–22pt padding
- Section head: 30pt above (22–36 acceptable), 12pt below
- Screen title to first card: 18pt

### Composing a Typical Home Screen
For the common brief — a summary number, a small chart, quick actions, a recent list, bottom tabs — stack these, top to bottom, all on the 22pt margin:
1. **Screen Header**: two-weight title ("**Today's** plan") + one trailing two-tone icon.
2. **The lead card** — choose by what the screen is for:
   - "Do today's thing" (a session, a lesson, a task): a **Feature Card** with the drawing and the teal button (compact form if much follows).
   - "Know one number" (a balance, a weekly total): a **Hero Figure Card** — 46pt figure + Light unit, period caption trailing, and under it a mini Bar Chart (64–90pt, one solid teal bar) or a capsule Progress Line with one 13pt Secondary line of meta.
3. **Small numbers**: one row of two **Stat Tiles** (lavender, cream) — streak, total, remaining. Under a Feature Card this row is where the summary numbers live; it also gives the home screen its pastel.
4. **A small chart**, if the brief asks for one and the lead was a Feature Card: a Hero Figure Card in short form (figure 34pt Bold + 17pt Light unit, mini chart 64pt). Skip it if step 2 already has the chart.
5. **Section head + quick actions**: two or four Compact Cards, 2-up. If the actions are equal choices of one kind (categories, moods), use short pastel tiles instead.
6. **Section head + recent list**: three to five Row Cards, or one White Card with Hairline-separated rows when items are dense.
7. **Tab Bar**. If quick-add is the product's core, add the Floating Action Button above it.

A home screen scrolls: keep the order above and let the lower groups fall below the fold rather than squeezing everything. If the brief insists on one viewport, shrink in this order: drawing to 110pt, chart to 64pt, Stat Tiles to 76pt, one row of quick actions, three recent rows at 56pt.

Keep one teal button on the screen, at most one 46pt figure, and one contour drawing — or, on a pure data screen, pastel tiles and Icon Tiles so the screen never goes all-white. Do not add a greeting banner, an avatar header or a coloured hero block; the two-weight title is the header.

### Screen Patterns in the Measured Set
These are what the reference screens do. Follow them first; when the product needs something else, bend them using the components above.
- **Step / question**: Progress Line → centred two-line Question Title → 3–5 Option Rows → contour drawing → pinned Primary Button. No top bar, no tab bar.
- **Today / home**: Screen Header → Feature Card carousel → section head + Row Card → section head + two Compact Cards → Tab Bar.
- **Summary**: Screen Header → Hero Figure Card with the big Bar Chart → section head + 2×2 Stat Tiles → Summary Row → Tab Bar.
- **Detail**: Hero Band with drawing → Progress Line → Detail Title + Subtitle → Row Cards with Step Circles (one current) → pinned Primary Button. No tab bar.

### Whitespace Philosophy
- **Few large pieces.** A screen holds 3–5 groups. If it feels empty, enlarge the drawing or the chart; do not add decoration.
- **Colour comes in whole pieces**: a whole teal button, a whole pastel row, a whole mint band — not tints, stripes, coloured borders or gradient washes.

### Border Radius Scale
- 4pt: bar tops · 5pt: icon tiles · 6pt: buttons, option rows, stat tiles, chips, segments · 8pt: white cards, fields, FAB
- Full circle: step circles, the disc behind a drawing, capsule ends of a progress line
- Nothing between 8pt and a full circle: no 12–24pt "friendly" corners, no pill buttons

## 6. Depth & Elevation

| Level | Treatment | Use |
|-------|-----------|-----|
| Page | none | Background, hero band, screen header |
| Card | `rgba(31,35,38,0.07)` blur 8, y 3 | White cards, pastel rows and tiles |
| Bar | `rgba(31,35,38,0.06)` blur 8, y −2 | Tab bar |
| Float | `rgba(31,35,38,0.14)` blur 12, y 4 | FAB, menus, sheets |

One recipe, soft and neutral; never tinted, stacked or replaced by a border. Ink outlines mean "selected" or "drawn", not "elevated". Sheets: white, 8pt top corners, the Float shadow.

**Motion**: quiet, 200–300ms ease-out; outlines fade in, bars and progress lines grow; nothing bounces.

## 7. Do's and Don'ts

These define the style — hold them on every screen.

### Do
- Keep the page `#F5F8FA` and every card pure white, 8pt radius, one soft shadow, no border
- Write every screen title in two weights: Bold on the key word, Light on the rest
- Keep teal for the one main button, progress, the active state and one piece of the drawing
- Use the pastels as whole fills for equal siblings; show "selected" with a 1.5pt Ink outline and a Bold label
- Give icons the two-tone treatment; put them in 44pt outlined pastel tiles on white rows
- Include one contour drawing on any screen with room for it
- Keep corners at 5–8pt and buttons squared and full-width

### Don't
- Don't introduce a second accent hue, a gradient, or teal text
- Don't use pill buttons, 12pt+ card corners, or outlined / bordered cards
- Don't use heavy, tinted or multiple shadows
- Don't make a pastel the page background, and don't use pastels to signal status
- Don't set a whole title Bold, use uppercase labels, or use pure black `#000000`
- Don't draw faces, skin tones, shading or two teal pieces in one drawing; don't substitute photos or emoji
- Don't fill the selected row with teal or add a coloured left edge to cards

### Sample habits, not laws
The measured screens happen to have no floating button, no search field, no avatar, no segmented control, no long list, and only bar charts; their step and detail screens have no tab bar. None of that is forbidden. Prefer the measured arrangement, and when the product needs one of these, draw it as specified in section 4 rather than leaving the screen bare.

## 8. Responsive Behavior

- **Widths**: sizes are for 393–440pt. At 375pt use an 18pt page margin and a 280pt Feature Card. On iPad cap the content column at 560pt, centred.
- **Touch targets**: buttons 50–52pt; rows 60–63pt; top-bar glyphs 44pt hit area; tab items share the width equally.
- **Safe areas**: the page colour and the mint band run under the status bar; pinned buttons sit 8pt above the home-indicator area on Page colour; the tab bar's white extends to the bottom edge.
- **Fitting one screen**: shrink the drawing first (down to 150pt), then the chart (down to 64pt mini); never shrink type or the 22pt margin.

## 9. Agent Prompt Guide

### Iteration Guide
1. Page ice white `#F5F8FA`; cards pure white, 8pt corners, one soft shadow, no border
2. Titles in two weights — Bold key word, Light remainder; nothing else above 17pt except a figure
3. Teal only as: one button, progress, active tab, done ticks, one bar, icon fills, one drawing piece
4. Buttons are 6pt-radius full-width slabs; pastels fill whole rows or tiles of equal siblings
5. Selected or current = 1.5pt Ink outline + Bold label; icons are two-tone
6. One large contour drawing per screen — line, white fills, pale disc, ground line, one teal piece
7. A component the reference screens lack is assembled from white card + pastel fill + teal slab + ink outline
