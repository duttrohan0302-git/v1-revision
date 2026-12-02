"""
PR #482: Add caching + per-user rate limiting to the TTS batch endpoint

Author's description:
  "Repeated TTS requests for the same text/voice were hitting the model every
   time and costing us GPU. This adds an in-memory cache with TTL and a max
   size, plus a simple per-user rate limiter. synthesize_batch() is called by
   the API handler from multiple worker threads."

YOUR TASK (treat it like a real PR):
  1. Read it and talk through what it does BEFORE changing anything.
  2. List what you'd flag: correctness, performance, concurrency, production
     readiness. Rank them: what would you fix first?
  3. Run the tests:  ../venv/bin/pytest ex1_pr_review -q
  4. Fix it. Aim for the optimal data structures.
"""
import hashlib
import time


class TTSCache:
    """Caches synthesized audio so repeated requests don't hit the model."""

    def __init__(self, max_items=1000, ttl_seconds=3600, cache={}):
        self.max_items = max_items
        self.ttl = ttl_seconds
        self.cache = cache
        self.order = []

    def _key(self, text, voice_id, settings):
        return hashlib.md5((text + voice_id + str(settings)).encode()).hexdigest()

    def get(self, text, voice_id, settings={}):
        key = self._key(text, voice_id, settings)
        if key in self.cache:
            audio, ts = self.cache[key]
            if time.time() - ts < self.ttl:
                return audio
        return None

    def put(self, text, voice_id, audio, settings={}):
        key = self._key(text, voice_id, settings)
        if len(self.cache) >= self.max_items:
            oldest = self.order.pop(0)
            del self.cache[oldest]
        self.cache[key] = (audio, time.time())
        self.order.append(key)


class RateLimiter:
    """Allow at most `limit` requests per `window` seconds per user."""

    def __init__(self, limit, window):
        self.limit = limit
        self.window = window
        self.requests = {}

    def allow(self, user_id):
        now = time.time()
        reqs = self.requests.get(user_id, [])
        reqs = [t for t in reqs if now - t < self.window]
        if len(reqs) <= self.limit:
            reqs.append(now)
            self.requests[user_id] = reqs
            return True
        return False


def synthesize_batch(cache, limiter, user_id, items, synth_fn):
    """items: list of (text, voice_id). Returns audio bytes in the same order."""
    results = []
    for text, voice_id in items:
        audio = cache.get(text, voice_id)
        if audio:
            results.append(audio)
            continue
        if not limiter.allow(user_id):
            raise Exception("rate limited")
        audio = synth_fn(text, voice_id)
        cache.put(text, voice_id, audio)
        results.append(audio)
    return results
