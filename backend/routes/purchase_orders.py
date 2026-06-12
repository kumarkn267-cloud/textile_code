from datetime import datetime, timezone
from typing import Optional, List

from fastapi import APIRouter, HTTPException, Depends, Query

from database import db
from models import (
    PurchaseOrderCreate, PurchaseOrderUpdate, PurchaseOrder, DashboardStats,
    MonthlyStat,
)
from auth_utils import get_current_user

router = APIRouter(tags=["purchase-orders"])


async def _next_po_number(user_id: str) -> str:
    count = await db.purchase_orders.count_documents({"user_id": user_id})
    return f"PO-{count + 1:04d}"


@router.post("/purchase-orders", response_model=PurchaseOrder, status_code=201)
async def create_po(payload: PurchaseOrderCreate, user: dict = Depends(get_current_user)):
    po = PurchaseOrder(
        po_number=await _next_po_number(user["id"]),
        user_id=user["id"],
        **payload.model_dump(),
    )
    await db.purchase_orders.insert_one(po.model_dump())
    return po


@router.get("/purchase-orders", response_model=List[PurchaseOrder])
async def list_pos(
    user: dict = Depends(get_current_user),
    search: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
):
    query: dict = {"user_id": user["id"]}
    if search:
        query["$or"] = [
            {"po_number": {"$regex": search, "$options": "i"}},
            {"product_name": {"$regex": search, "$options": "i"}},
            {"supplier_name": {"$regex": search, "$options": "i"}},
            {"customer_name": {"$regex": search, "$options": "i"}},
        ]
    date_filter = {}
    if from_date:
        date_filter["$gte"] = from_date
    if to_date:
        date_filter["$lte"] = to_date
    if date_filter:
        query["purchase_date"] = date_filter
    if status == "sold":
        query["sale_date"] = {"$nin": [None, ""]}
    elif status == "in_stock":
        query["sale_date"] = {"$in": [None, ""]}

    docs = await db.purchase_orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [PurchaseOrder(**d) for d in docs]


@router.get("/purchase-orders/{po_id}", response_model=PurchaseOrder)
async def get_po(po_id: str, user: dict = Depends(get_current_user)):
    doc = await db.purchase_orders.find_one({"id": po_id, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Purchase order not found.")
    return PurchaseOrder(**doc)


@router.put("/purchase-orders/{po_id}", response_model=PurchaseOrder)
async def update_po(po_id: str, payload: PurchaseOrderUpdate, user: dict = Depends(get_current_user)):
    doc = await db.purchase_orders.find_one({"id": po_id, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Purchase order not found.")
    updates = payload.model_dump()
    updates["updated_at"] = datetime.now(timezone.utc)
    await db.purchase_orders.update_one({"id": po_id, "user_id": user["id"]}, {"$set": updates})
    doc.update(updates)
    return PurchaseOrder(**doc)


@router.delete("/purchase-orders/{po_id}", status_code=204)
async def delete_po(po_id: str, user: dict = Depends(get_current_user)):
    result = await db.purchase_orders.delete_one({"id": po_id, "user_id": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Purchase order not found.")


def _effective_sold_price(doc: dict) -> float:
    sold_price = doc.get("sold_price")
    return sold_price if sold_price is not None else doc["mrp_price"]


@router.get("/dashboard/stats", response_model=DashboardStats)
async def dashboard_stats(user: dict = Depends(get_current_user)):
    docs = await db.purchase_orders.find({"user_id": user["id"]}, {"_id": 0}).to_list(5000)
    total_purchase = sum(d["actual_price"] * d["quantity"] for d in docs)
    sold = [d for d in docs if d.get("sale_date")]
    total_sales = sum(_effective_sold_price(d) * d["quantity"] for d in sold)
    net_profit = sum(
        (_effective_sold_price(d) - d["actual_price"]) * d["quantity"] for d in sold
    )
    return DashboardStats(
        total_orders=len(docs),
        total_purchase_value=round(total_purchase, 2),
        total_sales_value=round(total_sales, 2),
        net_profit=round(net_profit, 2),
        sold_orders=len(sold),
        in_stock_orders=len(docs) - len(sold),
        total_quantity=sum(d["quantity"] for d in docs),
    )


MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
               "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


@router.get("/dashboard/monthly", response_model=List[MonthlyStat])
async def dashboard_monthly(user: dict = Depends(get_current_user)):
    docs = await db.purchase_orders.find({"user_id": user["id"]}, {"_id": 0}).to_list(5000)
    months: dict = {}

    def bucket(month: str) -> dict:
        if month not in months:
            months[month] = {"investment": 0.0, "sold_amount": 0.0, "profit": 0.0, "loss": 0.0}
        return months[month]

    for d in docs:
        purchase_month = d["purchase_date"][:7]
        bucket(purchase_month)["investment"] += d["actual_price"] * d["quantity"]
        if d.get("sale_date"):
            sale_month = d["sale_date"][:7]
            b = bucket(sale_month)
            sold_total = _effective_sold_price(d) * d["quantity"]
            item_net = sold_total - d["actual_price"] * d["quantity"]
            b["sold_amount"] += sold_total
            if item_net >= 0:
                b["profit"] += item_net
            else:
                b["loss"] += abs(item_net)

    result = []
    for month in sorted(months.keys(), reverse=True)[:12]:
        m = months[month]
        year, mm = month.split("-")
        result.append(MonthlyStat(
            month=month,
            label=f"{MONTH_NAMES[int(mm) - 1]} {year}",
            investment=round(m["investment"], 2),
            sold_amount=round(m["sold_amount"], 2),
            profit=round(m["profit"], 2),
            loss=round(m["loss"], 2),
            net=round(m["profit"] - m["loss"], 2),
        ))
    return result
