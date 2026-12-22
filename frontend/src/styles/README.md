# UI-01 tokens

Source: Figma「最終調整」, inspected 2026-11-02. `tokens.css` defines values without changing global appearance. `themes.css` supplies opt-in semantic aliases on `.ui-theme[data-ui-theme="student"|"admin"]`. A theme does not grant permissions.

| Tokens | Source |
|---|---|
| `--lf-color-student-*`, `--lf-color-admin-*` | Brand/Student and Brand/Admin Paint Styles; 914 Button, student login, admin login |
| Text, background, danger, surface-dark | Text/*, Status/Danger, Surface/Dark Paint Styles; white page/input backgrounds |
| `--lf-color-border-control/login/search` | 10463:4213 / 10463:5447 / 10483:15668 respectively |
| `--lf-color-border-admin-card-figma` | #E0E0E0 on 10463:5415 |
| `--lf-color-border-admin-card-current` | #E5E4E7 from existing AdminLogin.css; intentionally preserved, not labelled a Figma value |
| `--lf-color-surface-light-gray-paint` | #F0F0F0 from Paint Style and content area 10463:1747 |
| `--lf-color-surface-light-gray-variable` | #FFFFFF from VariableID:10483:16811; conflicts with the Paint Style, no shared alias selected |
| font sizes 12/14/16/20/24/28/32/36 and weights 400/500/700/900 | Local Text Styles Caption/Badge, Body/Input, Label/Component, Heading/H3, Section/H2, Title/H1, Title/Logo |
| Japanese/Latin font families | Noto Sans JP Text Styles; Inter on login inputs 10463:5447 and buttons 10463:5458. Existing React fallback is retained; no font download added |
| letter-spacing 0 | Inspected Text Styles |
| `--lf-line-height-body-current` | Existing login CSS 1.5; Figma AUTO has no confirmed numerical equivalent |
| space 4/6/8/10/12/16/20/24/32/40/48/64/80/96 | Inspected badges, menus, fields, navigation, search, card, dialog and Button nodes; these are available values, not a forced scale |
| radius login-control/image-action/login-panel/control/badge/switch | 10463:5447 (4), 4273 (6), 5436 (8), 4213 (12), 4211 (20), 1993 (50) |
| shadow-header | 10479:13742 / 10479:14544: 0 4px 4px rgba(0,0,0,.25) |

`--ui-color-primary`, `--ui-color-primary-dark`, `--ui-color-primary-soft` resolve to the selected theme. Shared text/background/border aliases refer to common tokens. Login-local `--student-*`, `--admin-*` and danger variables keep their original names and values through aliases. No Bootstrap or legacy `:root --text/--accent/--border` value is overridden.

The development route `/ui-preview` is lazy-loaded only under `import.meta.env.DEV`, outside authentication Providers. The page imports existing `AppButton` directly, uses fixed fixture labels, and has no API imports. Its page and CSS are removed from the production build. Production keeps the existing catch-all redirect to `/login`.

During UI-01 the existing Button gallery and Props were left unchanged. UI-02 now uses these CSS tokens in AppButton while preserving the public exports and legacy variant/size names. The legacy designTokens object remains exported for compatibility; SearchArea/AdminRegisterPage are outside UI-02 and retain their copies.

UI-02 adds --lf-font-weight-semibold:600 for Inter Semi Bold on Button 16/17 (10483:16400 / 10483:16436). Button geometry, theme precedence, Figma correspondence, responsive adjustments and interaction decisions are documented in components/CustomButton.md. The preview includes all 21 Variants, actual placed overrides, explicit and inherited themes, sizes, states and native button interaction fixtures.

Unresolved: Surface/Light Gray source conflict, exact font distribution/fallback, numerical Figma AUTO line-height, and formal Hover/Focus/Disabled/Loading and tablet design rules. UI-02 explicitly documents its implementation decisions rather than treating them as Figma specifications. The preview's 960px comparison breakpoint remains a development-page layout choice.
