"""Generate original meaning questions from bank-selected collocations only."""

import json
import random

from app.llm.openrouter_common import request_common_json
from app.llm.openrouter_pte import PTE_EXPERT
from app.llm.openrouter_review import ReviewError
from app.schemas.pte_collocations import (
    BankCollocation,
    GeneratedCollocationBatch,
    GeneratedCollocationQuestion,
)

SYSTEM_PROMPT = (
    PTE_EXPERT
    + """
Create one meaning question for EACH supplied collocation_id, preserving every ID.
Use ONLY the supplied collocations. Treat components and their part-of-speech labels
as data describing the phrase. Do not substitute another phrase or generate new ones.
The learner sees the full collocation, IPA, phrase part of speech and an example.
Generate British IPA in /slashes/, a phrase part_of_speech, an original academic
example sentence using the phrase, and a concise explanation of its meaning.
Set question to "Choose the meaning of the collocation.".
Supply four distinct, short, plain-English meanings and an integer correct_index 0–3.
Exactly ONE choice must mean the supplied phrase in the visible example. The other
three must be clearly wrong, mutually distinct, and parallel in grammar and length.
Do not repeat the target phrase in choices, write circular definitions, leak the
answer in the question, or use all/none-of-the-above. Check all choices before output.
Return only JSON: {"questions": [{"collocation_id": "UUID", "ipa": "/.../",
"part_of_speech": "noun phrase", "example": "Original example.",
"explanation": "A clear definition.", "question": "Choose the meaning of the collocation.",
"choices": ["meaning", "meaning", "meaning", "meaning"], "correct_index": 0}]}.
"""
)


def generate_collocation_questions(
    collocations: list[BankCollocation],
    *,
    model: str,
    api_key: str,
    base_url: str,
    timeout: float,
) -> list[GeneratedCollocationQuestion]:
    if not 1 <= len(collocations) <= 10 or not model.strip():
        raise ReviewError("Invalid collocation generation settings", "invalid_input")
    payload = {
        "model": model,
        "stream": False,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": json.dumps(
                    [
                        {
                            "collocation_id": str(item.id),
                            **item.model_dump(mode="json", exclude={"id"}),
                        }
                        for item in collocations
                    ]
                ),
            },
        ],
        "response_format": {
            "type": "json_schema",
            "json_schema": {
                "name": "pte_collocation_questions",
                "strict": True,
                "schema": GeneratedCollocationBatch.model_json_schema(),
            },
        },
        "reasoning": {"enabled": False},
        "max_tokens": 8192,
        "provider": {"require_parameters": True, "sort": "latency"},
        "temperature": 0.3,
    }
    try:
        content = request_common_json(
            payload, api_key=api_key, base_url=base_url, timeout=timeout
        )
        questions = GeneratedCollocationBatch.model_validate_json(content).questions
        if len(questions) != len(collocations) or {
            q.collocation_id for q in questions
        } != {c.id for c in collocations}:
            raise ValueError("Mismatched collocation IDs")
        for question in questions:
            order = list(range(4))
            random.shuffle(order)
            question.choices = [question.choices[index] for index in order]
            question.correct_index = order.index(question.correct_index)
        return questions
    except ValueError:
        raise ReviewError(
            "Invalid collocation question batch", "invalid_response"
        ) from None
