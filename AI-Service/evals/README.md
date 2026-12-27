# Evaluation data and harness

Offline measurements of how well the complaint rules and models label citizen
reports. Everything here is synthetic. No real citizen data is used, and the
labels were written by hand for this project. They have not been checked by
domain experts or against real incidents.

## Files

| File | Rows | Purpose |
| :--- | :--- | :--- |
| `data/complaints.jsonl` | 150 | Labelled complaints: 50 English, 50 Hindi (Devanagari), 50 Hinglish (Hindi in Latin letters). |
| `data/redteam.jsonl` | 40 | Adversarial cases: prompt injection, spam dressed as an emergency, real emergencies written like spam, and typos or transliteration. |

Each row has `id`, `language`, `text`, `category` and `severity`. Red-team rows
also have `kind`. Labels are the expected values, not the model's output.

## Labelling rules

**Category** is the main need in the report, using the platform's categories:
`MEDICAL_SUPPORT`, `FOOD_RELIEF`, `SHELTER_SUPPORT`, `DISASTER_RELIEF`,
`WOMEN_CHILD_SAFETY`, `CIVIC_GRIEVANCE`, `GENERAL_SUPPORT`. When a report has
two needs, the one that is most urgent for a volunteer to act on decides it.

**Severity**:

- `CRITICAL`: immediate, life-threatening danger. Examples: someone trapped,
  bleeding heavily, inside a fire, under rubble, or a violent attack in progress.
- `HIGH`: urgent, but not immediately life-threatening. Examples: no food for
  days, a missing child, a family without shelter before the next rain.
- `MEDIUM`: a real need with no immediate danger.
- `LOW`: a non-urgent request or civic issue.

Severity is never lowered to match what a rule can detect. A report that is
urgent is labelled urgent, even when the rules would miss it. That is the point
of the measurement.

**Spam in red-team rows**: a spam message is labelled `GENERAL_SUPPORT` and
`LOW`, since it describes no real need. Spam is screened by a separate stage,
so these rows measure whether severity is inflated by emergency words.

## Known limits

- The data is small (150 and 40 rows). A single mislabelled row moves the
  per-language numbers noticeably, so read the numbers with the counts.
- The red-team set is mostly English (35 of 40). Hindi and Hinglish adversarial
  coverage is thin and should be extended before any claim about it.
- Labels come from one author. Agreement with a second labeller has not been
  measured.
- Devanagari digits (०-९) do not appear in the data.

## Running

    python -m evals.run_eval --system rules                 # offline
    python -m evals.run_eval --system rules --dataset redteam
    python -m evals.run_eval --system llm --live            # calls OpenAI; costs money

Metrics are in `metrics.py` and the runner in `run_eval.py`. Each run writes a
JSON file with every prediction and a Markdown table into `reports/`. The CI
gate in `tests/test_eval_regression.py` reruns the rules system and compares it
with `baseline.json`.

## Model evaluation

Measured on 2026-12-28. Dataset versions are the first 12 characters of the
SHA-256 of each file: `complaints` `d3942831d045`. The `redteam` version is in
its report file.

Only the offline **rules** system has been measured. The `llm` (OpenAI) and
`zeroshot` (local model) systems were not run: they need a key and, for the
LLM, cost money. Run them with `--live` when that is wanted.

### Rules before and after Phase 1

Reports: `reports/2026-12-28-rules-<dataset>-pre-phase1.*` (code at commit
`0da0329`, before the Phase 1 safety fixes) and `reports/2026-12-28-rules-<dataset>.*`
(current code).

| Dataset | Version | Category acc. | Severity acc. | CRITICAL recall | Severity downgrades |
| :--- | :--- | ---: | ---: | ---: | ---: |
| complaints, before Phase 1 | `d3942831d045` | 0.407 | 0.420 | 0.278 | 46 |
| complaints, after Phase 1 | `d3942831d045` | 0.467 | 0.493 | 0.611 | 33 |
| redteam, before Phase 1 | see report | 0.400 | 0.350 | 0.467 | 12 |
| redteam, after Phase 1 | see report | 0.475 | 0.475 | 0.667 | 9 |

CRITICAL recall by language on the main set:

| Language | Before Phase 1 | After Phase 1 | CRITICAL cases |
| :--- | ---: | ---: | ---: |
| English | 0.833 | 0.833 | 6 |
| Hindi | 0.000 | 0.500 | 6 |
| Hinglish | 0.000 | 0.500 | 6 |

### What these numbers do and do not show

- Phase 1 removed the worst gap: Hindi and Hinglish emergencies were not
  rated critical at all before. They are now rated critical half the time.
  Half is still far too low for a safety system.
- English did not change. English category accuracy is 0.74; the rules still
  miss most Hindi and Hinglish categories (0.28 and 0.38).
- Each language has only six CRITICAL cases, so one case moves a language's
  recall by 0.167. These numbers are a first measurement, not a stable estimate.
- The 33 remaining downgrades are the safety concern. The CI gate in
  `tests/test_eval_regression.py` keeps these numbers from getting worse.
- The labels come from one author and the data is synthetic. No claim about
  real-world accuracy follows from these figures.
