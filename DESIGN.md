# NAWI TestLab design system: Instrument panel

The app looks like the bench instrument it reports on: graphite casing, one orange control colour,
a pale green readout, square edges and dense tables. Lab staff use it for routine work, so clarity
comes before decoration. Source of truth: `src/app/globals.css`.

## Colour

| Token | Value | Use |
| --- | --- | --- |
| `background` | `#e6e8e6` | Page |
| `card` | `#ffffff` | Panels, tables, popovers |
| `foreground` | `#14171a` | Text |
| `muted-foreground` | `#4f565a` | Secondary text |
| `secondary` | `#d5d8d5` | Panel header bars |
| `muted` / `accent` | `#eef0ee` | Quiet fills, hover |
| `primary` | `#ff6a1a` | The main action, active navigation, the row marker. Text on it is `#111111` |
| `destructive` | `#c8102e` | Fail, rejected, delete |
| `graphite` | `#1b1e21` | Sidebar, login panel, pass and approved badges |
| `graphite-2` | `#2c3034` | Raised surface on graphite |
| `readout` | `#c9f2a8` | Readings and verdicts on graphite only, never on white |
| `border` / `input` | `#c5c9c6` / `#9da29f` | Rules and field outlines |
| `ring` | `#c2410c` | Keyboard focus |

Charts use `chart-1` to `chart-5`: `#14171a`, `#ff6a1a`, `#3f7d3a`, `#c8102e`, `#8a9095`.

## Type

- **IBM Plex Sans** (400, 500, 600, 700) for everything written.
- **IBM Plex Mono** (400, 600) for readings, serial and report numbers, and status badges.
- Page title: 24px bold. `h1` and `h2` are uppercase with 0.02em tracking.
- Panel title: 12px semibold, uppercase, widest tracking.
- Field label: 12px medium, uppercase. Body and table text: 14px.

## Shape and layout

- Corner radius is **0**. No drop shadows on panels; separate with 1px borders.
- Sidebar 208px (56px collapsed), content up to 1280px, page padding 12px (24px from 768px).
- Panels: `Panel` in `components/common.tsx`, header bar plus 12px body.
- Buttons 32px high (28px small, 36px large).
- Under 768px the sidebar becomes a drawer. Wide tables scroll inside their panel.

## Components

Reuse `PageHeader`, `Panel`, `Pill`, `Field` and `Empty` from `components/common.tsx`.
Status is always a word in a `Pill`, never colour alone.

## Motion

- Easing `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`; drawer `--ease-drawer`.
- Interface motion stays under 300ms. Buttons press to 0.97.
- Longer motion is kept for the login scale and the dashboard: its travelling-ruler banner,
  staggered charts, and cards that lift with an orange glow (`.banner`, `.lift`).
- Animate `transform`, `opacity`, `translate` and `scale`. With reduced motion, keep fades and drop movement.
- Do not add motion to data people are typing or reading.

## Do not

- Round corners, add glass effects, or introduce a second accent colour. The only gradient is the
  orange glow in the dashboard banner.
- Use orange for anything that is not an action or the current location.
- Change the printed report sheet to match screen styling. It is an A4 document.
