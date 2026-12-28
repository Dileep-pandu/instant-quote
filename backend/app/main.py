from datetime import UTC, date, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI

from app.catalogue import Catalogue, get_catalogue
from app.errors import register_error_handlers
from app.pricing import LeadTimePrice, Part, price_part
from app.schemas import (
    BreakdownLineOut,
    CatalogueResponse,
    ErrorResponse,
    LeadTimeOptionOut,
    LeadTimeOut,
    MaterialOut,
    MaxSizeOut,
    PriceBreakOut,
    QuoteRequest,
    QuoteResponse,
)


def get_today() -> date:
    return datetime.now(UTC).date()


CatalogueDep = Annotated[Catalogue, Depends(get_catalogue)]
TodayDep = Annotated[date, Depends(get_today)]

router = APIRouter(prefix="/api")


@router.get("/catalogue")
def read_catalogue(catalogue: CatalogueDep) -> CatalogueResponse:
    """What the order form needs. Costs and multipliers stay on the server."""
    max_size = catalogue.machining.max_size_mm
    return CatalogueResponse(
        materials=[MaterialOut(code=m.code, name=m.name) for m in catalogue.materials],
        max_size_mm=MaxSizeOut(
            length=max_size.length, width=max_size.width, height=max_size.height
        ),
        lead_times=[
            LeadTimeOut(code=lt.code, name=lt.name, delivery_days=lt.delivery_days)
            for lt in catalogue.lead_times
        ],
    )


@router.post("/quotes", responses={422: {"model": ErrorResponse}})
def create_quote(request: QuoteRequest, catalogue: CatalogueDep, today: TodayDep) -> QuoteResponse:
    """Price a part for every lead time. Nothing is stored."""
    size = request.dimensions_mm
    part = Part(request.material, request.quantity, size.length, size.width, size.height)
    quote = price_part(part, catalogue)
    offer = quote.next_price_break
    return QuoteResponse(
        options=[_to_option(priced, today) for priced in quote.options],
        next_price_break=offer
        and PriceBreakOut(
            quantity=offer.quantity,
            discount_percent=offer.discount_percent,
            per_part_cost=offer.per_part_cost,
        ),
    )


def _to_option(priced: LeadTimePrice, today: date) -> LeadTimeOptionOut:
    lead_time = priced.lead_time
    return LeadTimeOptionOut(
        code=lead_time.code,
        name=lead_time.name,
        delivery_days=lead_time.delivery_days,
        delivery_date=today + timedelta(days=lead_time.delivery_days),
        total=priced.total,
        unit_price=priced.unit_price,
        breakdown=[
            BreakdownLineOut(
                code=line.code, label=line.label, calculation=line.calculation, amount=line.amount
            )
            for line in priced.breakdown
        ],
    )


app = FastAPI(title="Instant Quote API")
app.include_router(router)
register_error_handlers(app)
