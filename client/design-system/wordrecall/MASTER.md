# WordRecall learning interface

The ui-ux-pro-max education searches returned child-oriented claymorphism and
marketing layouts, which do not fit this adult vocabulary and PTE study app.
This implementation uses general accessibility and responsive-layout guidance
from the skill, with the existing Wordwell palette and SVG icon family.

- Keep semantic colors in `src/constants/wordwell-theme.ts`.
- Use system sans-serif fonts without network font dependencies.
- Use a 4/8px spacing rhythm, 16px body text, and 12px minimum supporting text.
- Use quiet bordered white surfaces, indigo emphasis, and green learning hints.
- Keep one primary action on Home: start a review. Secondary cards open Add and PTE.
- Show server-provided counts; never substitute sample progress for missing data.
- Home uses a 1120px content container and two columns from 900px.
- Web navigation stays visible: header links from 900px, bottom tabs below it.
- Retain focused single-column forms for study tasks and mobile navigation on native.
- Preserve browser link behavior, visible focus, a skip link, navigation/main landmarks,
  text wrapping, and 44px minimum action targets. New web interactions need no motion.
- Preserve the proportional two-column Learned today / Total chart and its accessible summary.

Validation: run client typecheck, lint, formatting checks, component/unit tests,
and a web export. Check browser layouts at 375, 768, 1024, and 1440px, including
landscape and keyboard navigation, when a browser is available.
