# Moving EarnDuel to Claude Code

This folder is the whole project: the source, the build scripts, the tests, the doc sources and the current files.
`CLAUDE.md` tells Claude Code how to work on it, and Claude Code reads it automatically every session.
`docs/HANDOFF.md` is where things stand.

## 1. Put the folder somewhere permanent

Unzip `earnduel-project.zip` into a folder you'll keep, for example `Documents/earnduel`. Avoid spaces in the folder
name. On Windows, a folder inside WSL works best.

## 2. Open it in Claude Code

- **Desktop app:** open the Claude app, click the **Code** tab, choose **Local**, click **Select folder**, and pick the
  `earnduel` folder.
- **Terminal:** open a terminal in the `earnduel` folder and run `claude`.

Claude Code needs a paid Claude plan (Pro, Max, Team or Enterprise).

## 3. Send this as your first message

> Read CLAUDE.md and docs/HANDOFF.md. Then set the project up on this machine: run setup_paths.py, install
> Playwright and Chromium, put the project under git with a first commit, rebuild V7 and confirm it matches
> outputs/perch-producer-v7.html. Then run the first-time walk at 2000×722 and show me the screenshots.
> Then start on "Open, in order" from the handoff, one item at a time, and tell me what you find before changing things.

From then on, talk to it as you did here. Your standing rules (update the docs every time, Figma first for new
designs, update the valuation every ship, log every overlay choice, R270, test as a first-timer) are in `CLAUDE.md`,
so you don't need to repeat them.

## If something goes wrong

- **"No such file" errors:** run `python3 setup_paths.py` again. It fixes the paths after a move.
- **Tests timing out:** run one suite at a time. Two browsers at once slow each other down.

Claude Code docs: [Desktop quickstart](https://code.claude.com/docs/en/desktop-quickstart) ·
[How Claude remembers your project (CLAUDE.md)](https://code.claude.com/docs/en/memory)
