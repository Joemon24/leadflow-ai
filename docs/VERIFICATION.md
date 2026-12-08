# Verification record — updated 8 December 2026

## Live demonstration evidence

The operator configured credentials privately and supplied screenshots in the project chat. These are screenshot observations and operator reports, not an independently repeated account inspection. No account credentials, raw webhook headers, personal account screenshots or secret values are redistributed in this package.

| Scenario | Observed evidence | Limit |
|---|---|---|
| Valid synthetic enquiry | 09:31 screenshot: green execution checks through Groq, validation/scoring, Sheets append, Gmail draft and accepted response | Raw Groq response and exact saved CRM values not inspected |
| Draft review | 09:39 screenshot: draft to asha@example.com, expected subject and branding discovery-call wording, unsent | Screenshot shows one matching draft; total mailbox draft count is not a project-specific duplicate count |
| Repeat enquiry | 09:37 screenshot: duplicate response executed; Groq, append and Gmail remained unexecuted | Operator reported no extra Sheets row; no independent row-count capture |
| Invalid email | 09:39 screenshot: rejection branch executed before Sheets, Groq and Gmail | HTTP 400 response not captured |
| Webhook authentication | Earlier terminal output reported rejected authentication, then accepted input with synthetic body visible | A header secret appeared in a supplied screenshot; replace privately before sharing/exposure; replacement not verified |

The runtime node was renamed to “Lead Groq” in the configured instance. Source exports retain “Groq extraction”. Credentials and editor configuration changes are not copied back into the sanitized exports.

## Initial automated verification — 7 December

| Check | Evidence | Status |
|---|---|---|
| Pure validation, structured request/response, deterministic scoring, duplicate predicate and export safety | `evidence/unit-tests.txt`: 44 passed, 0 failed | Passed |
| Installed node types, versions and required parameter validation | `evidence/node-compatibility.txt`: 18 nodes on n8n 2.50.8 | Passed |
| Actual n8n CLI import | `evidence/n8n-runtime.json`: all 3 workflows imported | Passed |
| Actual n8n offline workflow execution | Same report: success, score 100/hot, duplicate suppressed | Passed with simulated integrations |
| Live-graph branching with API doubles | `evidence/simulated-branches.json`: new, invalid, duplicate, bad model | All 4 passed; simulated APIs |
| Docker Compose syntax | `docker compose config --quiet` | Passed |
| Groq live model extraction | Initially offline only; see 8 December live demonstration above | Live success screenshot observed; raw facts unchecked |
| Google Sheets lookup, append and OAuth | Initial node schema checks plus subsequent live execution screenshots | Live node success observed; exact row values unchecked |
| Gmail draft creation and OAuth | Initial schema checks plus subsequent execution and draft screenshots | Live draft observed |
| Live webhook header authentication and HTTP responses | Subsequent supplied terminal output and screenshots | Auth behavior observed; final 201/duplicate 200/rejection 400 responses not captured |
| Error-trigger automatic routing | Export imported; error-workflow selection requires UI setup | Not runtime-tested |
| Editor canvas/browser rendering | Subsequent supplied editor screenshots show rendered graph and run paths | Screenshot observed; no independent browser automation |
| Persistent duplicate suppression across real requests/restarts | Repeat request took duplicate branch; operator reported no extra CRM row | Repeat sample demonstrated; restart/concurrency untested |

## What the offline execution proves

The real n8n JavaScript runner executed the same embedded core used by the live workflow, with a synthetic enquiry and captured synthetic model response. It validated, extracted fixture JSON, scored, produced a CRM-shaped object and draft text, and detected a duplicate in an in-memory row array. The container had no network access, so no external integration could have been exercised. This is stronger than merely parsing workflow JSON and weaker than an end-to-end live account demonstration.

The compatibility check loads registered node classes from the exact installed n8n package, resolves each exported version, fills defaults and runs n8n's parameter-issue checker. It does not validate OAuth, dynamic sheet columns, remote account permissions, all expression runtime contexts, model factual accuracy or API availability.

## Reproduce

```sh
bun run build
bun test
bun scripts/verify-n8n.ts
bun scripts/verify-branches.ts
docker compose config --quiet
```

The verifier creates fresh containers and removes them on exit. The pinned image is `docker.n8n.io/n8nio/n8n:2.50.8`; the downloaded image digest observed during verification was `sha256:ee7b3e874b0e178087d9533c72b07d5d96faa8ebd0cb920f762ad9d75dcbbd08`. Logs may contain an unused Python-runner warning; this project executes JavaScript Code nodes only. The verifier checks the final n8n execution result rather than interpreting warnings as success or failure.

There is no independent live-account audit or production acceptance claim. No benchmark, delivery-rate claim, factual-extraction accuracy study, production load test or exactly-once guarantee is included.
