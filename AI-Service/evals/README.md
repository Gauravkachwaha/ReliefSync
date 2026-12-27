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

The metrics and runner are described in `metrics.py` and `run_eval.py` (added
in later steps). The rules system runs offline. The `llm` and `zeroshot`
systems call OpenAI or the local model and need `--live`.
