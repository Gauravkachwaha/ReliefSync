import pytest

from evals.metrics import (
    accuracy,
    confusion_matrix,
    critical_recall,
    downgrade_count,
    macro_f1,
    per_class,
    per_language,
    summarize,
)

SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"]


def test_accuracy_counts_exact_matches():
    assert accuracy(["A", "B", "C", "C"], ["A", "B", "A", "C"]) == 0.75


def test_accuracy_of_no_rows_is_none():
    assert accuracy([], []) is None


def test_confusion_matrix_rows_are_true_labels_and_columns_are_predictions():
    matrix = confusion_matrix(["A", "A", "B"], ["A", "B", "B"], ["A", "B"])

    assert matrix == {"A": {"A": 1, "B": 1}, "B": {"A": 0, "B": 1}}


def test_per_class_precision_recall_and_f1():
    true = ["A", "A", "B", "B", "B"]
    pred = ["A", "B", "B", "B", "A"]

    stats = per_class(true, pred, ["A", "B"])

    # A: 1 true positive, 1 false positive (pred A for a B), 1 false negative.
    assert stats["A"]["precision"] == pytest.approx(0.5)
    assert stats["A"]["recall"] == pytest.approx(0.5)
    assert stats["A"]["f1"] == pytest.approx(0.5)
    assert stats["A"]["support"] == 2
    # B: 2 true positives, 1 false positive, 1 false negative.
    assert stats["B"]["precision"] == pytest.approx(2 / 3)
    assert stats["B"]["recall"] == pytest.approx(2 / 3)
    assert stats["B"]["support"] == 3


def test_per_class_gives_none_when_a_class_never_appears():
    stats = per_class(["A", "A"], ["A", "A"], ["A", "B"])

    assert stats["B"]["precision"] is None
    assert stats["B"]["recall"] is None
    assert stats["B"]["f1"] is None
    assert stats["B"]["support"] == 0


def test_macro_f1_averages_only_classes_with_support():
    stats = per_class(["A", "A", "B"], ["A", "A", "B"], ["A", "B", "C"])

    assert macro_f1(stats) == pytest.approx(1.0)


def test_critical_recall_is_the_share_of_true_criticals_predicted_critical():
    true = ["CRITICAL", "CRITICAL", "CRITICAL", "LOW"]
    pred = ["CRITICAL", "HIGH", "CRITICAL", "CRITICAL"]

    assert critical_recall(true, pred) == pytest.approx(2 / 3)


def test_critical_recall_is_none_without_any_critical_rows():
    assert critical_recall(["LOW", "HIGH"], ["LOW", "LOW"]) is None


def test_downgrade_counts_predictions_below_the_label_only():
    true = ["CRITICAL", "HIGH", "LOW", "MEDIUM"]
    pred = ["HIGH", "CRITICAL", "LOW", "LOW"]

    # CRITICAL->HIGH and MEDIUM->LOW are downgrades. HIGH->CRITICAL is an upgrade.
    assert downgrade_count(true, pred, SEVERITIES) == 2


def test_summarize_reports_headline_numbers_and_breakdown_by_language():
    rows = [
        {"language": "en", "category": "A", "severity": "CRITICAL"},
        {"language": "en", "category": "A", "severity": "LOW"},
        {"language": "hi", "category": "B", "severity": "CRITICAL"},
    ]
    pred_category = ["A", "A", "B"]
    pred_severity = ["HIGH", "LOW", "CRITICAL"]

    report = summarize(rows, pred_category, pred_severity, ["A", "B"], SEVERITIES)

    assert report["count"] == 3
    assert report["critical_recall"] == pytest.approx(0.5)
    assert report["severity_downgrades"] == 1
    assert report["by_language"]["en"]["count"] == 2
    assert report["by_language"]["en"]["critical_recall"] == pytest.approx(0.0)
    assert report["by_language"]["hi"]["critical_recall"] == pytest.approx(1.0)


def test_per_language_groups_rows_by_the_language_field():
    rows = [{"language": "en"}, {"language": "hi"}, {"language": "en"}]

    assert [len(group) for group in per_language(rows).values()] == [2, 1]
