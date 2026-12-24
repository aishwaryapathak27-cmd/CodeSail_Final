# CodeSail IDE integration

The original CodeSail application remains the main app shell. The separate Monaco IDE UI has been integrated as a reusable student workspace with two entry modes:

- **Solve mode**: `/student/ide` — opens the IDE with a problem statement and submit action.
- **Free practice mode**: `/student/ide/practice` — opens the same IDE without the problem panel.

The Practice page now includes an “Open Free IDE” action. Both modes use the CodeSail logo/header and the existing blue/white CodeSail visual theme. Code is saved separately per mode in browser localStorage.

## Setup

From this folder run:

```bash
npm install
npm run dev
```

`@monaco-editor/react` was added to `package.json`.

## Important integration boundary

The provided standalone IDE had placeholder Run/Submit handlers and sample test data. The integrated UI keeps Run/Submit as UI actions but does not invent a backend contract. Connect `runCode` and the Submit button in `src/components/IDEWorkspace.tsx` to the existing CodeSail execution/submission services before treating execution or grading as live.
