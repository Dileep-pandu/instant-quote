"""Pricing rules. Pure functions of (part, catalogue): no HTTP, no clock, no I/O.

Rounding: every amount on the breakdown is rounded half-up to the cent, and the total is the
sum of those rounded lines. The breakdown therefore always adds up to the total shown.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from app.catalogue import Catalogue, LeadTime

CENT = Decimal("0.01")
MM3_PER_CM3 = 1000

# "Close" to the next discount tier means having at least this share of its quantity.
PRICE_BREAK_THRESHOLD = Decimal("0.8")


@dataclass(frozen=True, slots=True)
class Part:
    material: str
    quantity: int
    length: Decimal
    width: Decimal
    height: Decimal


@dataclass(frozen=True, slots=True)
class FieldError:
    field: str
    code: str
    message: str


class InvalidPartError(Exception):
    """The part is well-formed, but the catalogue does not allow it."""

    def __init__(self, errors: list[FieldError]) -> None:
        super().__init__("; ".join(e.message for e in errors))
        self.errors = errors


@dataclass(frozen=True, slots=True)
class BreakdownLine:
    code: str
    label: str
    calculation: str
    amount: Decimal


@dataclass(frozen=True, slots=True)
class LeadTimePrice:
    lead_time: LeadTime
    breakdown: tuple[BreakdownLine, ...]
    total: Decimal
    unit_price: Decimal


@dataclass(frozen=True, slots=True)
class PriceBreak:
    quantity: int
    discount_percent: int
    per_part_cost: Decimal


@dataclass(frozen=True, slots=True)
class Quote:
    volume_cm3: Decimal
    per_part_cost: Decimal
    options: tuple[LeadTimePrice, ...]
    next_price_break: PriceBreak | None


def round_money(amount: Decimal) -> Decimal:
    return amount.quantize(CENT, rounding=ROUND_HALF_UP)


def price_part(part: Part, catalogue: Catalogue) -> Quote:
    """Price a part for every lead time. Raises InvalidPartError if it cannot be made."""
    material = catalogue.find_material(part.material)
    errors = _size_errors(part, catalogue)
    if material is None:
        errors.insert(
            0,
            FieldError("material", "unknown_material", "Choose a material from the catalogue."),
        )
    if material is None or errors:
        raise InvalidPartError(errors)

    machining = catalogue.machining
    volume_cm3 = part.length * part.width * part.height / MM3_PER_CM3
    per_part_cost = volume_cm3 * material.cost_per_cm3 + machining.machining_cost

    discount = catalogue.discount_for(part.quantity)
    parts_amount = round_money(per_part_cost * part.quantity)
    discount_amount = -round_money(parts_amount * discount.discount_percent / 100)

    order_lines = [
        BreakdownLine(
            "parts", "Parts", f"{_format_cost(per_part_cost)} × {part.quantity}", parts_amount
        ),
        BreakdownLine(
            "quantity_discount",
            "Quantity discount",
            f"{discount.discount_percent}%",
            discount_amount,
        ),
        BreakdownLine("setup_fee", "Setup fee", "per order", round_money(machining.setup_fee)),
    ]

    return Quote(
        volume_cm3=volume_cm3,
        per_part_cost=per_part_cost,
        options=tuple(
            _price_lead_time(lead_time, order_lines, part.quantity)
            for lead_time in catalogue.lead_times
        ),
        next_price_break=_next_price_break(part.quantity, per_part_cost, catalogue),
    )


def _price_lead_time(
    lead_time: LeadTime, order_lines: list[BreakdownLine], quantity: int
) -> LeadTimePrice:
    subtotal = sum((line.amount for line in order_lines), Decimal(0))
    adjustment = BreakdownLine(
        "lead_time",
        f"{lead_time.name} lead time",
        f"×{lead_time.multiplier}",
        round_money(subtotal * lead_time.multiplier) - subtotal,
    )
    total = subtotal + adjustment.amount
    return LeadTimePrice(
        lead_time=lead_time,
        breakdown=(*order_lines, adjustment),
        total=total,
        unit_price=round_money(total / quantity),
    )


def _next_price_break(
    quantity: int, per_part_cost: Decimal, catalogue: Catalogue
) -> PriceBreak | None:
    tier = catalogue.next_discount_after(quantity)
    if tier is None or quantity < tier.min_quantity * PRICE_BREAK_THRESHOLD:
        return None
    return PriceBreak(
        quantity=tier.min_quantity,
        discount_percent=tier.discount_percent,
        per_part_cost=round_money(per_part_cost * (100 - tier.discount_percent) / 100),
    )


def _size_errors(part: Part, catalogue: Catalogue) -> list[FieldError]:
    max_size = catalogue.machining.max_size_mm
    return [
        FieldError(
            f"dimensionsMm.{name}",
            "too_large",
            f"{name.capitalize()} must be at most {limit} mm.",
        )
        for name in ("length", "width", "height")
        if getattr(part, name) > (limit := getattr(max_size, name))
    ]


def _format_cost(cost: Decimal) -> str:
    """Two decimals normally, up to four when the exact cost needs them."""
    rounded = cost.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
    whole, _, decimals = str(rounded).partition(".")
    return f"{whole}.{decimals.rstrip('0').ljust(2, '0')}"
