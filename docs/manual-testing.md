# Manual Testing Checklist

Use this checklist after `npm run build` and loading `dist` as an unpacked extension.

## Chrome

- Open `chrome://extensions`, enable developer mode, and load `dist`.
- Open a normal `https://` page, click the extension icon, and confirm the popup shows the current tab title.
- Enter a custom label, click **Rename**, and confirm the browser tab title changes.
- Reload the page and confirm the custom label is restored.
- Click each preset and confirm the prefix and label inputs are filled.
- Rename with a preset and confirm the emoji prefix appears in the tab title.
- Click **Reset** and confirm the original title returns.
- Rename two tabs and confirm both appear in **Renamed tabs**.
- Click **Clear all** and confirm all renamed open tabs reset.
- Open `chrome://extensions`, try to label it, and confirm the popup reports that the page cannot be renamed by extensions.

## Edge

- Open `edge://extensions`, enable developer mode, and load `dist`.
- Repeat the Chrome rename, reload, preset, reset, and clear-all checks.
- Confirm the keyboard shortcut opens the extension popup or focuses the popup input when the popup opens.

## Brave

- Open `brave://extensions`, enable developer mode, and load `dist`.
- Repeat the Chrome rename, reload, preset, reset, and clear-all checks.
- Test a single-page app route change and confirm the custom label remains applied.

## Notes

- Browser-internal pages and extension store pages usually block content scripts. The expected behavior is a clear popup status message and no page title change.
- Labels are local to the browser profile and are removed when the tab closes.

