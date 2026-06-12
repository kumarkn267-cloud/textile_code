"""TextileTrack backend regression tests (v2 — purchase/sale split model).
Covers auth, purchase-orders CRUD, sales CRUD, stock validation and dashboard math.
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
    yield {"mobile": mobile, "token": data["access_token"], "user_id": data["user"]["id"]}


@pytest.fixture
def auth_headers(user_ctx):
    return {"Authorization": f"Bearer {user_ctx['token']}", "Content-Type": "application/json"}


PO_PAYLOAD = {
    "product_name": "Test Saree",
    "supplier_name": "Test Mills",
    "quantity": 10,
    "mrp_price": 1500,
    "actual_price": 900,
    "selling_price": 1300,
    "purchase_date": "2026-02-01",
}


# ---------------- Auth ----------------
class TestAuth:
    def test_health(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200

    def test_register_duplicate_rejected(self, session, user_ctx):
        r = session.post(f"{API}/auth/register", json={
            "name": "Dup", "mobile_number": user_ctx["mobile"], "pin": "123456"})
        assert r.status_code == 400

    def test_register_bad_pin(self, session):
        r = session.post(f"{API}/auth/register", json={
            "name": "X", "mobile_number": _mobile(), "pin": "12"})
        assert r.status_code == 422

    def test_login_ok(self, session, user_ctx):
        r = session.post(f"{API}/auth/login", json={
            "mobile_number": user_ctx["mobile"], "pin": "123456"})
        assert r.status_code == 200 and "access_token" in r.json()

    def test_login_wrong_pin(self, session, user_ctx):
        r = session.post(f"{API}/auth/login", json={
            "mobile_number": user_ctx["mobile"], "pin": "000000"})
        assert r.status_code == 401

    def test_me_requires_token(self, session):
        assert session.get(f"{API}/auth/me").status_code == 401

    def test_me_ok(self, session, auth_headers, user_ctx):
        r = session.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200 and r.json()["id"] == user_ctx["user_id"]


# ---------------- Purchase Orders ----------------
class TestPurchaseOrders:
    def test_create_po(self, session, auth_headers):
        r = session.post(f"{API}/purchase-orders", json=PO_PAYLOAD, headers=auth_headers)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["po_number"] == "PO-0001"
        assert d["selling_price"] == 1300
        assert d["sold_quantity"] == 0
        TestPurchaseOrders.po_id = d["id"]

    def test_list_and_search(self, session, auth_headers):
        r = session.get(f"{API}/purchase-orders?search=test sa", headers=auth_headers)
        assert r.status_code == 200 and len(r.json()) == 1

    def test_update_po(self, session, auth_headers):
        payload = {**PO_PAYLOAD, "quantity": 12}
        r = session.put(f"{API}/purchase-orders/{self.po_id}", json=payload, headers=auth_headers)
        assert r.status_code == 200 and r.json()["quantity"] == 12

    def test_unauth_blocked(self, session):
        assert session.get(f"{API}/purchase-orders").status_code == 401


# ---------------- Sales ----------------
class TestSales:
    def test_create_sale(self, session, auth_headers):
        r = session.post(f"{API}/sales", json={
            "po_id": TestPurchaseOrders.po_id,
            "customer_name": "Geeta",
            "quantity": 5,
            "sold_price": 1400,
            "sale_date": "2026-02-10",
        }, headers=auth_headers)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["sale_number"] == "S-0001"
        assert d["actual_price"] == 900  # snapshot from PO
        TestSales.sale_id = d["id"]

    def test_po_reflects_sold_quantity(self, session, auth_headers):
        r = session.get(f"{API}/purchase-orders/{TestPurchaseOrders.po_id}", headers=auth_headers)
        assert r.json()["sold_quantity"] == 5

    def test_oversell_rejected(self, session, auth_headers):
        r = session.post(f"{API}/sales", json={
            "po_id": TestPurchaseOrders.po_id,
            "quantity": 100,
            "sold_price": 1400,
            "sale_date": "2026-02-11",
        }, headers=auth_headers)
        assert r.status_code == 400

    def test_sale_before_purchase_rejected(self, session, auth_headers):
        r = session.post(f"{API}/sales", json={
            "po_id": TestPurchaseOrders.po_id,
            "quantity": 1,
            "sold_price": 1400,
            "sale_date": "2026-01-01",
        }, headers=auth_headers)
        assert r.status_code == 400

    def test_update_sale(self, session, auth_headers):
        r = session.put(f"{API}/sales/{self.sale_id}", json={
            "po_id": TestPurchaseOrders.po_id,
            "customer_name": "Geeta Boutique",
            "quantity": 6,
            "sold_price": 1350,
            "sale_date": "2026-02-12",
        }, headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["quantity"] == 6 and r.json()["sold_price"] == 1350

    def test_sales_search(self, session, auth_headers):
        r = session.get(f"{API}/sales?search=geeta", headers=auth_headers)
        assert r.status_code == 200 and len(r.json()) == 1

    def test_po_with_sales_delete_blocked(self, session, auth_headers):
        r = session.delete(f"{API}/purchase-orders/{TestPurchaseOrders.po_id}", headers=auth_headers)
        assert r.status_code == 400

    def test_status_filter_in_stock(self, session, auth_headers):
        r = session.get(f"{API}/purchase-orders?status=in_stock", headers=auth_headers)
        assert len(r.json()) == 1  # 6 of 12 sold -> still in stock
        r = session.get(f"{API}/purchase-orders?status=sold", headers=auth_headers)
        assert len(r.json()) == 0


# ---------------- Dashboard ----------------
class TestDashboard:
    def test_stats_math(self, session, auth_headers):
        r = session.get(f"{API}/dashboard/stats", headers=auth_headers)
        assert r.status_code == 200
        d = r.json()
        # 12 purchased @900 ; 6 sold @1350
        assert d["total_orders"] == 1
        assert d["total_sales"] == 1
        assert d["purchased_items"] == 12
        assert d["sold_items"] == 6
        assert d["in_stock_items"] == 6
        assert d["total_purchase_value"] == 12 * 900
        assert d["total_sales_value"] == 6 * 1350
        assert d["net_profit"] == 6 * (1350 - 900)

    def test_monthly(self, session, auth_headers):
        r = session.get(f"{API}/dashboard/monthly", headers=auth_headers)
        assert r.status_code == 200
        feb = next(m for m in r.json() if m["month"] == "2026-02")
        assert feb["investment"] == 12 * 900
        assert feb["sold_amount"] == 6 * 1350
        assert feb["profit"] == 6 * 450
        assert feb["loss"] == 0

    def test_delete_sale_then_po(self, session, auth_headers):
        assert session.delete(f"{API}/sales/{TestSales.sale_id}", headers=auth_headers).status_code == 204
        assert session.delete(f"{API}/purchase-orders/{TestPurchaseOrders.po_id}", headers=auth_headers).status_code == 204
