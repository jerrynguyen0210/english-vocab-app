# English learner pages

Extends the existing Home design across every route, including the sign-in and
sign-up aliases, Add Word's Common/PTE tabs, and collocation Learn/Practice routes.

- Study and account pages use the shared 900px reading container, 36px page
  titles, 16px body text, 20px section headings, and 54px primary controls.
- Shared styles live in `LearningStyles` in `src/constants/wordwell-theme.ts`.
  Local styles supply layout and semantic success/error colors.
- Keep API content, grading, saved words, session state, and review schedules intact.
- Explain word families, collocations, and spaced review in context. Keep task
  instructions close to the input or question, using short sentences.
- Authentication uses a two-column introduction and form from 1000px on web;
  smaller screens and reauthentication use a single form card. Preserve autofill,
  password visibility, inline validation, and pending states.
- Word search retains filters and exposes search, loading, result, and retry states.
- Review preparation separates word selection and time settings. Topic search
  stays disabled and explains that it is unavailable.
- Practice pages keep progress, pronunciation, answer feedback, and the next action
  visible in reading order. Progress bars expose accessible values.
- Account settings distinguish sign-out from permanent deletion. The existing
  confirmation dialog remains required before any account deletion.
- Teacher selection uses the existing SVG family instead of an emoji.

The skill's initial plain-language search had no match. Its follow-up UX search
verified heading clarity, announced errors, and inline field errors. Learner copy
uses general plain-language guidance; it is not represented as a dataset match.
