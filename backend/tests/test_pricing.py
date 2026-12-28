from decimal import Decimal

import pytest

from app.catalogue import get_catalogue
from app.pricing import InvalidPartError, Part, Quote, price_part, round_money


def make_part(**overrides) -> Part:
    """The assignment's worked example, with overrides."""
    values = {
        "material": "aluminium-6061",
        "quantity": 25,
        "length": Decimal(50),
        "width": Decimal(40),
        "height": Decimal(20),
    }
    return Part(**(values | overrides))


def price(**overrides) -> Quote:
    return price_part(make_part(**overrides), get_catalogue())


def option(quote: Quote, code: str):
    return next(o for o in quote.options if o.lead_time.code == code)


def test_reproduces_the_worked_example():
    quote = price()
    standard = option(quote, "standard")

    assert quote.volume_cm3 == Decimal(40)
    assert quote.per_part_cost == Decimal("12.80")
    assert [(line.code, line.calculation, str(line.amount)) for line in standard.breakdown] == [
        ("parts", "12.80 × 25", "320.00"),
        ("quantity_discount", "10%", "-32.00"),
        ("setup_fee", "per order", "50.00"),
        ("lead_time", "×1.0", "0.00"),
    ]
    assert str(standard.total) == "338.00"
    assert str(standard.unit_price) == "13.52"


@pytest.mark.parametrize(
    ("code", "total", "unit_price"),
    [
        ("economy", "304.20", "12.17"),
        ("standard", "338.00", "13.52"),
        ("expedited", "507.00", "20.28"),
    ],
)
def test_lead_time_multiplies_the_whole_order_including_setup(code, total, unit_price):
    priced = option(price(), code)
    assert (str(priced.total), str(priced.unit_price)) == (total, unit_price)


@pytest.mark.parametrize(
    ("material", "per_part_cost"),
    [
        ("aluminium-6061", "12.80"),
        ("stainless-304", "20.00"),
        ("brass-c360", "18.00"),
        ("pom", "10.40"),
    ],
)
def test_each_material_uses_its_own_cost(material, per_part_cost):
    assert price(material=material).per_part_cost == Decimal(per_part_cost)


@pytest.mark.parametrize(
    ("quantity", "calculation"),
    [(1, "0%"), (9, "0%"), (10, "10%"), (99, "10%"), (100, "20%"), (5000, "20%")],
)
def test_discount_tier_boundaries(quantity, calculation):
    discount = option(price(quantity=quantity), "standard").breakdown[1]
    assert discount.calculation == calculation


def test_setup_fee_is_charged_once_and_not_discounted():
    # 12.80 x 100 = 1280.00, less 20% = 1024.00, plus one 50.00 setup fee
    assert option(price(quantity=100), "standard").total == Decimal("1074.00")


@pytest.mark.parametrize(
    ("amount", "rounded"),
    [("0.004", "0.00"), ("0.005", "0.01"), ("0.015", "0.02"), ("0.025", "0.03"), ("2.675", "2.68")],
)
def test_rounds_half_up(amount, rounded):
    assert str(round_money(Decimal(amount))) == rounded


def test_breakdown_always_adds_up_to_the_total():
    for quantity in (1, 3, 7, 11, 99, 101):
        for size in ("0.1", "3.33", "17.77", "149.99"):
            quote = price(quantity=quantity, length=Decimal(size), height=Decimal(size))
            for priced in quote.options:
                assert sum(line.amount for line in priced.breakdown) == priced.total


def test_shows_extra_decimals_when_the_per_part_cost_needs_them():
    # 1 cm3 of POM adds 0.06; a tenth of that adds 0.006
    quote = price(material="pom", length=Decimal(10), width=Decimal(10), height=Decimal(1))
    assert option(quote, "standard").breakdown[0].calculation == "8.006 × 25"


def test_accepts_a_part_exactly_at_the_maximum_size():
    assert price(length=Decimal(400), width=Decimal(400), height=Decimal(150)).options


def test_reports_every_problem_at_once():
    with pytest.raises(InvalidPartError) as caught:
        price(material="unobtanium", length=Decimal("400.01"), height=Decimal(151))

    assert [(e.field, e.code) for e in caught.value.errors] == [
        ("material", "unknown_material"),
        ("dimensionsMm.length", "too_large"),
        ("dimensionsMm.height", "too_large"),
    ]
    assert caught.value.errors[1].message == "Length must be at most 400 mm."


def test_size_limit_does_not_rotate_the_part():
    # 150 x 150 x 400 would fit on its side, but the height limit applies as entered
    with pytest.raises(InvalidPartError):
        price(length=Decimal(150), width=Decimal(150), height=Decimal(400))


@pytest.mark.parametrize("quantity", [1, 7, 10, 79, 100, 500])
def test_no_price_break_when_the_next_tier_is_not_close(quantity):
    assert price(quantity=quantity).next_price_break is None


@pytest.mark.parametrize(
    ("quantity", "next_quantity", "percent", "per_part"),
    [(8, 10, 10, "11.52"), (9, 10, 10, "11.52"), (80, 100, 20, "10.24"), (99, 100, 20, "10.24")],
)
def test_offers_the_next_price_break_when_close(quantity, next_quantity, percent, per_part):
    offer = price(quantity=quantity).next_price_break
    assert (offer.quantity, offer.discount_percent, str(offer.per_part_cost)) == (
        next_quantity,
        percent,
        per_part,
    )
