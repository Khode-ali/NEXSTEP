# NEXSTEP — Design System

## Tokens (§4.2, centralized in `src/app/globals.css` CSS variables + Tailwind mapping)
| Token | Dark | Light |
|---|---|---|
| --bg | #0B0D12 | #F7F8FA |
| --bg-2 | #11151D | #FFFFFF |
| --surface | #171C26 | #FFFFFF |
| --surface-2 | #1D2431 | #EEF0F5 |
| --border | #252C38 | #DFE3EB |
| --accent | #7C8CFF | #5B6CF0 |
| --accent-2 / success | #38CFA3 | #159E79 |
| --text | #F4F6FA | #14181F |
| --muted | #929BAA | #5C6575 |
| --warning | #F5B84B | #B97E10 |
| --error | #EF6262 | #D64545 |

Themes: dark (default), light, system — persisted per user + localStorage for pre-login. No arbitrary colors in components; status colors always paired with text/icon (never color alone).

## Typography
Inter Variable (en) + Vazirmatn Variable (fa) via Fontsource, system fallbacks. Scale: display 40/44, h1 28, h2 20, h3 16, body 14–15, small 13, meta 12. Mono for numbers/IDs/dates where tabular clarity helps.

## Layout
Desktop: fixed left sidebar (collapsible labels on tablet), main content max-w ~1280, contextual panels inline. Mobile: top bar + bottom navigation, touch targets ≥40px, no horizontal overflow, dialogs become full-width sheets. RTL: `dir=rtl` flips layout via logical CSS properties/Tailwind rtl variants where needed.

## Components (`src/components/ui.tsx`)
Button (primary/ghost/danger/outline, sizes, loading), Input/Textarea/Select with labels + error text, Card, Badge (status/priority), ProgressBar + ring, Modal (accessible: role=dialog, aria-modal, Esc, focus), ConfirmDialog, EmptyState, Skeleton, Toast system, Tabs, Avatar, StatCard, Table/list rows, Kanban column/card, Timeline, SVG charts (bar/line/donut) with data labels.

## States & motion
Every async view: skeleton → content | empty (with real CTA) | error (with retry). Success via toasts. Transitions 120–200ms ease; `prefers-reduced-motion` disables animation. Visible focus rings (`:focus-visible`, accent outline). Radius: 8 inputs/buttons, 12 cards, 16 modals. Subtle shadows only on elevated surfaces; restrained gradients (hero accent glow only).

## Accessibility (WCAG 2.2 AA principles)
Semantic landmarks, labelled controls, keyboard-operable palette/kanban alternatives (status select on card), contrast-checked token pairs, aria-live toasts, skip-to-content link.
