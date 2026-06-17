# TextileTrack — PRD

## Original Problem Statement
"Create android app with nice UI, for textile business, which should have purchase order, quantity, MRP price, actual price, date of purchase, date of sale and this data should be stored. Authentication and protection: Login with 6 digit PIN, along with mobile number."

## User Choices (Feb 2026)
- Self sign-up + login (mobile number + 6-digit PIN)
- PO fields: + product name, supplier name, customer name (on sale)
- Dashboard with profit metrics
- Design: Modern minimal + vibrant colorful (warm amber/terracotta palette, Material You Expressive Light — see /app/design_guidelines.json)
- Search by PO number + date filters

## Architecture
- Frontend: Expo React Native (expo-router), web preview at EXPO_PUBLIC_BACKEND_URL
- Backend: FastAPI (modular: server.py, database.py, models.py, auth_utils.py, routes/auth.py, routes/purchase_orders.py)
- DB: MongoDB (users, purchase_orders collections; uuid string ids; unique index on mobile_number)
- Auth: Custom JWT (python-jose HS256, 30-day expiry), PIN hashed with bcrypt (12 rounds), token in expo-secure-store (native) / localStorage (web)
- JWT_SECRET_KEY in /app/backend/.env

## API Endpoints (all /api prefixed)
- POST /api/auth/register {name, mobile_number, pin} → token + user
- POST /api/auth/login {mobile_number, pin} → token + user
- GET /api/auth/me (bearer)
- POST/GET/PUT/DELETE /api/purchase-orders (user-scoped, auto PO-000N numbers)
  - GET filters: ?search=, ?status=sold|in_stock, ?from_date=, ?to_date= (YYYY-MM-DD)
- GET /api/dashboard/stats → totals, net_profit ((mrp-actual)*qty for sold only), counts

## Frontend Screens
- /auth — Login/Sign Up tabs, textile hero image, custom 6-digit PIN keypad (PinPad component)
- /(tabs)/dashboard — net profit card, purchases/sales KPI cards, item counts (purchased/sold/in stock/POs), Monthly Summary, Recent Purchases + Recent Sales, logout
- /(tabs)/orders ("Purchases") — search + status & date filter chips, PO cards (IN STOCK/PARTIAL x/y/SOLD badges), FAB
- /(tabs)/sales ("Sales") — search, sale cards (profit tag, qty, sold @, total, date), FAB; tap card → edit
- /po-form — add/edit purchase (product, supplier, qty, MRP, actual, selling price?, purchase date)
- /sale-form — record/edit sale: PO picker (shows remaining stock, disables sold-out), qty, sold price (prefills from PO selling_price incl. via po_id param), customer?, sale date, live profit preview, delete (edit mode)
- /po/[id] — dark hero w/ status, Stock section (purchased/sold/remaining), Financials (margin per piece), Record-a-Sale button, edit FAB, delete (blocked if sales exist)

## Implemented (2026-02 / session 1, fork)
- ✅ Full auth (register/login/me, JWT, bcrypt PIN hashing) — per integration playbook
- ✅ Purchase Order CRUD with search, status & date filters, auto PO numbers
- ✅ Dashboard profit metrics
- ✅ All 5 screens with design-guideline styling, testIDs everywhere
- ✅ Tested: 22/22 backend pytest (/app/backend/tests/test_textiletrack.py), 14/14 frontend E2E flows (test_reports iteration 1)

## Implemented (2026-02 / session 1, feature 2: Sold Price + Monthly Summary)
- ✅ sold_price field on POs (optional; form requires it when sale_date set; backend falls back to MRP for old orders)
- ✅ Profit = (sold_price − actual_price) × qty; sold amount = sold_price × qty; purchases = actual_price × qty
- ✅ GET /api/dashboard/monthly + dashboard "Monthly Summary" cards (Investment, Sold Amount, Profit, Loss, net per month)
- ✅ PO detail shows Sold Price, Total Sold Amount, Profit Earned/Loss Incurred; form has Sold Price input with validation
- ✅ Self-tested: curl math verification (profit/loss/month buckets) + screenshot E2E (dashboard, detail, edit form prefill)
- ❌ Forgot PIN via SMS OTP — user declined ("don't add verification")

## Implemented (2026-02 / session 1, feature 3: Purchase/Sale split — "Item Sold" page)
- ✅ Sales are now separate records (sales collection) linked to POs: customer, sold price, sale date, quantity per sale; partial selling with stock tracking; oversell & sale-before-purchase blocked; PO delete blocked while sales exist
- ✅ PO simplified: product, supplier, qty, MRP, actual price, selling price (intended), purchase date; status badges IN STOCK/PARTIAL/SOLD from sold_quantity
- ✅ New Sales tab + sale form with PO picker (remaining stock shown), sold-price prefill from selling_price, live profit preview, edit/delete
- ✅ Dashboard reworked: purchased/sold/in-stock item counts, Recent Purchases + Recent Sales, monthly summary recomputed from sales
- ✅ Data migration ran: old sold POs converted to sale records; sold_price → selling_price
- ✅ Tested: pytest 22/22 rewritten for new model; testing agent frontend E2E passed (iteration 3); 1 HIGH bug (sold-price prefill via po_id param) found and FIXED + verified via screenshot; shadow* → boxShadow warnings cleaned

## Backlog / Future
- P2: Atomic PO/sale number generation (counters collection) for concurrent/multi-device use
- P2: Mongo aggregation pipeline for dashboard stats at scale
- Ideas: CSV/PDF export of orders/sales, monthly profit chart, low-stock alerts
- Declined by user: Forgot PIN via SMS OTP

## Test Credentials
See /app/memory/test_credentials.md (mobile 9876543210 / PIN 123456)
TP), CSV/PDF export of orders, monthly profit chart, low-stock alerts

## Test Credentials
See /app/memory/test_credentials.md (mobile 9876543210 / PIN 123456)
