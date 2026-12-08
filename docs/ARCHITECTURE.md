# Architecture and interview notes

```mermaid
flowchart LR
  A[Authenticated webhook] --> B[Validate + normalize]
  B --> C[Sheets duplicate lookup]
  C --> D[Groq structured extraction]
  D --> E[Validate + score]
  E --> F[Reserve CRM row]
  F --> G[Gmail draft]
  G --> H[Human review]
```

Invalid input exits before the Sheets lookup; a duplicate exits before Groq. Errors stop execution. A configured error workflow records failure metadata locally. Human review is the Gmail Drafts folder, not an additional approval web app. There is no send node.

## Data contract

The webhook body requires a nonempty name (up to 100 characters), a valid single email (up to 254 characters), a 10–4000 character message, and literal boolean `consent: true`. Additional fields are ignored, not trusted. Email is trimmed and lowercased and becomes the CRM duplicate key. Header validation is delegated to n8n's Header Auth webhook credential. There is no IP rate limiter or public exposure in this local demo.

Groq sees only the enquiry message, not the recipient email. It extracts `service`, `budget_inr`, `timeline_days`, `company`, and `summary`. Strict JSON Schema requests and local validation both apply. Numeric fields are null when unknown, nonnegative and bounded when present; unexpected keys and truncated responses fail. A structurally valid hallucination remains possible: schema adherence does not prove factual accuracy. Human review remains necessary.

Only explicit INR budgets should be extracted; no exchange-rate inference is requested. The service enum is branding, social_media, seo, paid_ads, website, or other. The LLM cannot choose the recipient, call tools, send messages, or set the score. The email body is built from a fixed template and the validated name/service; the untrusted model summary is only a CRM field. RAW Sheets writes and formula-prefix escaping limit spreadsheet injection.

## Scoring policy (demo business rules, not Brand eSense policy)

| Signal | Points |
|---|---:|
| Supported service other than `other` | 30 |
| Budget >= INR 100,000 | 40 |
| Otherwise budget >= INR 30,000 | 25 |
| Otherwise positive known budget | 10 |
| Known timeline <= 30 days | 20 |
| Otherwise timeline <= 90 days | 10 |
| Company supplied | 10 |

Budget and timeline tiers are mutually exclusive. Maximum 100. Hot >=70, warm >=40, cold <40. Missing facts earn zero points; null is never coerced to zero days. Every score includes machine-readable reasons. Rules are intentionally simple and explainable, and are not a statistically validated conversion model.

## Duplicate and failure trade-off

One normalized email is one lead for this demo, even if it submits a new campaign. This intentionally suppresses legitimate repeat enquiries; a production design would separate contact identity from enquiry idempotency. A pending row is written before Gmail, sacrificing automatic retries to avoid accidental extra drafts after uncertain failures.

The lookup/append pair is not a database transaction. Production concurrency limit one on a single instance, one workflow and one Sheets writer is required. Manual runs, other workflows, users and other instances can bypass this serialization. Scale would require an atomic unique key in a transactional store and an explicit reconciliation/outbox design; those features are not implemented here.

## Explain it in an interview

1. Why use n8n? It makes API orchestration inspectable while Code nodes enforce explicit contracts.
2. Why not let the LLM score? Business policy should be deterministic and separately testable.
3. Why reserve before drafting? A lost Gmail response must not cause an automatic duplicate draft.
4. Why no send node? Human review controls external commitments and catches hallucinated facts.
5. What was actually tested? Exact-version import, node parameters, real offline n8n execution, and pure-function tests. Account-backed integration behavior remains unverified.

Rebuild the validation/scoring node yourself and change one business rule before presenting the project as your own technical work. AI assistance accelerated implementation; understanding and explaining it is still essential.
