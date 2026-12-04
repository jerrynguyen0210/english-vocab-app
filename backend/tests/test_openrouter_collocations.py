"""Provider requests preserve bank identities and validate generated questions."""

import json
import uuid

import pytest

from app.llm import openrouter_collocations as llm
from app.llm.openrouter_review import ReviewError
from app.schemas.pte_collocations import BankCollocation


def entry():
    return BankCollocation(
        id=uuid.uuid4(),
        collocation="abstract concept",
        component_1="abstract",
        component_1_pos="adj",
        component_2="concept",
        component_2_pos="n",
    )


def output(item):
    return {
        "collocation_id": str(item.id),
        "ipa": "/test/",
        "part_of_speech": "noun phrase",
        "example": "Justice is an abstract concept.",
        "explanation": "An idea rather than a physical thing.",
        "question": "Choose the meaning of the collocation.",
        "choices": [
            "An idea rather than a physical thing",
            "A sudden change in weather",
            "A regular payment for work",
            "A journey by train",
        ],
        "correct_index": 0,
    }


def generate(item):
    return llm.generate_collocation_questions(
        [item],
        model="test/model",
        api_key="placeholder",
        base_url="https://example.invalid",
        timeout=30,
    )


def test_generation_includes_components_and_shuffles_key_with_choices(monkeypatch):
    item = entry()

    def request(payload, **kwargs):
        inputs = json.loads(payload["messages"][1]["content"])
        assert inputs == [
            {"collocation_id": str(item.id), **item.model_dump(exclude={"id"})}
        ]
        assert payload["response_format"]["json_schema"]["strict"] is True
        return json.dumps({"questions": [output(item)]})

    monkeypatch.setattr(llm, "request_common_json", request)
    monkeypatch.setattr(llm.random, "shuffle", lambda values: values.reverse())
    result = generate(item)[0]
    assert result.correct_index == 3
    assert result.choices[result.correct_index] == output(item)["choices"][0]


@pytest.mark.parametrize(
    "invalid", ["id", "duplicate", "partial", "ipa", "choices", "key"]
)
def test_invalid_provider_output_is_rejected(monkeypatch, invalid):
    item = entry()
    question = output(item)
    questions = [question]
    if invalid == "id":
        question["collocation_id"] = str(uuid.uuid4())
    elif invalid == "duplicate":
        questions.append(question)
    elif invalid == "partial":
        questions = []
    elif invalid == "ipa":
        question["ipa"] = "invalid"
    elif invalid == "choices":
        question["choices"] = ["same"] * 4
    else:
        question["correct_index"] = True
    monkeypatch.setattr(
        llm,
        "request_common_json",
        lambda *args, **kwargs: json.dumps({"questions": questions}),
    )
    with pytest.raises(ReviewError, match="Invalid collocation"):
        generate(item)
