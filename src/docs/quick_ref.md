# Quick reference: imports & methods

## Imports: what comes from where

| Need | Import |
|---|---|
| deque, Counter, defaultdict, OrderedDict, namedtuple | `from collections import deque, Counter, defaultdict, OrderedDict` |
| heap | `import heapq` |
| cache / memo | `from functools import cache, lru_cache, reduce, partial` |
| counter for ids/seq, combos | `from itertools import count, groupby, chain, combinations, permutations, accumulate` |
| binary search | `from bisect import bisect_left, bisect_right, insort` |
| dataclass | `from dataclasses import dataclass, field` |
| types | `from typing import Optional, Iterable, Iterator, Callable, Any` (3.9+: use `list[int]`, `dict[str, int]`) |
| time | `import time` → `time.monotonic()` (durations/TTL), `time.time()` (wall clock) |
| locks / threads | `import threading` → `threading.Lock()`; `from concurrent.futures import ThreadPoolExecutor` |
| async | `import asyncio` |
| ABC | `from abc import ABC, abstractmethod` |
| enum | `from enum import Enum` |
| regex | `import re` |
| json | `import json` → `json.dumps(obj)`, `json.loads(s)` |
| hashing | `import hashlib` → `hashlib.sha256(s.encode()).hexdigest()` |
| tests | `import pytest` → `pytest.raises(ValueError)`, `@pytest.mark.parametrize` |
| infinity | no import: `float("inf")` (or `math.inf`) |

## list

| Op | Code | Cost |
|---|---|---|
| add end / remove end | `a.append(x)`, `a.pop()` | O(1) |
| remove front | `a.pop(0)` (slow, use deque) | O(n) |
| insert / remove value | `a.insert(i, x)`, `a.remove(x)` | O(n) |
| add many | `a.extend(other)` | O(k) |
| find | `x in a`, `a.index(x)`, `a.count(x)` | O(n) |
| sort in place / copy | `a.sort(key=..., reverse=True)`, `sorted(a)` | O(n log n) |
| reverse | `a.reverse()`, `a[::-1]` | O(n) |
| slice | `a[i:j]`, `a[-1]`, `a[::2]` | O(k) |
| init | `[0] * n`, `[[0] * c for _ in range(r)]` (NOT `[[0]*c]*r`) | |

## dict

| Op | Code |
|---|---|
| empty | `{}` or `dict()` |
| get with default | `d.get(k)`, `d.get(k, 0)` |
| set if missing | `d.setdefault(k, []).append(x)` |
| remove | `del d[k]` (KeyError), `d.pop(k, None)` (safe) |
| loop | `for k, v in d.items()`, `d.keys()`, `d.values()` |
| merge | `d.update(other)`, `{**a, **b}`, `a \| b` |
| comprehension | `{k: v for k, v in pairs}` |
| sort by value | `sorted(d.items(), key=lambda kv: kv[1], reverse=True)` |

Keeps insertion order (3.7+). Keys must be hashable (no lists).

## set

| Op | Code |
|---|---|
| empty | `set()` (`{}` is a dict!) |
| add / remove | `s.add(x)`, `s.discard(x)` (safe), `s.remove(x)` (KeyError) |
| ops | `a \| b`, `a & b`, `a - b`, `a ^ b` |
| check | `x in s` O(1) |

## deque (`from collections import deque`)

| Op | Code | Cost |
|---|---|---|
| create | `deque()`, `deque(maxlen=3)` (drops oldest) | |
| right end | `q.append(x)`, `q.pop()` | O(1) |
| left end | `q.appendleft(x)`, `q.popleft()` | O(1) |
| peek | `q[0]` (left), `q[-1]` (right) | O(1) |
| other | `q.rotate(1)`, `q.extend(xs)`, `len(q)` | |

⚠️ There is **no `popright`**: it is just `pop()`. Don't mutate a deque while iterating over it.
Sliding window: `while q and q[0] <= now - window: q.popleft()`

## OrderedDict (LRU)

| Op | Code |
|---|---|
| mark as recent | `od.move_to_end(k)` |
| evict oldest | `od.popitem(last=False)` |
| evict newest | `od.popitem()` |

Assigning to an existing key does NOT move it: call `move_to_end`.

## Counter / defaultdict

```python
c = Counter("banana")         # {'a': 3, 'n': 2, 'b': 1}
c.most_common(2)              # [('a', 3), ('n', 2)]
c["z"]                        # 0, no KeyError
c.update(["a", "b"])          # add counts

g = defaultdict(list); g[k].append(x)
n = defaultdict(int);  n[k] += 1
```

## heapq (min-heap on a plain list)

| Op | Code | Cost |
|---|---|---|
| push / pop smallest | `heapq.heappush(h, x)`, `heapq.heappop(h)` | O(log n) |
| peek | `h[0]` | O(1) |
| list → heap | `heapq.heapify(a)` | O(n) |
| top k | `heapq.nlargest(k, a, key=...)`, `heapq.nsmallest(k, a)` | O(n log k) |

Max-heap: push `-x`. Ties: `(priority, next(seq), payload)` with `seq = itertools.count()`.

## str

| Op | Code |
|---|---|
| split / join | `s.split()`, `s.split(",")`, `" ".join(parts)` |
| clean | `s.strip()`, `s.lower()`, `s.upper()`, `s.replace(a, b)` |
| check | `s.startswith(p)`, `s.endswith(p)`, `s.isdigit()`, `s.isalpha()`, `sub in s` |
| find | `s.find(sub)` (-1), `s.index(sub)` (ValueError), `s.count(sub)` |
| format | `f"{x:.2f}"`, `f"{n:,}"`, `f"{name!r}"`, `f"{x:>5}"` |
| chars | `ord("a")`, `chr(97)`, `list(s)`, `s[::-1]` |

Strings are immutable: build a list, then `"".join(...)`.

## Built-ins worth remembering

`enumerate(a, start=1)`, `zip(a, b)`, `sorted(a, key=len)`, `min(a, key=...)`, `max(a, default=0)`, `sum(a)`, `any(...)`, `all(...)`, `reversed(a)`, `range(n-1, -1, -1)`, `divmod(a, b)`, `abs`, `round(x, 2)`, `isinstance(x, (int, float))`, `map`, `filter`, `iter`/`next(it, default)`

## Patterns

```python
from functools import cache
@cache                        # == lru_cache(maxsize=None); plain lru_cache = 128 entries
def f(i): ...

@dataclass(frozen=True)       # hashable, immutable
class Job:
    id: str
    tags: list[str] = field(default_factory=list)   # never `= []`

with self.lock:               # read-modify-write under a lock
    self.count += 1

try:
    x = int(s)
except ValueError as e:
    raise ConfigError("bad port") from e
else:
    use(x)
finally:
    cleanup()

def f(x, items=None):         # never items=[]
    items = items if items is not None else []
```

## Complexity one-liners

dict/set get/add/in: O(1) · list append/pop: O(1) · list pop(0)/insert/in: O(n) · deque both ends: O(1) · heap push/pop: O(log n) · sort: O(n log n) · bisect: O(log n) · DP = states × work per state
