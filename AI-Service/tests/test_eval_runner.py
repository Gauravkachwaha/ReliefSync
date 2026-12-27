from unittest.mock import patch

from evals import run_eval


def test_live_systems_are_refused_without_the_live_flag():
    with patch.object(run_eval, "predict_llm") as llm:
        status = run_eval.main(["--system", "llm"])

    assert status == 2
    llm.assert_not_called()


def test_all_skips_live_systems_without_calling_them():
    with patch.object(run_eval, "predict_llm") as llm, patch.object(
        run_eval, "predict_zeroshot"
    ) as zeroshot, patch.object(run_eval, "write_reports") as write:
        status = run_eval.main(["--system", "all", "--dataset", "redteam"])

    assert status == 0
    llm.assert_not_called()
    zeroshot.assert_not_called()
    assert [call.args[0] for call in write.call_args_list] == ["rules"]


def test_a_failed_prediction_counts_as_unknown_not_dropped():
    rows = [
        {"id": "x-1", "language": "en", "text": "ok", "category": "GENERAL_SUPPORT", "severity": "LOW"},
        {"id": "x-2", "language": "en", "text": "boom", "category": "GENERAL_SUPPORT", "severity": "LOW"},
    ]

    def predictor(text):
        if text == "boom":
            raise RuntimeError("model unavailable")
        return "GENERAL_SUPPORT", "LOW"

    with patch.dict(run_eval.SYSTEMS, {"rules": (predictor, False)}):
        predictions = run_eval.run_system("rules", rows)

    assert len(predictions) == 2
    assert predictions[1]["pred_severity"] == run_eval.UNKNOWN


def test_datasets_load_with_a_stable_version_hash():
    rows, version = run_eval.load_rows("complaints")
    _, version_again = run_eval.load_rows("complaints")

    assert len(rows) == 150
    assert version == version_again
    assert len(version) == 12
