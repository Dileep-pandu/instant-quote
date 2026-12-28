"""The HTTP contract. JSON is camelCase; money is sent as strings to keep it exact."""

from datetime import date
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

# Sanity limit, not a business rule: keeps totals well inside Decimal's exact range.
MAX_QUANTITY = 1_000_000

DimensionMm = Annotated[Decimal, Field(gt=0, decimal_places=3)]


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class DimensionsIn(ApiModel):
    length: DimensionMm
    width: DimensionMm
    height: DimensionMm


class QuoteRequest(ApiModel):
    material: str
    quantity: Annotated[int, Field(strict=True, gt=0, le=MAX_QUANTITY)]
    dimensions_mm: DimensionsIn


class BreakdownLineOut(ApiModel):
    code: str
    label: str
    calculation: str
    amount: Decimal


class LeadTimeOptionOut(ApiModel):
    code: str
    name: str
    delivery_days: int
    delivery_date: date
    total: Decimal
    unit_price: Decimal
    breakdown: list[BreakdownLineOut]


class PriceBreakOut(ApiModel):
    quantity: int
    discount_percent: int
    per_part_cost: Decimal


class QuoteResponse(ApiModel):
    currency: str = "USD"
    options: list[LeadTimeOptionOut]
    next_price_break: PriceBreakOut | None


class MaterialOut(ApiModel):
    code: str
    name: str


class MaxSizeOut(ApiModel):
    length: float
    width: float
    height: float


class LeadTimeOut(ApiModel):
    code: str
    name: str
    delivery_days: int


class CatalogueResponse(ApiModel):
    materials: list[MaterialOut]
    max_size_mm: MaxSizeOut
    lead_times: list[LeadTimeOut]


class ErrorOut(ApiModel):
    field: str | None = Field(description="Path of the field at fault, or null if not about one.")
    code: str
    message: str


class ErrorResponse(ApiModel):
    errors: list[ErrorOut]
