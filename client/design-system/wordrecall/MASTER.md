# WordRecall Studio

A warm, modern English learning studio for adult learners. This replaces the
previous indigo identity under the user's authorization to redesign the visual
experience while preserving every study workflow.

## Visual direction

- Paper background `#F7F7F0`, forest text `#1B3028`, deep teal primary `#215747`.
- Dark feature panels `#173F35` with white headings and muted light text.
- Fresh lime `#DDF49A` for the main review action; peach and lilac for supporting
  progress and learning surfaces. Accent colors do not replace status labels.
- System sans-serif for navigation, reading, and controls. Georgia supplies the
  editorial display voice on the Home feature and authentication introduction.
- Strong type hierarchy, generous space, rounded panels, quiet borders, and
  pill-shaped feature actions. Keep exercise text easy to read.
- Original vector book artwork in `learning-studio.svg`; existing UI SVGs share
  the new palette. No external fonts, image requests, or new dependencies.

## Layout

- Web uses a 248px independently scrollable sidebar from 1000px, with a small
  contextual header above the workspace. Mobile retains five bottom destinations.
- Home can expand to 1280px. Its two-column sections use the available content
  width after accounting for the sidebar.
- Study pages use a focused 900px reading container. PTE Learn and Practice
  settings become two separate panels on a wide desktop.
- Authentication combines a dark illustrated introduction with a white form at
  1000px. Smaller screens and reauthentication show the focused form.
- Preserve keyboard focus, skip navigation, accessible labels, form feedback,
  and touch targets. New transitions respect reduced motion.

## Invariants

API responses own progress counts, learning content, grading, and schedules.
Preserve all routes, saved-word filters, answer modes, pronunciation, retry,
session completion, authentication, and account-deletion confirmation.
Never insert sample data into application screens.

## Skill guidance

The generic education search still returned child-focused claymorphism. The
verified `minimalism-and-swiss-style` result supports the clear grid, strong
hierarchy, whitespace, and contrast used here. The warm palette and editorial
accent are deliberate product-specific art direction.

## Verification

Run typecheck, lint, formatting, existing unit/component tests, and a web export.
Inspect every route at phone and desktop widths, plus tablet and landscape
layouts with dark system preference and reduced motion enabled. Browser fixtures
must remain outside production source.
