# V1 Revision

Phone-first, offline revision app for a V1 interview (Python code review + live coding).

- **Learn**: the full theory (final revision sheet, modules 1–3, interview intel, V2 playbook, DP extras) with search and contents.
- **Cards**: 156 flashcards in 10 decks with simple spaced repetition (3 boxes = mastered).
- **Quiz**: 48 "what does this print?" / Big-O / review-trap questions, with streaks and a mistakes deck.
- **Practice**: the 9 exercises (brief, clarifying questions, hint ladder, junior code, solution, talk track), 4 bug hunts (tap the buggy lines, then see the ranked findings), and 43 module drills with a reveal-the-solution button.

No build step, no framework, no network after the first load (service worker). Progress is stored in `localStorage` on the device.

## Update content
```bash
python3 build.py /path/to/prep-kit   # re-reads the prep kit into data/content.js
# edit data/study.js for cards / quiz / hunts / exercise guides, src/docs/*.md for hand-written docs
# bump CACHE_VERSION in sw.js, commit, push
```

## Run locally
```bash
python3 -m http.server 8000   # then open http://localhost:8000
```
