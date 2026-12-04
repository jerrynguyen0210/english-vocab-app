"""Authenticated collocation learning endpoints."""

from uuid import UUID

from fastapi import APIRouter, Response

from app.api.dependencies import DB, CurrentUser
from app.api.errors import service_errors
from app.schemas.common_words import (
    CommonAnswerInput,
    CommonAnswerResult,
    CommonBatchStatus,
)
from app.schemas.pte_collocations import (
    CollocationBatchRequest,
    CollocationPracticeRequest,
)
from app.services.pte_collocations import answer_question, read_batch, start_batch

router = APIRouter(prefix="/pte-collocations")


@router.post("/practice/batches", response_model=CommonBatchStatus, status_code=202)
def start_collocation_practice(
    body: CollocationPracticeRequest, response: Response, db: DB, user: CurrentUser
) -> CommonBatchStatus:
    with service_errors():
        result = start_batch(db, user, body.count, source="learned", method=body.method)
    response.headers["Cache-Control"] = "no-store"
    return result


@router.post("/batches", response_model=CommonBatchStatus, status_code=202)
def start_collocation_batch(
    body: CollocationBatchRequest, response: Response, db: DB, user: CurrentUser
) -> CommonBatchStatus:
    with service_errors():
        result = start_batch(db, user, body.count)
    response.headers["Cache-Control"] = "no-store"
    return result


@router.get("/batches/{batch_id}", response_model=CommonBatchStatus)
def collocation_batch_status(
    batch_id: UUID, response: Response, db: DB, user: CurrentUser
) -> CommonBatchStatus:
    with service_errors():
        result = read_batch(db, user, batch_id)
    response.headers["Cache-Control"] = "no-store"
    return result


@router.post("/questions/{question_id}/answer", response_model=CommonAnswerResult)
def collocation_answer(
    question_id: UUID,
    body: CommonAnswerInput,
    response: Response,
    db: DB,
    user: CurrentUser,
) -> CommonAnswerResult:
    with service_errors():
        result = answer_question(db, user, question_id, body.selected_index)
    response.headers["Cache-Control"] = "no-store"
    return result
