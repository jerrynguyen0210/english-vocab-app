"""Collocation generation contracts; answer keys stay on the server."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common_word_bank import GeneratedBankWord
from app.schemas.common_words import GeneratedCommonQuestion


class CollocationBatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    count: int = Field(ge=1, le=50, strict=True)


class CollocationPracticeRequest(CollocationBatchRequest):
    method: Literal["yesterday", "sm2"] = "yesterday"


class BankCollocation(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    collocation: str
    component_1: str
    component_1_pos: str
    component_2: str
    component_2_pos: str


class GeneratedCollocationQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    collocation_id: UUID
    ipa: str = Field(min_length=3, max_length=120)
    part_of_speech: str = Field(min_length=1, max_length=80)
    example: str = Field(min_length=1, max_length=1000)
    explanation: str = Field(min_length=1, max_length=1000)
    question: str = Field(min_length=1, max_length=1000)
    choices: list[str] = Field(min_length=4, max_length=4)
    correct_index: int = Field(ge=0, le=3, strict=True)

    @field_validator("choices")
    @classmethod
    def distinct_choices(cls, values: list[str]) -> list[str]:
        return GeneratedCommonQuestion.distinct_choices(values)

    @field_validator("ipa")
    @classmethod
    def pronunciation(cls, value: str) -> str:
        return GeneratedBankWord.pronunciation(value)


class GeneratedCollocationBatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    questions: list[GeneratedCollocationQuestion] = Field(min_length=1, max_length=10)
