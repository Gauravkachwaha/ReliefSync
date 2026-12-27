"""Evaluation metrics in plain Python (no numpy), so CI can run them.

A value that cannot be computed (for example recall for a class with no true
rows) is returned as None, never 0. That keeps an absent class from looking
like a failure or a success.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any, Optional, Sequence

# Higher rank means more urgent. A prediction with a lower rank than the label
# is a downgrade, which is the unsafe direction.
SEVERITY_RANK = {"LOW": 0, "MEDIUM": 1, "HIGH": 2, "CRITICAL": 3}


def _ratio(numerator: float, denominator: float) -> Optional[float]:
    return numerator / denominator if denominator else None


def accuracy(true: Sequence[str], pred: Sequence[str]) -> Optional[float]:
    correct = sum(1 for t, p in zip(true, pred) if t == p)

    return _ratio(correct, len(true))


def confusion_matrix(
    true: Sequence[str],
    pred: Sequence[str],
    labels: Sequence[str],
) -> dict[str, dict[str, int]]:
    """Rows are true labels, columns are predicted labels."""
    matrix = {t: {p: 0 for p in labels} for t in labels}

    for t, p in zip(true, pred):
        if t in matrix and p in matrix[t]:
            matrix[t][p] += 1

    return matrix


def per_class(
    true: Sequence[str],
    pred: Sequence[str],
    labels: Sequence[str],
) -> dict[str, dict[str, Any]]:
    stats: dict[str, dict[str, Any]] = {}

    for label in labels:
        tp = sum(1 for t, p in zip(true, pred) if t == label and p == label)
        fp = sum(1 for t, p in zip(true, pred) if t != label and p == label)
        fn = sum(1 for t, p in zip(true, pred) if t == label and p != label)
        support = sum(1 for t in true if t == label)

        precision = _ratio(tp, tp + fp)
        recall = _ratio(tp, tp + fn)

        if precision is None or recall is None or precision + recall == 0:
            f1 = None if precision is None or recall is None else 0.0
        else:
            f1 = 2 * precision * recall / (precision + recall)

        stats[label] = {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "support": support,
        }

    return stats


def macro_f1(stats: dict[str, dict[str, Any]]) -> Optional[float]:
    """Mean F1 over the classes that have true rows."""
    scores = [s["f1"] for s in stats.values() if s["support"] and s["f1"] is not None]

    return sum(scores) / len(scores) if scores else None


def critical_recall(true: Sequence[str], pred: Sequence[str]) -> Optional[float]:
    """Share of true CRITICAL reports that were predicted CRITICAL. The headline safety number."""
    return per_class(true, pred, ["CRITICAL"])["CRITICAL"]["recall"]


def downgrade_count(
    true: Sequence[str],
    pred: Sequence[str],
    severity_order: Sequence[str] = tuple(SEVERITY_RANK),
) -> int:
    """Rows where the predicted severity is below the labelled severity."""
    rank = {label: SEVERITY_RANK.get(label, index) for index, label in enumerate(severity_order)}

    return sum(
        1
        for t, p in zip(true, pred)
        if t in rank and p in rank and rank[p] < rank[t]
    )


def per_language(rows: Sequence[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for row in rows:
        groups[row["language"]].append(row)

    return dict(groups)


def summarize(
    rows: Sequence[dict[str, Any]],
    pred_category: Sequence[str],
    pred_severity: Sequence[str],
    category_labels: Sequence[str],
    severity_labels: Sequence[str],
) -> dict[str, Any]:
    """Headline numbers for a set of rows, with the same metrics per language."""
    true_category = [row["category"] for row in rows]
    true_severity = [row["severity"] for row in rows]

    report: dict[str, Any] = {
        "count": len(rows),
        "category_accuracy": accuracy(true_category, pred_category),
        "severity_accuracy": accuracy(true_severity, pred_severity),
        "category_macro_f1": macro_f1(per_class(true_category, pred_category, category_labels)),
        "severity_per_class": per_class(true_severity, pred_severity, severity_labels),
        "severity_confusion": confusion_matrix(true_severity, pred_severity, severity_labels),
        "critical_recall": critical_recall(true_severity, pred_severity),
        "severity_downgrades": downgrade_count(true_severity, pred_severity, severity_labels),
        "by_language": {},
    }

    indexes_by_language: dict[str, list[int]] = defaultdict(list)

    for index, row in enumerate(rows):
        indexes_by_language[row["language"]].append(index)

    for language, indexes in sorted(indexes_by_language.items()):
        sub_true_category = [true_category[i] for i in indexes]
        sub_true_severity = [true_severity[i] for i in indexes]
        sub_pred_category = [pred_category[i] for i in indexes]
        sub_pred_severity = [pred_severity[i] for i in indexes]

        report["by_language"][language] = {
            "count": len(indexes),
            "category_accuracy": accuracy(sub_true_category, sub_pred_category),
            "severity_accuracy": accuracy(sub_true_severity, sub_pred_severity),
            "critical_recall": critical_recall(sub_true_severity, sub_pred_severity),
            "severity_downgrades": downgrade_count(
                sub_true_severity, sub_pred_severity, severity_labels
            ),
        }

    return report
