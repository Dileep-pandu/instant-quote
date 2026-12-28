from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.catalogue import get_catalogue
from app.main import app, get_today

WORKED_EXAMPLE = {
    "material": "aluminium-6061",
    "quantity": 25,
    "dimensionsMm": {"length": 50, "width": 40, "height": 20},
}


@pytest.fixture
def client():
    app.dependency_overrides[get_today] = lambda: date(2026, 12, 28)
    yield TestClient(app, raise_server_exceptions=False)
    app.dependency_overrides.clear()


def body(**overrides) -> dict:
    """The worked example with overrides; dimensions are merged, and None removes a key."""
    size = WORKED_EXAMPLE["dimensionsMm"] | overrides.pop("dimensionsMm", {})
    merged = WORKED_EXAMPLE | {"dimensionsMm": size} | overrides
    return {k: v for k, v in merged.items() if v is not None}


def test_catalogue_exposes_form_data_but_not_costs(client):
    response = client.get("/api/catalogue")

    assert response.status_code == 200
    data = response.json()
    assert data["materials"][0] == {"code": "aluminium-6061", "name": "Aluminium 6061"}
    assert len(data["materials"]) == 4
    assert data["maxSizeMm"] == {"length": 400, "width": 400, "height": 150}
    assert [lt["code"] for lt in data["leadTimes"]] == ["economy", "standard", "expedited"]


def test_quotes_the_worked_example(client):
    response = client.post("/api/quotes", json=WORKED_EXAMPLE)

    assert response.status_code == 200
    data = response.json()
    assert [(o["code"], o["total"], o["deliveryDate"]) for o in data["options"]] == [
        ("economy", "304.20", "2027-01-07"),
        ("standard", "338.00", "2027-01-02"),
        ("expedited", "507.00", "2026-12-30"),
    ]
    assert data["options"][1] == {
        "code": "standard",
        "name": "Standard",
        "deliveryDays": 5,
        "deliveryDate": "2027-01-02",
        "total": "338.00",
        "unitPrice": "13.52",
        "breakdown": [
            {"code": "parts", "label": "Parts", "calculation": "12.80 × 25", "amount": "320.00"},
            {
                "code": "quantity_discount",
                "label": "Quantity discount",
                "calculation": "10%",
                "amount": "-32.00",
            },
            {
                "code": "setup_fee",
                "label": "Setup fee",
                "calculation": "per order",
                "amount": "50.00",
            },
            {
                "code": "lead_time",
                "label": "Standard lead time",
                "calculation": "×1.0",
                "amount": "0.00",
            },
        ],
    }
    assert data["nextPriceBreak"] is None


def test_offers_a_price_break(client):
    data = client.post("/api/quotes", json=body(quantity=9)).json()
    assert data["nextPriceBreak"] == {
        "quantity": 10,
        "discountPercent": 10,
        "perPartCost": "11.52",
    }


@pytest.mark.parametrize(
    ("overrides", "field", "code", "message"),
    [
        ({"material": None}, "material", "required", "Material is required."),
        ({"material": "gold"}, "material", "unknown_material", "Choose a material from the catalogue."),
        ({"material": 5}, "material", "invalid", "Material is not valid."),
        ({"quantity": None}, "quantity", "required", "Quantity is required."),
        ({"quantity": 0}, "quantity", "not_positive", "Quantity must be greater than 0."),
        ({"quantity": -1}, "quantity", "not_positive", "Quantity must be greater than 0."),
        ({"quantity": 2.5}, "quantity", "invalid", "Quantity must be a whole number."),
        ({"quantity": 1_000_001}, "quantity", "too_large", "Quantity must be at most 1,000,000."),
        ({"dimensionsMm": {"length": 0}}, "dimensionsMm.length", "not_positive", "Length must be greater than 0."),
        ({"dimensionsMm": {"width": -5}}, "dimensionsMm.width", "not_positive", "Width must be greater than 0."),
        ({"dimensionsMm": {"height": 151}}, "dimensionsMm.height", "too_large", "Height must be at most 150 mm."),
        ({"dimensionsMm": {"height": "tall"}}, "dimensionsMm.height", "invalid", "Height must be a number."),
        ({"dimensionsMm": {"height": None}}, "dimensionsMm.height", "invalid", "Height must be a number."),
        ({"dimensionsMm": {"length": 1.2345}}, "dimensionsMm.length", "too_precise", "Length can have at most 3 decimal places."),
    ],
)  # fmt: skip
def test_field_errors(client, overrides, field, code, message):
    response = client.post("/api/quotes", json=body(**overrides))

    assert response.status_code == 422
    assert response.json() == {"errors": [{"field": field, "code": code, "message": message}]}


def test_missing_dimension(client):
    request = body()
    del request["dimensionsMm"]["height"]
    response = client.post("/api/quotes", json=request)
    assert response.json()["errors"] == [
        {"field": "dimensionsMm.height", "code": "required", "message": "Height is required."}
    ]


def test_reports_several_field_errors_together(client):
    response = client.post("/api/quotes", json=body(quantity=0, dimensionsMm={"length": -1}))
    assert {e["field"] for e in response.json()["errors"]} == {"quantity", "dimensionsMm.length"}


@pytest.mark.parametrize("content", ["", "{not json", "[]"])
def test_unreadable_body_uses_the_same_error_shape(client, content):
    response = client.post(
        "/api/quotes", content=content, headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 422
    assert [(e["field"], e["code"]) for e in response.json()["errors"]] == [(None, "invalid_body")]


def test_unknown_route_uses_the_same_error_shape(client):
    response = client.get("/api/nope")
    assert response.status_code == 404
    assert response.json()["errors"][0]["field"] is None


def test_unexpected_failure_hides_details(client):
    def broken():
        raise RuntimeError("secret detail")

    app.dependency_overrides[get_catalogue] = broken
    response = client.get("/api/catalogue")

    assert response.status_code == 500
    assert response.json()["errors"][0]["code"] == "internal_error"
    assert "secret" not in response.text
