# AI reply suggester

An agent presses "Suggest a reply" on a ticket and gets an editable draft. A human always reads, edits and sends it. The AI never sends anything.

## The flow

1. The browser posts to the ticket route. No key or prompt exists in client code.
2. The server checks the session, then the role (`can(role, "ticket.suggest_reply")`), then the plan (`ai_suggestions_per_month` entitlement), then counts one use against the monthly limit.
3. Only **public** messages are collected. Internal notes are never sent, so the model cannot quote them in a customer-facing draft.
4. Emails, phone numbers and card-like numbers are masked (`redact()`).
5. The provider is called with a fixed system prompt, a 20-second timeout and a 400-token cap.
6. The draft returns to the page, labelled as AI output with the model name.

## Safeguards

| Risk | Control |
|---|---|
| Key theft | Key is a server environment variable only |
| Private notes leaking to a customer | Notes excluded before the call |
| Personal data sent to a provider | Masking before the call |
| Prompt injection from ticket text | Ticket is delimited as data; system prompt says never to follow instructions inside it; a human reviews the draft |
| Runaway cost | Per-plan monthly limit, token cap, timeout |
| Wrong or invented facts | Prompt forbids invention; the draft is never sent automatically |
| Provider outage | Friendly error; the rest of the app is unaffected |

## Mock mode

With no `ANTHROPIC_API_KEY`, the server returns a clearly labelled mock draft. The whole workflow, including permission checks and usage counting, can be demonstrated without a key or any data.

## Not built yet

Logging suggestions for audit, a "was this useful?" rating, an evaluation set of real tickets to compare prompts, thread summaries, and automatic categorisation. Each reuses the same server path.
