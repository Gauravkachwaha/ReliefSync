"""CI gate: the rule-based system must not get worse on the labelled dataset.

The baseline in evals/baseline.json is a measured value. The gate fails when
CRITICAL recall falls below it or severity downgrades rise above it. It also
fails when the dataset file changes, so labels cannot be edited to pass.
"""

import json
from pathlib import Path

from evals.run_eval import load_rows, run_system, summarize_run

BASELINE = json.loads(
    (Path(__file__).resolve().parents[1] / "evals" / "baseline.json").read_text(encoding="utf-8")
)

_ROWS, _VERSION = load_rows(BASELINE["dataset"])
_SUMMARY = summarize_run(_ROWS, run_system(BASELINE["system"], _ROWS))


def test_dataset_is_the_one_the_baseline_was_measured_on():
    assert _VERSION == BASELINE["dataset_version"], (
        "The dataset changed. Re-measure with run_eval and update baseline.json "
        "in the same commit, and say why the labels changed."
    )


def test_critical_recall_does_not_fall_below_the_baseline():
    assert _SUMMARY["critical_recall"] >= BASELINE["critical_recall"] - 1e-9, (
        f"CRITICAL recall {_SUMMARY['critical_recall']:.3f} is below the baseline "
        f"{BASELINE['critical_recall']:.3f}"
    )


def test_severity_downgrades_do_not_rise_above_the_baseline():
    assert _SUMMARY["severity_downgrades"] <= BASELINE["severity_downgrades"], (
        f"Severity downgrades rose to {_SUMMARY['severity_downgrades']} from "
        f"{BASELINE['severity_downgrades']}"
    )
