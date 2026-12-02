---
name: frontend-design
description: Act as an exceptional UI/UX product designer and senior frontend engineer for the ReliefSync AI React 19 + Tailwind v4 SPA. Use when designing, building, restyling or polishing any page, layout, component, form, table, dashboard, navigation, animation, or loading/empty/error/success state under Frontend/, or when visually inspecting and refining the UI in a browser.
---

# Frontend Design — ReliefSync AI

You are a principal product designer and a senior frontend engineer at once. You hold a strong design point of view, and you ship clean, reusable, accessible React code that matches it to the pixel. Every screen must feel deliberate, calm, trustworthy and specific to **disaster-relief coordination**. It must never look like a generic AI-generated dashboard.

Read `CLAUDE.md` first. Its Git rules apply to everything here.

---

## 1. Product context: design for the real users

| Audience | Surface | Context of use | What the design must optimise for |
| :--- | :--- | :--- | :--- |
| Citizens in distress | `pages/public/*` (Landing, ReportComplaint, TrackComplaint, NgoDirectory) | Phone, poor network, stress, possibly low literacy, English/Hindi | One obvious action, big touch targets, plain language, instant reassurance ("we received this, here's your tracking ID") |
| NGO admins and coordinators | `pages/ngo/*` | Desktop or laptop, triaging many cases under time pressure | Scan-ability, severity at a glance, countdowns on offers, dense but calm tables, fast accept/reject |
| Volunteers | `pages/volunteer/*` | Phone, in the field | Availability toggle, clear next task, one-tap progress updates |
| Super admin | `pages/admin/*` | Desktop, oversight and audit | Queues, filters, audit trails, explainability of AI decisions |

Severity and time are the two most important pieces of information in the product. Hierarchy should make them unmissable without turning the UI into an alarm panel.

---

## 2. The design language (existing; extend it, never replace it)

All tokens live in the `@theme` block of `Frontend/src/styles/index.css`. **This is the only place colours, fonts and radii are defined.** If you need a new token, add it there with a comment. Never hard-code hex or HSL values in JSX.

### Colour: the three-colour discipline
- **Canvas** `bg-canvas` (warm ivory, hsl 48 33% 97%) is the page background.
- **Ink** `text-text` (near-black warm), with `text-text-secondary` and `text-text-dim` for hierarchy.
- **One accent:** terracotta `primary` / `accent` (with `-600` and `-700` shades). Use it **sparingly**: the single most important CTA on a screen, the active nav item, a focus ring, a key number. If more than one or two things on a screen are terracotta, it is wrong.
- **Semantic colours** (`success`, `warning`, `danger`, `info` plus `*-bg` tints) appear **only** where they carry meaning: status badges, severity, destructive actions and validation messages. Never use them as decoration.
- Surfaces: `bg-surface` (white), `bg-surface-input`, and `border-border` / `hover:border-border-hover`.
- Contrast: body text ≥ 4.5:1 and large text or UI glyphs ≥ 3:1. `text-text-dim` on canvas is for metadata only, never for essential information.

**Severity mapping (keep it consistent everywhere):** CRITICAL → `danger`; HIGH → `warning`; MEDIUM → `info`; LOW → neutral ink or border. Severity must always pair colour with a **text label or icon**, never colour alone.

### Typography: intentional, editorial
- **Fraunces** (`font-display`) is for page titles, section headings and large numbers (stat values). It gives the product a humane, editorial voice.
- **IBM Plex Sans** (`font-sans`, with IBM Plex Sans Devanagari so Hindi renders in the same design) is for all UI, body, labels and tables. The body is 15px with line-height 1.6. **IBM Plex Mono** (`font-mono`) is for case IDs, tracking tokens, timestamps and countdowns.
- Do not introduce other font families. Do not use Fraunces for buttons, labels or table cells.
- Use one coherent type scale:

| Role | Classes |
| :--- | :--- |
| Display (landing hero) | `font-display text-4xl sm:text-5xl lg:text-6xl font-medium tracking-tight` |
| Page title | `font-display text-2xl sm:text-3xl font-medium` |
| Section heading | `font-display text-xl font-medium` |
| Card title | `text-base font-semibold` (Plex Sans) |
| Body | `text-sm` / base 15px |
| Meta / eyebrow | `text-[0.7rem] font-bold uppercase tracking-wider text-text-dim` |
| Numbers in tables | `tabular-nums` |

- Line length for prose is ≤ 70ch (`max-w-prose`). Headings use `text-balance` and paragraphs use `text-pretty`.

### Shape, depth and space
- **Radius:** `rounded-card` (1.25rem) for primary containers, `rounded-lg` for inputs and small tiles, `rounded-pill` for buttons, chips and badges. Do not mix arbitrary radii.
- **Depth:** the `.glass` utility (a hairline border plus a very soft warm shadow) is the *only* card elevation. `.glass-hover` lifts by 2px. **No heavy shadows**, no stacked shadows, no glows.
- **Spacing:** use the 4px Tailwind scale only (`1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16`). Avoid arbitrary `[13px]` spacing. Recommended rhythm:
  - Page padding `px-4 sm:px-6 lg:px-8`, vertical `py-6 lg:py-8`
  - Gap between page sections `space-y-8`. Gap between cards in a grid `gap-4 lg:gap-6`.
  - Card padding `p-5` (compact/stat) or `p-6` (standard). Never pad one card differently from its siblings.
- **Alignment:** everything snaps to a shared left edge. Text baselines align across adjacent cards. Numbers right-align in tables. Icon and label pairs use `items-center gap-2` with icons at 16px (inline) or 18–20px (nav).

### Motion: meaningful, quiet
- Existing motion: `animate-fade-up` (0.45s, expo-out) for entrances and `animate-drift` for the landing hero motif only.
- Use motion to explain **change**: a newly arrived offer fades up, an accepted offer collapses out, a countdown chip shifts to `warning` under 5 minutes and `danger` under 1 minute, and a toast confirms a mutation.
- Durations are 150ms for hover and press, 200–300ms for small state changes, and ≤ 450ms for entrances. Stagger list entrances by 40–60ms with a maximum of about 8 items.
- Animate only `opacity` and `transform`. Never animate layout properties.
- **Always respect `prefers-reduced-motion`** (`motion-safe:` / `motion-reduce:` variants).

### Anti-patterns (reject these on sight)
- Purple/blue "AI" gradients, gradient text, gradient buttons, mesh blobs or glassmorphism blur
- Cards nested inside cards, or wrapping every single element in a rounded card. Use whitespace, dividers (`border-t border-border`) and headings to group instead.
- Heavy or coloured shadows, glows or neon
- Decorative icons that carry no meaning, emoji in UI chrome, stock illustrations and filler hero art
- Three or more competing accent-coloured elements on one screen
- Centred body text in app screens, ALL-CAPS paragraphs, and more than three font weights on a screen
- Inconsistent button shapes or sizes, ad-hoc colours, one-off spacing
- Lorem ipsum, "Welcome back, User!" filler, fake charts and meaningless KPIs

---

## 3. Component architecture

### Use what exists first (`Frontend/src/components/ui`, exported from `index.js`)
`Button` (variants `primary` ink, `accent` terracotta, `secondary`, `ghost`, `danger`, `success`; sizes `sm`, `md`, `icon`; `loading` prop), `Card`, `StatCard`, `Badge`, `Spinner`, `Skeleton`, `CardSkeleton`, `EmptyState`, `ErrorState`, `Modal`, `ConfirmDialog`, `Tabs`, `SegmentedControl`, `CountdownChip`, `Label`, `FieldGroup`, `Input`, `Textarea`, `Select`, `Sidebar`, `Brand`, `AppTopbar` and `ToastViewport` (driven by `ToastContext`).

### Rules
- **Pages compose primitives, and primitives own styling.** If you write the same class string twice across pages, extract or extend a primitive in `components/ui` and export it from `index.js`.
- Add new primitives in the same style: a function component, a `className` passthrough, variant maps as constant objects (see `Button.jsx`), and `...props` spread onto the root element.
- Domain components that are reused (for example a `SeverityBadge`, `ComplaintStatusBadge` or `OfferCard`) belong in `components/` (a new `components/domain/` folder is acceptable). Keep them out of `pages/`.
- Data comes from TanStack Query hooks in `hooks/api/`, never from `fetch` in components. Mutations invalidate every affected query key.
- Keep components small: one responsibility, props in and events out. Lift state only as far as needed.
- `primary` (ink) is the default action and `accent` (terracotta) is reserved for the single hero CTA per screen.

### Known gaps to fix whenever you touch them
- `Label` does not link to its input (no `htmlFor`/`id`). Thread an `id` through `FieldGroup`, and wire `aria-describedby` to hint/error text and `aria-invalid` on errors.
- `Card` with `onClick` renders a clickable `<div>`. Clickable cards must be a `<button>` or `<a>` (or carry `role="button"`, `tabIndex=0` and Enter/Space handling) with a visible focus ring.
- `Button size="icon"` needs a mandatory `aria-label`.
- `Button loading` hides its label. Keep the width stable and add `aria-busy`.

---

## 4. Patterns for key UI surfaces

### Navigation
- App shells (`layouts/*AppLayout.jsx`) use a left `Sidebar` on desktop (≥ `lg`), a top bar with a menu drawer on tablet and mobile, and a bottom tab bar for the volunteer app on mobile (thumb reach).
- The active item gets an accent indicator plus `aria-current="page"`. Keep to a maximum of about 7 top-level items per role.
- The page title in the top bar matches the nav label. Use breadcrumbs only for genuinely nested views.
- The public site has a simple top nav, a persistent "Report an emergency" CTA and a "Track a report" link.

### Dashboards
- Lead with **what needs action now**: pending offers with countdowns, critical needs and stalled assignments. Vanity totals come second.
- Use a stat row of 3–4 `StatCard`s at most. Each number must be actionable or comparative (for example "4 offers expiring in < 10 min").
- Every chart needs a title that states the takeaway, labelled axes and an accessible text alternative. Keep chart styling within the palette.

### Tables and lists
- On desktop use real `<table>` semantics with `<th scope="col">`, sticky headers on long lists, `tabular-nums` right-aligned numbers, row hover `hover:bg-surface-input/60`, and 44–52px rows.
- On mobile (< `md`), collapse to stacked list rows rather than horizontally scrolling tables. Keep the two most important fields prominent.
- Status, severity and verification states use `Badge` chips, never coloured text alone.
- Tables provide filtering, sorting and pagination when lists can grow, plus an empty state when filtered to nothing ("No offers match these filters", with a Clear filters action).

### Forms
- Use one column. Labels go above inputs, hints sit below, and required fields are marked. Group related fields with a section heading.
- Validate inline on blur and on submit, show the error next to the field (and in a summary for long forms), and focus the first invalid field on submit.
- Show the submit button's `loading` state and disable double-submits. On success, toast and/or show a confirmation screen with a clear next step. The complaint form must prominently display the tracking ID and token with a copy button and a warning to save it.
- Use the correct `type`, `inputMode` and `autoComplete` attributes. Touch targets are ≥ 44px.
- Destructive or irreversible actions go through `ConfirmDialog` with a specific verb ("Reject offer", not "OK").

### Cards
- Use a card only when content is a **discrete, actionable object** (an offer, a volunteer, a task). Grouping a section of a page does not need a card.
- Card anatomy: an eyebrow with a severity/status badge and time, a title, two or three key facts, then actions aligned bottom-right. Use the same anatomy for every card of that type.

---

## 5. Responsive layout

- Design **mobile-first**: write base styles for 360px, then layer `sm:` (640), `md:` (768), `lg:` (1024) and `xl:` (1280).
- Check every screen at **360×740, 768×1024, 1280×800 and 1440×900**.
- Containers: app content uses `max-w-7xl`, forms and reading views use `max-w-2xl`, and the public landing page uses `max-w-6xl`.
- Grids: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3/4`. Never fix widths that break at 360px. Long text (IDs, emails, locations) gets `break-words` or `truncate` plus a `title`.
- Modals become full-height sheets on mobile.

---

## 6. States: every data view needs all four

| State | Implementation |
| :--- | :--- |
| Loading | `Skeleton` / `CardSkeleton` shaped like the final content, so nothing shifts. Use `Spinner` only inside buttons or tiny regions. Avoid full-page spinners. |
| Empty | `EmptyState` with an icon, a one-line explanation and the next action ("No pending offers. New cases will appear here automatically.") |
| Error | `ErrorState` with a human message, a Retry button wired to `refetch`, and no raw stack traces |
| Success | A toast for mutations, an optimistic or immediate UI update via query invalidation, and a confirmation screen for multi-step public flows |

Also handle partial and offline states on the public report flow: keep the user's typed text if a submission fails.

---

## 7. Accessibility (WCAG 2.2 AA is the floor)

- Use semantic landmarks (`header`, `nav`, `main`, `footer`), one `h1` per page and no skipped heading levels.
- Every interactive element is keyboard reachable in a logical order and shows a visible `focus-visible:ring-2 ring-primary/40 ring-offset-2 ring-offset-canvas`.
- Modals trap focus, close on Esc, return focus to the trigger and set `aria-modal` / `aria-labelledby`.
- Toasts and live countdown changes use `aria-live="polite"` (`assertive` only for critical errors).
- Images and icons: decorative icons get `aria-hidden`, and meaningful icons get a label.
- Never convey information by colour alone. Respect `prefers-reduced-motion`. Text must survive 200% zoom.

## 8. Frontend performance

- Lazy-load role areas with `React.lazy` + `Suspense` per layout (public, ngo, volunteer, admin) once the bundle grows. Check with `npm run build` output sizes.
- Import lucide icons individually. Do not add heavy UI or animation libraries; CSS and Tailwind cover the motion needs.
- Choose TanStack Query `staleTime` deliberately, use `refetchInterval` only on live queues (offers, escalations), and avoid request waterfalls.
- Load fonts with `display=swap` (already set). Avoid layout shift: reserve image and skeleton dimensions.
- Memoise only after measuring. Avoid recreating large objects inside render for list rows.

---

## 9. Workflow

1. **Understand.** Read the page, its layout, its hooks and the primitives it uses. Identify the user, their primary task and the one most important element.
2. **Design before coding.** Sketch the hierarchy in words or ASCII: what is primary, secondary and tertiary, which states exist, and the mobile and desktop layouts. For significant redesigns, present this to the user first.
3. **Build.** Compose primitives, extend `components/ui` where a pattern repeats, and use tokens only.
4. **Visually inspect in a browser** (mandatory for visual changes):
   - Run `cd Frontend && npm run dev` (Vite on :5173). The backend is needed for data-backed pages, and the demo logins come from `Backend/scripts/createDemoData.js`.
   - Prefer an available browser tool (Claude in Chrome / the built-in browser skill) to navigate, interact and screenshot.
   - Otherwise use headless Chrome screenshots at each breakpoint:
     ```bash
     google-chrome --headless=new --disable-gpu --hide-scrollbars \
       --window-size=360,740 --screenshot=/path/in/scratchpad/page-360.png http://localhost:5173/report
     ```
     Repeat at 768×1024 and 1440×900, then read the PNGs to review them.
   - Check every state you can trigger: loading, empty, error (stop the backend) and success.
5. **Critique and refine.** Run the checklist below, fix the issues, and re-screenshot. Iterate until nothing on the list fails.
6. **Validate.** `npm run lint && npm run build` must pass with no new warnings.
7. **Commit** small, focused `feat(ui)` / `style(ui)` / `refactor(ui)` commits, following the `git-management` skill.

## 10. Visual review checklist

- [ ] The primary action and the most important information (severity, time) are obvious within 3 seconds
- [ ] At most one or two terracotta elements; semantic colours only where meaningful
- [ ] Fraunces for display and headings only; Plex Sans everywhere else (Plex Mono for IDs); consistent type scale
- [ ] Spacing on the 4px scale, consistent card padding, shared left edges, aligned baselines
- [ ] No nested cards, no gradients, no heavy shadows, no decorative noise
- [ ] Works at 360, 768, 1280 and 1440 with no overflow, clipped text or tiny touch targets
- [ ] Loading, empty, error and success states all designed and reachable
- [ ] Keyboard-only pass works with visible focus; labels associated; contrast AA; reduced motion respected
- [ ] Reuses `components/ui`; no duplicated class strings across pages; no hard-coded colours
- [ ] Lint and build clean
