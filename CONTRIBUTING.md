# Contributing

Thanks for helping improve Browser Tab Renamer Extension.

## Local Setup

```bash
npm install
npm run lint
npm test
npm run build
```

Load `dist` as an unpacked extension after building.

## Pull Requests

- Keep permissions minimal.
- Avoid analytics, tracking, backend calls, or remote sync.
- Add tests for storage or shared utility changes.
- Update `docs/manual-testing.md` when browser behavior changes.
- Keep popup UI small and usable in a narrow extension window.

## Commit Style

Use short conventional commit messages when practical:

```text
feat: add label export action
fix: handle restricted extension pages
docs: clarify Edge install steps
```

