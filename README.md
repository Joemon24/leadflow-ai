# LeadFlow AI

A small, AI-assisted n8n portfolio project for a marketing agency: qualify enquiries, apply explainable business scoring, reserve a Google Sheets CRM row, and create a Gmail draft for human review.

Designed around the Brand eSense AI Automation Developer use case described in the application conversation. This is an independent demonstration, not a commissioned Brand eSense deployment or an endorsement. No custom frontend, autonomous agent, automatic email sending, or paid API dependency is required for the offline demo.

## Start here

| Goal | Entry point |
|---|---|
| See a working demonstration without accounts | Import `workflows/leadflow-offline-demo.json` |
| Connect real services later | Configure `workflows/leadflow-live.json` |
| Understand the implementation | `src/core.ts`, `docs/ARCHITECTURE.md` |
| Inspect evidence and limitations | `docs/VERIFICATION.md`, `evidence/` |
| Prepare application wording | `docs/RESUME.md` |

**Verified baseline:** n8n **2.50.8**, Docker Linux ARM64 on a Mac M1. Workflow import and offline CLI execution were tested in a network-disabled container. On 8 December 2026, supplied screenshots showed a live successful path through Groq, Google Sheets append and Gmail draft creation, followed by successful duplicate and invalid-input routing. The Gmail recipient and draft wording were inspected in a screenshot; no extra Sheets row on the duplicate request was reported by the operator. This is a synthetic-lead portfolio demonstration, not production acceptance. See `docs/VERIFICATION.md` for evidence provenance and remaining limits. The configured local instance was not exported back into this credential-free package.

## Local Docker setup

Prerequisites: Docker Desktop running, Docker Compose, approximately 2 GB of free memory for this demonstration, and a browser. Docker image downloads require internet access. On an 8 GB MacBook Air, close other heavy containers. The compose file limits n8n to 1.5 GB; unusually large executions may exceed that. It has no automatic restart policy.

```sh
cd leadflow-ai
docker compose up -d
docker compose logs --tail=40 n8n
```

Open `http://localhost:5678` and create a local n8n owner account. This is local application setup, not n8n Cloud. Keep the local password private. The port binds only to loopback; do not expose this portfolio instance to the internet. The persistent Docker volume contains the encryption configuration, accounts, workflows and credentials. Do not publish or delete that volume to reset a workflow.

In n8n, create a new workflow, open its menu, choose **Import from File**, and select `workflows/leadflow-offline-demo.json`. Save and execute it. The `Qualify synthetic lead` output must show:

```json
{"mode":"SIMULATED — no API calls","row":{"score":100,"priority":"hot"},"duplicateSuppressed":true}
```

This is an abbreviated result: the full output also contains the synthetic lead, scoring reasons, and email preview. **It creates neither a Google Sheets row nor a Gmail draft.**

Stop after the demonstration:

```sh
docker compose stop
```

No launch agent, cloud sync, remote service or scheduled job is installed. Do not use `docker compose down -v` unless you intentionally want to delete local n8n data and credentials.

## Live workflow setup — optional accounts required

The offline demo costs no inference tokens. Live mode needs your own Groq and Google accounts and internet access; no API key is bundled. Free allowances and model availability can change. Check your account limits; do not enable billing for this demo. Sending a real enquiry to Groq discloses its message to that provider; use synthetic enquiries until authorized to process real customer data.

1. Import `workflows/leadflow-live.json` and `workflows/leadflow-errors.json`. Leave them unpublished while configuring. They contain no credential IDs or secret values.
2. Create an n8n **Header Auth** credential for the webhook: name `X-LeadFlow-Key`, value a long randomly generated secret. Select it in `Lead webhook`. Use a different Header Auth credential in `Groq extraction`: name `Authorization`, value `Bearer YOUR_GROQ_KEY`. Never put these values in workflow JSON, source files, URLs or a screenshot.
3. In Google Cloud, enable the **Google Sheets API** and **Gmail API**. Configure an OAuth consent screen for personal testing and add your Google account as a test user. Create a Web application OAuth client. Copy the exact redirect URL shown by each n8n credential (commonly `http://localhost:5678/rest/oauth2-credential/callback`) into authorized redirect URIs. Use the URL n8n actually displays.
4. Create n8n **Google Sheets OAuth2 API** and **Gmail OAuth2 API** credentials and authorize your own test account. Select the Sheets credential in both Sheets nodes, and Gmail credential in `Create Gmail draft`. Gmail's granted scope may permit sending; the exported workflow only invokes draft creation. Treat those credentials as sensitive. OAuth testing-mode refresh-token expiry can require reconnecting.
5. Create a Google spreadsheet with a tab named **Leads**. Copy the single header row from `fixtures/crm-headers.csv` into row 1, one column per comma-separated field. Both Sheets nodes must point at the **same spreadsheet ID**; replace `REPLACE_SPREADSHEET_ID`. Keep `lead_key` lowercase and unmodified. Refresh the node's column mapping if the editor asks. `Reserve CRM row` uses automatic mapping and RAW cell values.
6. In the live workflow's settings, choose **LeadFlow AI — error record** as its error workflow. Save it. Error workflows handle automatic execution failures, not manual editor test failures; manual failures appear in the current execution. The error workflow records a sanitized diagnostic, with no email notification or outbound alert.
7. Keep the compose setting `N8N_CONCURRENCY_PRODUCTION_LIMIT=1`. Use one n8n instance, one published live workflow, and one CRM writer. Do not manually execute concurrent copies. These are prerequisites for this small project's read-then-append duplicate protection; Sheets does not provide an atomic unique constraint.
8. Publish/activate only the live workflow after configuration. Use its **Production URL** `/webhook/leadflow-ai`. During editor testing, use the **Test URL** `/webhook-test/leadflow-ai` while listening; it is not the production endpoint.

Configure all credentials in n8n's UI. No `.env` file is needed. OAuth/account setup is intentionally not performed by this project.

## Synthetic live demo

This request contacts your configured accounts and creates a test CRM row and Gmail draft. It never sends mail. Use only the `example.com` fixture and your own authorized test accounts. To avoid putting the webhook key into shell history, this Bash snippet reads it silently:

```bash
read -r -s -p 'Webhook key: ' LEADFLOW_KEY
echo
printf 'X-LeadFlow-Key: %s\n' "$LEADFLOW_KEY" | curl --fail-with-body \
  --request POST 'http://localhost:5678/webhook/leadflow-ai' \
  --header @- --header 'Content-Type: application/json' \
  --data-binary @fixtures/hot-lead.json
unset LEADFLOW_KEY
```

Expected outcomes (the successful path, duplicate branch and invalid-input branch were demonstrated with synthetic data; remaining cases retain the limits in `docs/VERIFICATION.md`):

| Case | Expected outcome |
|---|---|
| Missing/wrong webhook key | n8n rejects before validation |
| `invalid-lead.json` with correct key | HTTP 400, no API nodes execute |
| First valid enquiry | CRM row `pending_review`, Gmail draft, HTTP 201 with draft ID |
| Same email again, including different casing | HTTP 200 `duplicate`, no additional draft |
| Groq timeout/rate limit | At most two extraction attempts; execution fails if both fail |
| Malformed/refused/truncated model response | Fail closed before CRM append |
| CRM append failure | No Gmail draft attempt |
| Gmail failure after reservation | CRM row remains reserved; investigate before retry |

Open Gmail Drafts yourself for normal review of wording, recipient, claims and suitability before any manual send. In this portfolio, keeping the test draft unsent is the intended result. The draft wording is a deterministic template personalized by extracted service, not LLM-authored email copy. The LLM extracts facts; code controls the score and destination.

The row remains `pending_review` even after draft creation: there is no sent-status tracking. The returned draft ID lives in the successful HTTP response. A lost response is not proof that a draft was not created. This conservative design deliberately does not retry Gmail or append operations automatically.

## Failures and reconciliation

Inspect the failed execution locally in n8n. Do not blindly retry from `Create Gmail draft`, replay the whole execution, or remove the reservation to force a retry. Check Gmail Drafts and the CRM row first. If Gmail already created the draft, keep the reservation and review it. If there is conclusively no draft, reconcile the single test record and rerun under supervision. There is no exactly-once guarantee across two remote APIs.

Failure execution data can contain enquiry text and API errors even though the separate error record is sanitized. The compose retention setting prunes executions after 24 hours; successful execution payloads are not saved. Google Sheets/Gmail retain their own data independently. Use synthetic data, limit access, and do not publish runtime exports or account screenshots. Disabling the live workflow stops new intake.

## Build and tests

Install Bun if you do not already have it. There are no third-party project dependencies and no paid model calls in these commands:

```sh
bun run build
bun test
bun scripts/verify-n8n.ts
bun scripts/verify-branches.ts
docker compose config --quiet
```

`build` embeds the self-contained TypeScript core as JavaScript in Code nodes. Edit `src/core.ts` or `scripts/build.ts`, then regenerate exports. `verify-n8n.ts` uses temporary, removed-on-exit Docker containers with `--network none`; it imports all three workflows, checks their registered node versions and parameter definitions, executes the offline demo, and writes sanitized evidence. It does not start a persistent service or authorize credentials. Stable CLI workflow IDs are for a fresh portfolio instance; import into an isolated instance to avoid replacing an existing same-ID workflow.

`verify-branches.ts` executes four derived copies of the live graph inside real n8n, substituting synthetic webhook input and explicit Code-node API doubles. It checks new, invalid, duplicate and malformed-model branches. These probes exercise the original validation/scoring Code nodes, If nodes and response expressions, but not real HTTP transport or Google/Groq APIs.

## Sources checked for implementation

- [n8n Docker installation](https://docs.n8n.io/hosting/installation/docker/)
- [n8n Sheets operations](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.googlesheets/sheet-operations/)
- [n8n Gmail draft operations](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.gmail/draft-operations/)
- [Groq structured outputs](https://console.groq.com/docs/structured-outputs)

The pinned installed package is the compatibility baseline; online documentation can change. No production throughput, delivery-rate improvement, conversion uplift or time-savings claim has been measured.
