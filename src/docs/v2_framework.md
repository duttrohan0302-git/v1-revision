# V2: Product decomposition playbook

60 minutes, collaborative. **Engineers make the product decisions** here, so this round checks how you understand, shape and build a new product. There's no right answer: **show your reasoning and keep moving** rather than perfecting one part.

Three phases (from the official guide):

1. **Problem understanding.** You get a vague product direction. Ask questions, say how you'd research and scope it, and decide what to build. The interviewer shares context, so lean on them.
2. **Wireframing** in Excalidraw. Rectangles and text are all you need.
3. **System design.** How you'd actually implement it, with your decisions and trade-offs.

Setup: be able to open a Google Doc and share your screen next to Google Meet.

---

## Time plan (60 min)

| Minutes | What you do |
|---|---|
| 0–12 | Users, journeys, scope + **non-goals**, success metric. Propose, don't wait. |
| 12–25 | Wireframe the 2–3 screens of the first journey. Narrate why each element is there. |
| 25–50 | Architecture: components, data model, APIs, the AI parts, latency/cost, failure modes. |
| 50–60 | What ships first (v1 vs later), risks, how you'd measure and iterate. Questions. |

Reports say candidates lose points by **over-complicating** ("they really want something simple") or by covering **only UX or only architecture**. Do both, and keep v1 small.

---

## Phase 1: problem understanding

Questions that unlock the prompt quickly:

- **Who** is the user, and what's their job to be done? Who pays?
- **The first journey**: which 1–2 flows would you build first, and why those?
- **Constraints**: platforms (web/phone/app), languages, scale, compliance, latency.
- **Systems of record**: where do the facts live (catalogue, orders, CMS, user data)?
- **What does success look like?** One primary metric plus guardrails (cost, quality, latency).
- **Non-goals**: say out loud what you're NOT building in v1.

If a question gets bounced back ("what do you think?"), **propose an answer, state the assumption, move on**.

How you'd research it: talk to 5 users, look at support tickets and logs, try competitor products, and run the current workflow yourself.

---

## Phase 2: wireframe

- Draw the **first journey only**, screen by screen. Rectangles + labels.
- Show **states**: empty, loading/streaming, error, success.
- For media products, make it feel like **media**, not a document. One interviewer pushed: *"can you make this feel more like a video player than a document?"* (timeline, waveform, segments, play from here).
- Mark where **AI output** appears and how the user **corrects** it cheaply (inline edit, regenerate one segment, accept/reject).

---

## Phase 3: system design

Cover, briefly, in this order:

1. **Components**: client, API, workers/queues, storage, the model calls.
2. **Data model**: the 3–5 core entities and their relationships.
3. **APIs**: the few endpoints/events the wireframe needs.
4. **The AI parts** (AI fluency):
   - which model calls, where they run, streaming vs batch
   - **latency budget** for interactive paths
   - **grounding**: facts come from tools/systems of record, never from the model's memory
   - **evals**: offline test sets, shadow traffic, canary before rollout
   - **cost** per request and at peak, caching, cheaper model for easy cases
   - **failure modes**: hallucination, timeouts, prompt injection, bad audio. Fallbacks and human handoff.
5. **Scale & reliability**: queues for long jobs, idempotent retries, rate limits, pre-scaling for known peaks.
6. **Privacy & safety**: consent, retention, PII, abuse.

Close with **what ships first** and what you'd postpone.

---

## Worked prompt 1: voice assistant for a sneaker retailer's website

**Scope v1 (propose it):** web widget, find a shoe + size advice + stock by size/store. Order status after sign-in. **Non-goals:** buying by voice, phone channel, returns.

**Voice loop:** mic capture → streaming ASR → end-of-turn detection (+ **barge-in**: user interrupts) → LLM agent with store tools → streaming TTS → playback. Session state holds the conversation and cart context.

**Latency budget** (end of speech → first audio, ~1s target): end-of-turn ~200ms, LLM first token ~300ms, tool call ~200ms (run in parallel where possible), TTS first chunk ~150ms. Stream everything and start speaking before the full answer exists.

**Grounding:** price, stock, sizes and orders only from tools (catalogue, inventory, OMS). Sign in before any account data. **Confirm before actions.** Resist prompt injection (tool outputs are data, not instructions).

**Human handoff:** on frustration, repeated failure or a sensitive request, hand over with the transcript and a summary.

**Metrics:** conversion from conversations, task success, handoff rate, latency p95, cost per conversation.

**Follow-ups to expect:**
- *Shopper interrupts to change size:* barge-in stops TTS, ASR captures the new turn, history stores only what was actually **spoken** (the V1 spoken-prefix idea!), agent re-queries stock.
- *Limited sneaker drop, traffic surge:* pre-scale ASR/TTS/LLM capacity, queue or degrade to text, cache catalogue answers, rate-limit per session.
- *Testing a new prompt/model:* offline eval set from real transcripts, shadow mode, canary %, rollback.
- *When to hand off:* low confidence, payment/complaint topics, explicit request.

---

## Worked prompt 2: team workspace for AI transcripts and dubbing

**Follow one recording:** upload → transcript → translation → voice → review → export. Who touches it, and where do people wait or work from different versions?

**v1 scope:** a creator team dubbing short videos into a few languages with an approver. **Non-goals:** lip-sync, live collaboration cursors.

**Key product ideas:**
- **Segment-level editing** (one row per line with timestamps), play from any segment.
- **Propagation:** editing a source line marks its translations for re-review (this is exercise 6).
- Roles and approvals (editor ≠ approver), timestamp-pinned comments, version history.
- Cheap correction of ASR, translation and timing errors (regenerate one segment).
- **Consent** for cloned voices: verification, ownership checks, misuse detection.

**Follow-ups:**
- *Translation runs longer than the original:* rewrite shorter, speed up the voice slightly, or re-time segments.
- *Someone tries to clone a famous voice:* consent verification, voice-ownership checks, detection.
- *Dub a whole back catalogue:* batch pipelines, bulk review, QA sampling, glossaries, cost controls.

**Metrics:** approved dubs per week, turnaround time, edits per segment (quality proxy), cost per minute dubbed.

---

## Checklist to say out loud

- [ ] Users + first journey + non-goals
- [ ] One success metric + guardrails
- [ ] Wireframe with states and the correction path
- [ ] Components, data model, APIs
- [ ] AI: grounding, latency, evals, cost, failure modes
- [ ] Privacy/consent
- [ ] What ships first
