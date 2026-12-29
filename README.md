# Instant Quote

Instant pricing for CNC-machined parts: a FastAPI service that prices a part, and an
Angular front end that shows the price as the customer configures it.

- `backend/` - FastAPI pricing API
- `frontend/` - Angular app

## Run it

You need [uv](https://docs.astral.sh/uv/) with Python 3.12+, and Node 24 (or 22.12+).
Start the API and the front end in two terminals.

```sh
cd backend
uv sync
uv run fastapi dev app/main.py   # http://localhost:8000, API docs at /docs
```

```sh
cd frontend
npm ci
npm start                        # http://localhost:4200
```

Open http://localhost:4200. The dev server forwards `/api` to port 8000 (`proxy.conf.json`).

## Test and build

```sh
cd backend
uv run pytest
uv run ruff check .
```

```sh
cd frontend
npm test
npm run format:check
npm run build                    # output in dist/frontend/browser
```

The built front end calls `/api` on its own origin, so in production serve both behind one host.

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/catalogue` | Materials, maximum size and lead times for the form |
| `POST /api/quotes` | Prices a part for every lead time, with breakdown, total and unit price |

```sh
curl -X POST http://localhost:8000/api/quotes -H "Content-Type: application/json" \
  -d '{"material":"aluminium-6061","quantity":25,"dimensionsMm":{"length":50,"width":40,"height":20}}'
```

Every failure has the same body. `field` is the path of the input at fault, or `null`:

```json
{ "errors": [{ "field": "dimensionsMm.height", "code": "too_large", "message": "Height must be at most 150 mm." }] }
```

To change prices, edit `backend/app/catalogue.json` and restart the API.

## Approach

**Money.** Prices are `Decimal` from the JSON file to the response, and are sent as strings. The
front end only formats them. Each breakdown line is rounded half-up to the cent and the total is
the sum of the rounded lines, so the breakdown always adds up. The unit price is the total divided
by the quantity, rounded, so unit price × quantity can differ from the total by a few cents.

**Who knows what.** All pricing rules live in `backend/app/pricing.py`, as pure functions with no
HTTP or clock. The front end does no price maths, and the catalogue endpoint leaves out costs and
multipliers. The form checks only obvious mistakes, with size limits taken from the catalogue. The
API checks everything again. Rules only the API has, such as the maximum quantity, still appear
against the right field, because form controls are named like the request.

**Live repricing** (`frontend/src/app/quote/live-quote.ts`). Each edit immediately removes the old
price and cancels the request in flight, then waits 300 ms before sending a new one. The wait is
inside `switchMap`: with `debounceTime` in front of it, the old price would stay next to new values
until typing stopped.

**While editing.** "Too large" shows at once, because more typing cannot fix it. Other messages
wait until the customer leaves the field, so `0` on the way to `0.5` is not an error. The lead time
cards stay in place without prices, so the page does not jump.

## Assumptions

- A quote covers one part. The scenario mentions adding several, but the task, the example payload
  and the pricing rules describe one.
- The lead time multiplier applies to the whole order, including the setup fee.
- The quantity discount applies to material and machining, not to the setup fee.
- Delivery dates count calendar days from today in UTC. Weekends and holidays are not skipped.
- Size limits apply to length, width and height as entered; the part is not rotated to fit.
- Dimensions can have up to 3 decimal places, and quantity is at most 1,000,000.
- The next discount tier is "close" from 80% of its quantity: 8 for the 10 tier, 80 for the 100
  tier. The offer shows the per-part cost before setup fee and lead time, as in the brief's example.

## Trade-offs

- Removing the price on every edit means it disappears briefly while typing. I preferred that to
  showing a price that does not match the form.
- Angular 21 rather than 22, because 22 needs Node 24.15 or newer.
- Reactive forms rather than signal forms, for a stable, well-known API.
- The TypeScript API types are written by hand and could drift from the API.

## With more time

- Generate the TypeScript types from the OpenAPI schema.
- Quote several parts in one order.
- Add browser end-to-end tests, and run all checks in CI.
- Use business days for delivery dates.
