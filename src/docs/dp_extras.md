# DP extras: LCS, edit distance, character-level stutters

These three come straight out of the reported V1: the junior's code was an **LCS** table, a likely follow-up is "what if ASR mishears words?" (**edit distance**), and the clarifying question they expect is "word or **character** level?".

---

## LCS (longest common subsequence)

**What it answers:** the longest sequence of items that appears in both inputs **in order, not necessarily contiguous**.

**Table:** `dp[i][j]` = LCS length of `a[:i]` and `b[:j]`. Use an **(n+1) × (m+1)** table so row 0 / column 0 mean "empty prefix" and `i-1` / `j-1` never go negative (the junior's bug: index -1 silently wraps to the last element).

**Recurrence:**
- `a[i-1] == b[j-1]` → `dp[i][j] = dp[i-1][j-1] + 1`
- otherwise → `dp[i][j] = max(dp[i-1][j], dp[i][j-1])`

```python
def lcs_length(a, b):
    n, m = len(a), len(b)
    dp = [[0] * (m + 1) for _ in range(n + 1)]   # NOT [[0] * (m + 1)] * (n + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            if a[i - 1] == b[j - 1]:
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    return dp[n][m]


def lcs(a, b):
    """Reconstruct one LCS by walking back from dp[n][m]."""
    n, m = len(a), len(b)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            dp[i][j] = dp[i-1][j-1] + 1 if a[i-1] == b[j-1] else max(dp[i-1][j], dp[i][j-1])
    out, i, j = [], n, m
    while i > 0 and j > 0:
        if a[i - 1] == b[j - 1]:
            out.append(a[i - 1]); i -= 1; j -= 1
        elif dp[i - 1][j] >= dp[i][j - 1]:
            i -= 1
        else:
            j -= 1
    return out[::-1]
```

- `lcs_length("ABCBDAB", "BDCABA") == 4`
- `lcs("book an air ticket".split(), "book an an ticket".split()) == ["book", "an", "ticket"]`: this is exactly why **LCS ≠ spoken prefix**: it picks up "ticket" after the gap.

**Complexity:** O(n·m) time and space. Length only: keep two rows → O(min(n, m)) space.

**Review checklist for an LCS PR:** padded table? aliased rows (`[[0]*m]*n`)? reconstruction indices consistent (`i-1`/`j-1` everywhere)? `split()` vs `split(" ")`? and is LCS even the right abstraction?

---

## Edit distance (Levenshtein)

**What it answers:** the fewest **insert / delete / replace** operations to turn `a` into `b`. Use it when ASR can **drop or mishear** words, so exact matching (two pointers) no longer works.

**Table:** `dp[i][j]` = edit distance between `a[:i]` and `b[:j]`.
- Base: `dp[i][0] = i` (delete everything), `dp[0][j] = j` (insert everything).
- Equal → `dp[i][j] = dp[i-1][j-1]`
- Different → `1 + min(dp[i-1][j]` (delete), `dp[i][j-1]` (insert), `dp[i-1][j-1]` (replace)`)`

```python
def edit_distance(a, b):
    n, m = len(a), len(b)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        dp[i][0] = i
    for j in range(m + 1):
        dp[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            if a[i - 1] == b[j - 1]:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                dp[i][j] = 1 + min(dp[i - 1][j],      # delete a[i-1]
                                   dp[i][j - 1],      # insert b[j-1]
                                   dp[i - 1][j - 1])  # replace
    return dp[n][m]
```

- `edit_distance("kitten", "sitting") == 3`, `edit_distance("flaw", "lawn") == 2`
- Works on **lists of words** too: `edit_distance(script.split(), transcript.split())`.

**Complexity:** O(n·m). **Speed-up for alignment (banded DP):** script and transcript stay close to the diagonal, so only fill cells with `|i - j| <= k`. That's O(n·k) instead of O(n·m). If the distance exceeds k, widen the band or flag the turn.

**To get the spoken prefix with errors:** align with edit distance, walk back the operations, and return the longest script prefix whose words were matched or substituted (with a threshold), instead of exact matches only.

---

## ex5 follow-up: stutters inside a word ("I c-can help")

Word-level two pointers compare whole tokens, so `"c-can"` never equals `"can"` and the prefix stops at `"I"`. Two ways to fix it:

**Option A: normalise, then reuse the word-level algorithm (clearest).** Remove stutter fragments `x-` when the next word starts with them:

```python
import re

def collapse_stutters(text):
    """'I c-c-can help' -> 'I can help'. Keeps real hyphenated words like 'well-known'."""
    return re.sub(r"\b(\w+)-(?=\1)", "", text, flags=re.I)

def spoken_prefix_words(want, spoken):
    w, i = want.split(), 0
    for tok in collapse_stutters(spoken).split():
        if i < len(w) and tok == w[i]:
            i += 1
    return " ".join(w[:i])
```

**Option B: character-level greedy match, then cut back to a whole word.** Under the guarantee "the transcript only ADDS repetitions", walking the transcript character by character and advancing on matches finds the delivered prefix. Then return only complete words:

```python
def spoken_prefix_chars(want, spoken):
    i = 0
    for ch in spoken:
        if i < len(want) and ch == want[i]:
            i += 1
    if i == len(want) or want[i] == " ":
        return want[:i].rstrip()
    return want[:i].rsplit(" ", 1)[0] if " " in want[:i] else ""
```

- `spoken_prefix_chars("I can help you book", "I c-can help") == "I can help"`
- `spoken_prefix_chars("I can help you book", "I c-can he") == "I can"` (partial "he" doesn't count)

**Trade-offs to say out loud:** B is O(len(want) + len(spoken)) and handles any character-level repetition, but it's **too permissive** if the guarantee breaks (it can skip letters and "match" words that weren't really said, e.g. "scan" contains "can"). A is stricter and easier to test, but only handles the `x-` stutter pattern. Ask which the interviewer wants, and whether a **partial last word** counts.

**Edge cases:** empty transcript, transcript == script, stutter on the first or last word, repeated words in the script itself ("that that"), case and punctuation (normalise both sides the same way).
