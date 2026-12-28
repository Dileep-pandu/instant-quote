# Instant Quote

Instant pricing for CNC-machined parts: a FastAPI service that prices a part, and an
Angular front end that shows the price as the customer configures it.

- `backend/` - FastAPI pricing API
- `frontend/` - Angular app

## Backend

Needs [uv](https://docs.astral.sh/uv/) and Python 3.12+.

```sh
cd backend
uv sync
uv run fastapi dev app/main.py   # http://localhost:8000, API docs at /docs
uv run pytest                    # tests
uv run ruff check .              # lint
```

Prices, discounts, lead times and size limits live in `backend/app/catalogue.json`.
Restart the API after changing it.
