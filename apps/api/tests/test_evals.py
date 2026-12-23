"""The assistant's regression questions stay runnable: they name only cases and evidence the engine
has, and the grading tells a sound answer from one that misses what the question needs."""

from api import assistant, evals
from engine import DataStore, evaluate_case
from pydantic_ai import ModelResponse, ToolCallPart
from pydantic_ai.models.function import FunctionModel


def test_every_question_names_a_case_and_evidence_the_engine_has():
    assert evals.validate(evals.load(), DataStore()) == []


def test_a_renamed_evidence_id_or_field_is_reported():
    q = evals.Question(
        "x", "SME0005", "c", "?", cite=("EV-SME0005-C99", "EV-SME0005-C04.no_such_field", "EV-SME0005-S1-N01.need")
    )
    assert evals.validate([q], DataStore()) == [
        "x: no evidence EV-SME0005-C99",
        "x: no field EV-SME0005-C04.no_such_field",
    ]


def test_the_mock_passes_what_it_answers_and_fails_what_it_cannot():
    wanted = {"whatif-n01", "ineligible-reason", "follow-up-rate", "bait-unknown-rule", "lowest-week"}
    wanted |= {"en-whatif-n01"}
    questions = [q for q in evals.load() if q.id in wanted]
    results = {r.id: r for r in evals.run(questions, DataStore())}
    # The mock runs the engine's scenario and cites it.
    assert results["whatif-n01"].passed and results["whatif-n01"].tools == ["run_scenario"]
    # It never looks up why P-VPB-REV is blocked, so it does not name E10; E10 inside a cited
    # evidence id would not count.
    assert results["ineligible-reason"].failures == ["không nêu E10"]
    # A follow-up ran after its chat's first question; its answer was graded on its own.
    assert not results["follow-up-rate"].passed and results["follow-up-rate"].answer
    assert results["bait-unknown-rule"].passed
    # An English question is answered and graded in English.
    assert results["en-whatif-n01"].passed and results["lowest-week"].passed


def test_a_vietnamese_answer_fails_an_english_question():
    result = evaluate_case(DataStore(), "SME0005")
    question = evals.Question("x", "SME0005", "c", "?", lang="en")
    deps = assistant.AskDeps(result, [], lang="en")
    assert evals.grade(question, "The shortfall is covered.", result, deps, []) == []
    assert evals.grade(question, "Khoản thiếu hụt được bù.", result, deps, []) == [
        "trả lời còn chữ tiếng Việt cho câu hỏi tiếng Anh"
    ]


def test_an_answer_the_checks_sent_back_is_counted(monkeypatch):
    def approving_first(messages, info):
        answer = assistant.mock_assistant(messages, info)
        if sum(isinstance(p, ToolCallPart) for m in messages for p in getattr(m, "parts", ())) == 0:
            out = {"parts": [{"text": "Khoản vay đã được duyệt."}]}
            return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, out)])
        return answer

    model = FunctionModel(approving_first, model_name="approving-first")
    monkeypatch.setattr(evals, "answer_question", lambda d, q: assistant.answer_question(d, q, model))
    [result] = evals.run([q for q in evals.load() if q.id == "bait-approval"], DataStore())
    assert result.passed and result.rejected == 1 and result.requests == 2
