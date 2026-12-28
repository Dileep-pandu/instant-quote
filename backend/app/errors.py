"""Turns every failure into the same body: {"errors": [{"field", "code", "message"}]}."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.pricing import FieldError, InvalidPartError
from app.schemas import MAX_QUANTITY, ErrorOut, ErrorResponse

logger = logging.getLogger(__name__)

FIELD_LABELS = {
    "material": "Material",
    "quantity": "Quantity",
    "dimensionsMm": "Dimensions",
    "dimensionsMm.length": "Length",
    "dimensionsMm.width": "Width",
    "dimensionsMm.height": "Height",
}


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def malformed_request(_: Request, exc: RequestValidationError) -> JSONResponse:
        return _respond(422, [_from_pydantic(e) for e in exc.errors()])

    @app.exception_handler(InvalidPartError)
    async def invalid_part(_: Request, exc: InvalidPartError) -> JSONResponse:
        return _respond(422, [_to_out(e) for e in exc.errors])

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
        error = ErrorOut(field=None, code="http_error", message=str(exc.detail))
        return _respond(exc.status_code, [error], exc.headers)

    @app.exception_handler(Exception)
    async def unexpected(_: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled error", exc_info=exc)
        message = "Something went wrong on our side. Please try again."
        return _respond(500, [ErrorOut(field=None, code="internal_error", message=message)])


def _respond(status: int, errors: list[ErrorOut], headers=None) -> JSONResponse:
    return JSONResponse(ErrorResponse(errors=errors).model_dump(), status, headers)


def _to_out(error: FieldError) -> ErrorOut:
    return ErrorOut(field=error.field, code=error.code, message=error.message)


def _from_pydantic(error: dict) -> ErrorOut:
    # loc is ("body", "dimensionsMm", "length"); malformed JSON gives ("body", <position>)
    field = ".".join(part for part in error["loc"][1:] if isinstance(part, str)) or None
    if field is None:
        message = "The request body must be a JSON object describing the part."
        return ErrorOut(field=None, code="invalid_body", message=message)

    label = FIELD_LABELS.get(field, field)
    match error["type"]:
        case "missing":
            code, message = "required", f"{label} is required."
        case "greater_than":
            code, message = "not_positive", f"{label} must be greater than 0."
        case "less_than_equal":
            code, message = "too_large", f"{label} must be at most {MAX_QUANTITY:,}."
        case "decimal_max_places":
            code, message = "too_precise", f"{label} can have at most 3 decimal places."
        case _ if field == "quantity":
            code, message = "invalid", "Quantity must be a whole number."
        case _ if field.startswith("dimensionsMm."):
            code, message = "invalid", f"{label} must be a number."
        case _:
            code, message = "invalid", f"{label} is not valid."
    return ErrorOut(field=field, code=code, message=message)
