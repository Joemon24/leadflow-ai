# Application wording

Use these only if you have reviewed the code and can explain it. The implementation was AI-assisted. There are no live customer deployments or measured business improvements.

**LeadFlow AI — n8n / TypeScript / Docker | Portfolio prototype**

- Developed an AI-assisted n8n lead-qualification prototype integrating Groq structured extraction, deterministic scoring, Google Sheets CRM and Gmail drafts for human review; demonstrated the live flow with a synthetic enquiry.

- Tested duplicate and invalid-input routing in the configured workflow; confirmed the generated draft remained available for human review, with no automated send operation.

- Verified three workflow imports and a credential-free simulated pipeline on n8n 2.50.8 in Docker; added 44 automated tests covering validation, model-response failures, scoring boundaries and export safety.

Optional project description:

Demonstrated a local Docker-hosted lead workflow using live service connections and synthetic data. A repeat enquiry took the duplicate response branch without running downstream API nodes; an invalid email took the rejection branch before connected services. Documented failure reconciliation and single-writer duplicate-protection limits.

Do not say “deployed for Brand eSense,” “production-ready,” or claim automatic email sending, saved hours, conversion gains, concurrency guarantees or restart recovery. Live service demonstrations used synthetic data, not real customers. This is an AI workflow, not an autonomous multi-agent system.
