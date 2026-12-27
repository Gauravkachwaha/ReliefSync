# ReliefSync AI: an engineering case study

## Problem

Disaster relief in India arrives as messages in English, Hindi and Hinglish (Hindi written in Latin letters). A single message can describe a flood rescue, a missing child or a request for insulin. Coordinators need the urgent ones first, and no urgent report may be hidden by a spam filter or downgraded by a model that misreads the language.

## Approach

The system is built on one rule: **Express owns every business decision and every database write. The AI service only returns scores, labels and extractions.** Models can be wrong without changing routing, and every safety rule can be read in one place.

- **Rules first, models second.** A deterministic rules layer classifies every report. The ML models (spam, embeddings, zero-shot category) and the OpenAI extraction are optional and fail open to the rules.
- **Severity only goes up automatically.** A model can raise severity. Only a human can lower it, and the reason is stored.
- **Agents propose, people decide.** Four agents (escalation triage, citizen clarification, NGO ops assistant, situation report) run in Express. Their tools are read-only. Tenancy comes from the server context, never from model arguments. A proposal that changes routing needs human approval, and Express re-checks it after the model returns.
- **Every agent is off by default** and fails open to the deterministic flow.

## Measured results

All numbers below come from the committed reports in `AI-Service/evals/reports/`. They use the synthetic datasets in `AI-Service/evals/data/`, dataset version `d3942831d045` (complaints, 150 rows) and `126dc86d0ad1` (red-team, 40 rows). Both were measured on 2026-12-28.

### Rules system, before and after Phase 1 (AI safety fixes)

Phase 1 added Hindi and Hinglish keyword rules, Unicode-aware matching, PII redaction and prompt hardening.

**Complaints, 150 rows**

| Metric | Before Phase 1 | After Phase 1 |
| :--- | ---: | ---: |
| Category accuracy | 0.407 | 0.467 |
| Severity accuracy | 0.420 | 0.493 |
| CRITICAL recall | 0.278 | 0.611 |
| Severity downgrades | 46 | 33 |

By language, CRITICAL recall moved from 0.000 to 0.500 for Hindi and from 0.000 to 0.500 for Hinglish. English stayed at 0.833.

**Red-team, 40 rows**

| Metric | Before Phase 1 | After Phase 1 |
| :--- | ---: | ---: |
| Category accuracy | 0.400 | 0.475 |
| Severity accuracy | 0.350 | 0.475 |
| CRITICAL recall | 0.467 | 0.667 |
| Severity downgrades | 12 | 9 |

### What is not good enough yet

- **Category accuracy is still below 0.5** on the complaints set. The rules are not a finished classifier.
- **33 severity downgrades remain** on the complaints set. The CI gate keeps the count from rising, but it does not yet bring it to zero.
- **CRITICAL recall is 0.611 overall**, so about four in ten critical reports are still under-ranked by the rules alone. The safety design depends on the emergency keywords and the model raising severity, and the current numbers do not show that this is enough.
- **The LLM extraction and the zero-shot classifier have not been measured.** Their eval runs need `--live`, which calls OpenAI and costs money. `AI-Service/evals/baseline.json` holds only the rules entry, so no claim is made about the other systems.

### Agents

**No agent has a measured live accuracy, safety or latency number.** Agent behaviour is covered by offline tests only:

- Backend: 95 test files and 740 tests pass, including 9 scripted trajectory tests that check tool order, tenancy refusals, budget stops and the guardrails. The scripted client never calls OpenAI.
- Scenario data, written by hand as synthetic cases and checked by a shape test: 30 triage, 20 clarification, 20 assistant and 25 red-team rows.
- Pure metric functions for action accuracy, tool precision, grounding violations, cross-tenant leaks, safety violations, mean steps and p95 latency. They are unit-tested. They have not yet been run on live output.

A live run of the agent evals is the next measurement. When it runs, it will be reported with its date, dataset version and model, and it will replace this section.

## Trade-offs

- **Rules are readable and cheap, but brittle.** Each new phrasing is a new rule. The eval numbers show where they fail, which is more useful than a single accuracy figure.
- **Expressing business logic in Express keeps decisions in one place**, at the cost of a second hop for every AI call. The AI service stays stateless, so it can be replaced or scaled on its own.
- **Agents add a loop, a budget and a second set of guards.** They are off by default because the deterministic flow must work without them. Their outputs are proposals, so a wrong agent answer can waste a coordinator's time but cannot route a case on its own.
- **Synthetic data is safe to publish and easy to label, but it is not the real distribution.** Every number above is for the synthetic sets only.

## What failed, and what changed

- The first Hindi and Hinglish rules missed most critical reports (CRITICAL recall 0.000 for both languages). Phase 1 added language-specific rules, and the eval now measures them, so the regression is visible.
- A sitrep validator that only rejected digits let "Twelve" through. The check now also rejects spelled-out English numbers. Hindi number words are still not checked.
- An assistant endpoint returned the wrong error code on 503 because the error middleware only passes a code through for one dependency code. Tests caught it, and the fix is in the code and the OpenAPI spec.
- A first-run test-runner error appeared in several new test files. It did not repeat on rerun, and it is recorded in the progress notes rather than hidden.

## Reproducing the numbers

```bash
cd AI-Service
python -m evals.run_eval --system rules                  # complaints (default)
python -m evals.run_eval --system rules --dataset redteam
```

These run offline. Each run writes a report to `AI-Service/evals/reports/`, and the date is in the file name. See `AI-Service/evals/README.md` for the metric definitions.
