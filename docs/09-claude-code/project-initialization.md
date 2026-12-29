# Project initialization

Do these steps one by one.

**1. Install** Git, Node 24, Docker Desktop, Flutter (stable), Claude Code. For iPhone builds you need a Mac with Xcode.

**2. Make the project.**
```bash
mkdir pizzeria && cd pizzeria && git init
```

**3. Unzip this package** and rename the folder to `docs` inside `pizzeria`.

**4. Copy the rules to the top.**
```bash
cp docs/09-claude-code/CLAUDE.md CLAUDE.md
printf 'docs/01-reference-analysis/screenshots/\ndocs/01-reference-analysis/animation-frames/\n' > .gitignore
git add . && git commit -m "docs: engineering blueprint"
```
The second line keeps the video pictures off GitHub. They are not ours to publish.

**5. Answer** the questions marked "now" in `docs/OPEN-DECISIONS.md`.

**6. Start Claude Code** in the folder:
```bash
claude
```

**7. Paste** the prompt from `docs/09-claude-code/prompts/phase-01-repository-and-tools.md`.

**8. After each phase:** read the summary, try it yourself, commit, start a **new** session, paste the next prompt.
