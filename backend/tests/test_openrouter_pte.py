"""PTE expert instructions retain the shared validated provider contracts."""

import json
from uuid import uuid4

import pytest

from app.llm.openrouter_pte import generate_bank_words, generate_pte_questions
from app.llm.openrouter_review import ReviewError
from app.schemas.common_words import BankWord


def test_bank_uses_pte_expert_prompt_and_validates_output(monkeypatch):
    calls = []
    monkeypatch.setattr(
        "app.llm.openrouter_common_bank.model_providers", lambda *a, **k: ["test"]
    )

    def request(payload, **kwargs):
        calls.append(payload)
        return json.dumps(
            {
                "words": [
                    {
                        "word": "hypothesis",
                        "part_of_speech": "noun",
                        "english_explanation": "An idea proposed for testing.",
                        "example_sentence": "The researchers tested their hypothesis.",
                        "ipa": "/haɪˈpɒθəsɪs/",
                    }
                ]
            }
        )

    monkeypatch.setattr("app.llm.openrouter_common_bank.request_common_json", request)
    result = generate_bank_words(
        1, ["analysis"], model="test/model", api_key="placeholder"
    )
    assert result[0].word == "hypothesis"
    prompt = calls[0]["messages"][0]["content"]
    assert "expert PTE Academic" in prompt
    assert "A2-B2" not in prompt
    assert "excluded_words" in prompt
    assert "TASK: GENERATE PTE VOCABULARY" in prompt
    assert "TASK AND SENSE" not in prompt
    assert '"questions"' not in prompt
    assert json.loads(calls[0]["messages"][1]["content"]) == {
        "count": 1,
        "excluded_words": ["analysis"],
    }
    monkeypatch.setattr(
        "app.llm.openrouter_common_bank.request_common_json",
        lambda *a, **k: '{"words": []}',
    )
    with pytest.raises(ReviewError):
        generate_bank_words(1, [], model="test/model", api_key="placeholder")


def test_pte_quiz_preserves_bank_identity_and_expert_instructions(monkeypatch):
    word = BankWord(
        id=uuid4(),
        word="hypothesis",
        ipa=None,
        part_of_speech="noun",
        english_explanation="An idea proposed for testing.",
        example_sentence=None,
    )

    def request(payload, **kwargs):
        prompt = payload["messages"][0]["content"]
        assert "expert PTE Academic" in prompt
        assert "Exactly ONE must fit" in prompt
        assert "ACADEMIC QUALITY EXAMPLES" in prompt
        assert "TASK: GENERATE PTE VOCABULARY" not in prompt
        return json.dumps(
            {
                "questions": [
                    {
                        "common_word_id": str(word.id),
                        "question": "Choose the meaning of the word.",
                        "choices": [
                            "An idea proposed for testing",
                            "A confirmed historical date",
                            "A type of machine",
                            "A financial payment",
                        ],
                        "correct_index": 0,
                    }
                ]
            }
        )

    monkeypatch.setattr("app.llm.openrouter_common.request_common_json", request)
    result = generate_pte_questions([word], model="test/model", api_key="placeholder")
    assert result[0].common_word_id == word.id
    assert result[0].choices[result[0].correct_index] == "An idea proposed for testing"


def test_pte_repair_preserves_identity_and_uses_expert_prompt(monkeypatch):
    from app.llm.openrouter_pte import repair_bank_words
    from app.schemas.common_word_bank import GeneratedBankWord

    entry = GeneratedBankWord(
        word="hypothesis",
        part_of_speech="noun",
        english_explanation="An idea proposed for testing.",
        example_sentence="The researchers tested their hypothesis.",
        ipa="/test/",
    )

    def request(count, data, prompt, **kwargs):
        assert "expert PTE Academic" in prompt
        assert "same order and spelling" in prompt
        assert count == 1
        return [entry]

    monkeypatch.setattr("app.llm.openrouter_pte._request_bank_words", request)
    assert repair_bank_words(
        [entry.model_dump()], model="test/model", api_key="placeholder"
    ) == [entry]
    with pytest.raises(ReviewError, match="identities"):
        repair_bank_words(
            [{**entry.model_dump(), "word": "analysis"}],
            model="test/model",
            api_key="placeholder",
        )
