"""TextileTrack backend regression tests.
Covers auth (register/login/me), purchase-orders CRUD, filters and dashboard math.
"""
import os
import random
import pytest
import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://textile-order-hub-4.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"


def _mobile() -> str:
    return "9" + "".join(str(random.randint(0, 9)) for _ in range(9))


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def user_ctx(session):
    mobile = _mobile()
    payload = {"name": "TEST Trader", "mobile_number": mobile, "pin": "123456"}
    r = session.post(f"{API}/auth/register", json=payload)
    assert r.status_code == 201, r.text
    data = r.json()
    assert "access_token" in data and data["user"]["mobile_number"] == mobile
    token = data["access_token"]
    yield {"mobile": mobile, "token": token, "user_id": data["user"]["id"]}


@pytest.fixture
def auth_headers(user_ctx):
    return {"Authorization": f"Bearer {user_ctx['token']}", "Content-Type": "application/json"}


# ---------------- Auth ----------------
class TestAuth:
    def test_health(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200
        assert "running" in r.json().get("message", "").lower()

    def test_register_duplicate_rejected(self, session, user_ctx):
        r = session.post(f"{API}/auth/register", json={
            "name": "Dup", "mobile_number": user_ctx["mobile"], "pin": "123456"
        })
        assert r.status_code == 400

    def test_register_invalid_pin(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "X", "mobile_number": _mobile(), "pin": "12"
        })
        assert r.status_code == 422

    def test_register_invalid_mobile(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "X", "mobile_number": "abc", "pin": "123456"
        })
        assert r.status_code == 422

    def test_login_success(self, session, user_ctx):
        r = session.post(f"{API}/auth/login", json={
            "mobile_number": user_ctx["mobile"], "pin": "123456"
        })
        assert r.status_code == 200
        assert "access_token" in r.json()

    def test_login_wrong_pin(self, session, user_ctx):
        r = session.post(f"{API}/auth/login", json={
            "mobile_number": user_ctx["mobile"], "pin": "999999"
        })
        assert r.status_code == 401

    def test_login_unknown_mobile(self, session):
        r = session.post(f"{API}/auth/login", json={
            "mobile_number": "1234567000", "pin": "123456"
        })
        assert r.status_code == 401

    def test_me_no_token(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_with_token(self, session, user_ctx, auth_headers):
        r = session.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["mobile_number"] == user_ctx["mobile"]


# ---------------- Purchase Orders CRUD ----------------
class TestPurchaseOrders:
    created_ids: list = []

    def test_create_po_auto_number(self, session, auth_headers):
        payload = {
            "product_name": "TEST Cotton Saree",
            "supplier_name": "TEST Ram Textiles",
            "quantity": 10,
            "mrp_price": 1500,
            "actual_price": 1000,
            "purchase_date": "2026-01-10",
        }
        r = session.post(f"{API}/purchase-orders", json=payload, headers=auth_headers)
        assert r.status_code == 201, r.text
        data = r.json()
        assert data["po_number"] == "PO-0001"
        assert data["product_name"] == payload["product_name"]
        assert data["sale_date"] is None
        TestPurchaseOrders.created_ids.append(data["id"])

        # Verify persistence via GET
        r2 = session.get(f"{API}/purchase-orders/{data['id']}", headers=auth_headers)
        assert r2.status_code == 200 and r2.json()["po_number"] == "PO-0001"

    def test_create_po_incremental_number(self, session, auth_headers):
        payload = {
            "product_name": "TEST Silk Saree",
            "supplier_name": "TEST Supplier B",
            "quantity": 5,
            "mrp_price": 3000,
            "actual_price": 2000,
            "purchase_date": "2026-01-12",
            "sale_date": "2026-01-15",
            "customer_name": "TEST Customer A",
        }
        r = session.post(f"{API}/purchase-orders", json=payload, headers=auth_headers)
        assert r.status_code == 201
        data = r.json()
        assert data["po_number"] == "PO-0002"
        assert data["sale_date"] == "2026-01-15"
        TestPurchaseOrders.created_ids.append(data["id"])

    def test_list_pos(self, session, auth_headers):
        r = session.get(f"{API}/purchase-orders", headers=auth_headers)
        assert r.status_code == 200
        assert len(r.json()) >= 2

    def test_filter_status_sold(self, session, auth_headers):
        r = session.get(f"{API}/purchase-orders?status=sold", headers=auth_headers)
        assert r.status_code == 200
        rows = r.json()
        assert all(row["sale_date"] for row in rows)
        assert len(rows) >= 1

    def test_filter_status_in_stock(self, session, auth_headers):
        r = session.get(f"{API}/purchase-orders?status=in_stock", headers=auth_headers)
        assert r.status_code == 200
        rows = r.json()
        assert all(not row["sale_date"] for row in rows)
        assert len(rows) >= 1

    def test_filter_search(self, session, auth_headers):
        r = session.get(f"{API}/purchase-orders?search=Silk", headers=auth_headers)
        assert r.status_code == 200
        rows = r.json()
        assert any("Silk" in row["product_name"] for row in rows)

    def test_filter_date_range(self, session, auth_headers):
        r = session.get(
            f"{API}/purchase-orders?from_date=2026-01-11&to_date=2026-01-31",
            headers=auth_headers,
        )
        assert r.status_code == 200
        for row in r.json():
            assert "2026-01-11" <= row["purchase_date"] <= "2026-01-31"

    def test_update_po(self, session, auth_headers):
        po_id = TestPurchaseOrders.created_ids[0]
        payload = {
            "product_name": "TEST Cotton Saree (updated)",
            "supplier_name": "TEST Ram Textiles",
            "customer_name": "TEST Buyer",
            "quantity": 10,
            "mrp_price": 1600,
            "actual_price": 1000,
            "purchase_date": "2026-01-10",
            "sale_date": "2026-01-20",
        }
        r = session.put(f"{API}/purchase-orders/{po_id}", json=payload, headers=auth_headers)
        assert r.status_code == 200
        # verify persisted
        r2 = session.get(f"{API}/purchase-orders/{po_id}", headers=auth_headers)
        body = r2.json()
        assert body["mrp_price"] == 1600
        assert body["sale_date"] == "2026-01-20"
        assert body["customer_name"] == "TEST Buyer"

    def test_user_scoping_other_user_cannot_access(self, session):
        # register a different user and ensure they can't see existing POs
        other = {"name": "TEST Other", "mobile_number": _mobile(), "pin": "654321"}
        r = session.post(f"{API}/auth/register", json=other)
        assert r.status_code == 201
        tok = r.json()["access_token"]
        h = {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}
        r2 = session.get(f"{API}/purchase-orders", headers=h)
        assert r2.status_code == 200
        assert r2.json() == []
        # try fetching specific PO
        if TestPurchaseOrders.created_ids:
            r3 = session.get(
                f"{API}/purchase-orders/{TestPurchaseOrders.created_ids[0]}", headers=h
            )
            assert r3.status_code == 404

    def test_dashboard_math(self, session, auth_headers):
        r = session.get(f"{API}/dashboard/stats", headers=auth_headers)
        assert r.status_code == 200
        s = r.json()
        # After updates: PO1: 10x1000=10000 cost, sold mrp=1600x10=16000, profit=6000
        # PO2: 5x2000=10000 cost, sold mrp=3000x5=15000, profit=5000
        assert s["total_orders"] == 2
        assert s["sold_orders"] == 2
        assert s["in_stock_orders"] == 0
        assert s["total_quantity"] == 15
        assert s["total_purchase_value"] == pytest.approx(20000, abs=0.01)
        assert s["total_sales_value"] == pytest.approx(31000, abs=0.01)
        assert s["net_profit"] == pytest.approx(11000, abs=0.01)

    def test_delete_po(self, session, auth_headers):
        po_id = TestPurchaseOrders.created_ids[-1]
        r = session.delete(f"{API}/purchase-orders/{po_id}", headers=auth_headers)
        assert r.status_code == 204
        r2 = session.get(f"{API}/purchase-orders/{po_id}", headers=auth_headers)
        assert r2.status_code == 404
        TestPurchaseOrders.created_ids.pop()

    def test_delete_nonexistent(self, session, auth_headers):
        r = session.delete(
            f"{API}/purchase-orders/non-existent-id-xyz", headers=auth_headers
        )
        assert r.status_code == 404

    def test_unauth_create_blocked(self, session):
        r = session.post(f"{API}/purchase-orders", json={
            "product_name": "X", "supplier_name": "X", "quantity": 1,
            "mrp_price": 1, "actual_price": 1, "purchase_date": "2026-01-10",
        })
        assert r.status_code == 401
