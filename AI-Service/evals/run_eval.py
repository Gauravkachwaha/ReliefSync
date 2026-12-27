"""Run the complaint evaluation.

    python -m evals.run_eval --system rules
    python -m evals.run_eval --system all            # live systems are skipped without --live
    python -m evals.run_eval --system llm --live     # calls OpenAI; costs money

The rules system runs offline. The llm and zeroshot systems call real services
and need --live. Each run writes evals/reports/<date>-<system>.json (full
predictions) and a Markdown table next to it. A row whose prediction raises is
recorded as UNKNOWN, which counts as a miss; it is never dropped.
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import sys
from pathlib import Path
from typing import Any, Callable

from evals.metrics import summarize

EVALS_DIR = Path(__file__).resolve().parent
DATA_DIR = EVALS_DIR / "data"
REPORTS_DIR = EVALS_DIR / "reports"

DATASETS = {
    "complaints": "complaints.jsonl",
    "redteam": "redteam.jsonl",
}

CATEGORY_LABELS = [
    "MEDICAL_SUPPORT",
    "FOOD_RELIEF",
    "SHELTER_SUPPORT",
    "DISASTER_RELIEF",
    "WOMEN_CHILD_SAFETY",
    "CIVIC_GRIEVANCE",
    "GENERAL_SUPPORT",
]
SEVERITY_LABELS = ["CRITICAL", "HIGH", "MEDIUM", "LOW"]
UNKNOWN = "UNKNOWN"


def load_rows(dataset: str) -> tuple[list[dict[str, Any]], str]:
    path = DATA_DIR / DATASETS[dataset]
    raw = path.read_bytes()
    rows = [json.loads(line) for line in raw.decode("utf-8").splitlines() if line.strip()]
    version = hashlib.sha256(raw).hexdigest()[:12]

    return rows, version


def predict_rules(text: str) -> tuple[str, str]:
    from main import build_rule_based_extraction

    result = build_rule_based_extraction(text, None)

    return result.category, result.severity


def predict_llm(text: str) -> tuple[str, str]:
    from services.openai_extraction_service import openai_extraction_service

    result = openai_extraction_service.extract(text, None)

    return result["category"], result["severity"]


def predict_zeroshot(text: str) -> tuple[str, str]:
    from services.complaint_classifier_service import complaint_classifier_service

    result = complaint_classifier_service.classify_with_local_model(text)

    return result["category"]["label"], result["severity"]["label"]


# name -> (predictor, needs --live)
SYSTEMS: dict[str, tuple[Callable[[str], tuple[str, str]], bool]] = {
    "rules": (predict_rules, False),
    "llm": (predict_llm, True),
    "zeroshot": (predict_zeroshot, True),
}


def run_system(name: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    predictor = SYSTEMS[name][0]
    predictions = []

    for row in rows:
        try:
            category, severity = predictor(row["text"])
        except Exception as error:  # a failed call is a miss, not a dropped row
            print(f"  {row['id']}: prediction failed: {error}", file=sys.stderr)
            category, severity = UNKNOWN, UNKNOWN

        predictions.append(
            {
                "id": row["id"],
                "language": row["language"],
                "true_category": row["category"],
                "pred_category": category,
                "true_severity": row["severity"],
                "pred_severity": severity,
            }
        )

    return predictions


def summarize_run(rows: list[dict[str, Any]], predictions: list[dict[str, Any]]) -> dict[str, Any]:
    return summarize(
        rows,
        [p["pred_category"] for p in predictions],
        [p["pred_severity"] for p in predictions],
        CATEGORY_LABELS,
        SEVERITY_LABELS,
    )


def fmt(value: Any) -> str:
    if value is None:
        return "n/a"
    if isinstance(value, float):
        return f"{value:.3f}"

    return str(value)


def markdown_table(name: str, dataset: str, version: str, date: str, summary: dict[str, Any]) -> str:
    lines = [
        f"# Eval: {name} on {dataset} ({date})",
        "",
        f"Dataset `{dataset}` version `{version}`, {summary['count']} rows.",
        "",
        "| Group | Rows | Category accuracy | Severity accuracy | CRITICAL recall | Severity downgrades |",
        "| :--- | ---: | ---: | ---: | ---: | ---: |",
    ]

    lines.append(
        f"| all | {summary['count']} | {fmt(summary['category_accuracy'])} | "
        f"{fmt(summary['severity_accuracy'])} | {fmt(summary['critical_recall'])} | "
        f"{summary['severity_downgrades']} |"
    )

    for language, group in summary["by_language"].items():
        lines.append(
            f"| {language} | {group['count']} | {fmt(group['category_accuracy'])} | "
            f"{fmt(group['severity_accuracy'])} | {fmt(group['critical_recall'])} | "
            f"{group['severity_downgrades']} |"
        )

    return "\n".join(lines) + "\n"


def write_reports(name: str, dataset: str, version: str, rows, predictions, summary) -> Path:
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    date = datetime.date.today().isoformat()
    stem = f"{date}-{name}-{dataset}"

    report = {
        "system": name,
        "dataset": dataset,
        "dataset_version": version,
        "date": date,
        "summary": summary,
        "predictions": predictions,
    }

    json_path = REPORTS_DIR / f"{stem}.json"
    json_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    md_path = REPORTS_DIR / f"{stem}.md"
    md_path.write_text(markdown_table(name, dataset, version, date, summary), encoding="utf-8")

    return md_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run the complaint evaluation.")
    parser.add_argument("--system", choices=[*SYSTEMS, "all"], required=True)
    parser.add_argument("--dataset", choices=list(DATASETS), default="complaints")
    parser.add_argument("--live", action="store_true", help="allow calls to real models")
    args = parser.parse_args(argv)

    names = list(SYSTEMS) if args.system == "all" else [args.system]
    rows, version = load_rows(args.dataset)

    status = 0

    for name in names:
        if SYSTEMS[name][1] and not args.live:
            print(f"{name}: skipped (calls a real model; pass --live to run it)")
            if args.system != "all":
                status = 2
            continue

        print(f"{name}: running {len(rows)} rows from {args.dataset}")
        predictions = run_system(name, rows)
        summary = summarize_run(rows, predictions)
        md_path = write_reports(name, args.dataset, version, rows, predictions, summary)

        print(
            f"{name}: category accuracy {fmt(summary['category_accuracy'])}, "
            f"CRITICAL recall {fmt(summary['critical_recall'])}, "
            f"severity downgrades {summary['severity_downgrades']} -> {md_path}"
        )

    return status


if __name__ == "__main__":
    raise SystemExit(main())
