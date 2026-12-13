# Design

Visual system for the Expenses Tracker: **Money pages**, the money section of a weekend newspaper. Salmon paper and ink by day, a warm night edition after dark. Chosen by the owner from three directions (Money pages, Banknote, Riso print) against the previous grey, Apple-default look, which read as having no personality. See [PRODUCT.md](PRODUCT.md) for users, principles and accessibility commitments.

Source of truth for values: `apps/web/src/styles/app.css`. This file explains the rules; the CSS holds the numbers.

## What the world contributes

This is a working tool (Impeccable's *Operate* mode), so the world lends four things only: **type, palette, density and one signature move**. Layout, navigation (sidebar on desktop, tab bar plus More sheet on phones) and controls stay the platform's standard ones.

## Signature move

**The figure inside the sentence.** The dashboard opens with a lede, not a tile: "You have **€6,142.11** left this month, up 227% on November." The amount is set large in Fraunces in the middle of the sentence. Charts are annotated the way a paper annotates them: lines are named where they end ("Today · €2,257.89", "Last month · €1,720.44"), so they need no legend. The dashboard subtitle is the dateline ("Sunday 13 December").

Use the sentence form only where one number is the story (the dashboard hero). Elsewhere, a section title and a figure are enough.

## Structure: rules, not cards

- A **section** opens with a 2px ink rule (`section-rule` utility, or the `Card` component) and sits flush to the page gutter. No rounded boxes, no fills, no shadows.
- Items inside a section are separated by **hairlines** (`border-border`). `Card item` gives one entry in a list of cards a hairline instead of the ink rule.
- Never put a box inside a section. Split columns with a vertical hairline (`divide-x divide-border`).
- Floating surfaces (menus, popovers, dialogs, tooltips) are the only lifted elements: `bg-popover` (a lighter paper) with the `shadow-popover` hairline and soft drop shadow.

## Color

Paper and ink, warm in both themes. All text pairs are at least 4.5:1, checked by script.

| Role | Light | Dark (night edition) |
|---|---|---|
| Paper (`--background`, `--card`) | `#fff1e5` | `#1a1714` |
| Lifted paper (`--popover`) | `#fff8f2` | `#2a2520` |
| Nav layer (`--sidebar`) | `#f9e6d6` | `#14110f` |
| Ink (`--foreground`, `--rule`) | `#33302e` (11.8:1) | `#f2e6da` (14.5:1) |
| Secondary text (`--muted-foreground`) | `#66605c` (5.6:1) | `#b3a79b` (7.6:1) |
| Links, focus, selection (`--primary`) | oxford `#0f5499` (6.9:1) | `#8cb8ec` (8.7:1) |
| Primary button fill (`--primary-solid`) | ink `#33302e`, paper text | paper `#f2e6da`, ink text |
| Income / gain | `#0a6b45` (5.9:1) | `#5fcb95` |
| Expense / loss | claret `#a50e3f` (6.9:1) | `#ff8aa6` |
| Investment | `#9a4a00` | `#f0a65a` |
| Hairline (`--border`) | `#e6d9ce` | `#3a332d` |

Rules:
- Primary buttons are ink, not a brand color: the page's accent is the ink itself. Oxford blue is reserved for links, focus and selection.
- Gain and loss are words and signs first ("up", "+", "−", arrows); color confirms them, never carries them alone.
- No tinted pills for trends. A trend is colored text with an arrow.

### Chart palette

Categorical, fixed order, never cycled. Validated with the dataviz skill's validator against each paper: lightness band, chroma floor, CVD separation and normal-vision floor all pass, and every slot is at least 3:1 against its surface.

| Slot | Light (on `#fff1e5`) | Dark (on `#1a1714`) |
|---|---|---|
| 1 | `#2867b2` | `#5b9be6` |
| 2 | `#d3602b` | `#e97a45` |
| 3 | `#008c80` | `#1fb5a5` |
| 4 | `#a98000` | `#c2901a` |
| 5 | `#c24d7c` | `#e072a0` |
| 6 | `#4f8c1e` | `#63a833` |
| 7 | `#7058c4` | `#9a86ec` |
| 8 | `#c73b3b` | `#eb6767` |

Lines are 2px with no area wash (a wash turns muddy on paper). Reference series are dashed in secondary ink. The baseline axis is ink; gridlines are faint (`--grid`). Category color presets in the category form use these slots.

## Typography

Two families with distinct jobs.

- **Fraunces** (variable, optical sizes) for headlines and big figures. `text-large-title`, `text-title-2`, `text-title-3` and `text-headline` all set Fraunces 600. Big figures use the `font-figure` utility (Fraunces 500) plus `proportional-nums` and negative tracking stated at the call site.
- **Instrument Sans** (variable) for everything else: interface text, labels, body, and every column of numbers, with `tabular-nums` so columns align.

Rules:
- Serif for what you read as a headline; sans for what you scan or operate.
- Figures in lists and tables are never Fraunces. Fraunces numerals are proportional and won't align.
- Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`.
- No uppercase eyebrow labels above headings.

## Shape and motion

- Radius is small and squared (`--radius: 0.375rem`). Buttons are `rounded-md`, not pills.
- Motion is 150–250ms ease-out and only signals a change of state (a menu opening, the privacy icon swapping). Nothing counts up on load; nothing animates for decoration.
- `prefers-reduced-motion` collapses all motion.

## Navigation

- Tab bar: paper with a 2px ink rule on top. The active tab is ink and semibold; inactive tabs are secondary ink.
- More sheet: plain ink icons (no colored iOS-style tiles), sections titled in Fraunces.
- Sidebar: the nav paper layer, section names in Fraunces under a thin ink rule.

## Don'ts

- No cards inside sections, no rounded tinted boxes for figures.
- No gradients, glows or neon (PRODUCT.md anti-reference).
- Don't use the ink rule for items inside a list; that's what hairlines are for.
- Don't introduce a third typeface or a brand hue outside the tables above without updating this file.
