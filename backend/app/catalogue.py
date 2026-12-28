"""The pricing catalogue: typed models plus a loader for catalogue.json.

Prices are strings in the JSON so they become exact Decimals and never pass through float.
"""

from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

CATALOGUE_PATH = Path(__file__).with_name("catalogue.json")


class CatalogueModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, frozen=True, extra="forbid"
    )


class Material(CatalogueModel):
    code: str
    name: str
    cost_per_cm3: Decimal


class Size(CatalogueModel):
    length: Decimal
    width: Decimal
    height: Decimal


class Machining(CatalogueModel):
    setup_fee: Decimal
    machining_cost: Decimal
    max_size_mm: Size


class QuantityDiscount(CatalogueModel):
    min_quantity: int
    discount_percent: int


class LeadTime(CatalogueModel):
    code: str
    name: str
    multiplier: Decimal
    delivery_days: int


class Catalogue(CatalogueModel):
    materials: tuple[Material, ...]
    machining: Machining
    quantity_discounts: tuple[QuantityDiscount, ...]
    lead_times: tuple[LeadTime, ...]

    def find_material(self, code: str) -> Material | None:
        return next((m for m in self.materials if m.code == code), None)

    def discount_for(self, quantity: int) -> QuantityDiscount:
        """The highest tier this quantity reaches."""
        reached = (d for d in self.quantity_discounts if d.min_quantity <= quantity)
        return max(reached, key=lambda d: d.min_quantity)

    def next_discount_after(self, quantity: int) -> QuantityDiscount | None:
        """The first tier this quantity has not reached, if there is one."""
        ahead = (d for d in self.quantity_discounts if d.min_quantity > quantity)
        return min(ahead, key=lambda d: d.min_quantity, default=None)


@lru_cache
def get_catalogue() -> Catalogue:
    return Catalogue.model_validate_json(CATALOGUE_PATH.read_text(encoding="utf-8"))
