# AUTH-02 design assets

- `eye.svg`: Figma node `10463:5430`, exported through get_design_context from AUTH-02 `10463:5413`. Intrinsic size 18×18px; no path edits.
- `Inter-Regular.woff2`, `Inter-Bold.woff2`: [official Inter v3.19](https://github.com/rsms/inter/tree/v3.19/docs/font-files). Distributed unmodified with `Inter-LICENSE.txt` (SIL Open Font License).
- CSS registers these fonts as **Auth02 Inter**, used only inside `.admin-login`. It does not register a global `Inter` family that would change existing shared UI or student login.
- Figma specifies Inter, not its release version. v3.19 was selected by comparing the actual browser's 24px Bold `PIN` advance (39.92px) against the 40px Figma text box. This version choice is an implementation decision, not a version claimed by Figma.
