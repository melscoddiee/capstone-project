# Styles Structure

Global Tailwind directives and the small application foundation remain in
`src/index.css`. Feature styles are loaded explicitly from `src/main.jsx` so
their cascade order is visible and predictable.

## Base

- `base/dark-theme.css`: shared dark-mode overrides.
- `base/motion.css`: global animations and reduced-motion behavior.

## Mobile

- `mobile/foundation.css`: mobile theme variables, shell, header, navigation,
  shared content, inputs, and buttons.
- `mobile/dashboard.css`: driver dashboard home.
- `mobile/onboarding.css`: registration step form.
- `mobile/waiting-approval.css`: pending driver workspace and checklist.
- `mobile/route.css`: route and timeline base styles.
- `mobile/history.css`: route history and date picker.
- `mobile/notifications.css`: notification list.
- `mobile/profile.css`: driver profile and shared late content spacing.
- `mobile/route-responsive.css`: final responsive route composition.
- `mobile/route-actions.css`: sticky and external route action controls.
- `mobile/refinements.css`: final compact surfaces, fixed headers, and subtle
  accent treatments shared across mobile driver pages.
- `mobile/vendor-dashboard.css`: clean mobile vendor dashboard, priority task,
  account completeness, and vendor bottom navigation tuning.

Keep the import order in `src/main.jsx`. Some later files intentionally refine
earlier mobile rules, so reordering them can change the existing design.
