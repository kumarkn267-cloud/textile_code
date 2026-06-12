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


async def _sold_quantities(user_id: str) -> dict:
    pipeline = [
        {"$match": {"user_id": user_id}},
        {"$group": {"_id": "$po_id", "qty": {"$sum": "$quantity"}}},
    ]
    rows = await db.sales.aggregate(pipeline).to_list(5000)
    return {r["_id"]: r["qty"] for r in rows}


async def sold_quantity_for_po(user_id: str, po_id: str, exclude_sale_id: Optional[str] = None) -> int:
    match: dict = {"user_id": user_id, "po_id": po_id}
    if exclude_sale_id:
        match["id"] = {"$ne": exclude_sale_id}
    pipeline = [
        {"$match": match},
        {"$group": {"_id": None, "qty": {"$sum": "$quantity"}}},
    ]
    rows = await db.sales.aggregate(pipeline).to_list(1)
    return rows[0]["qty"] if rows else 0


@router.post("/purchase-orders", response_model=PurchaseOrder, status_code=201)
async def create_po(payload: PurchaseOrderCreate, user: dict = Depends(get_current_user)):
    po = PurchaseOrder(
        po_number=await _next_po_number(user["id"]),
        user_id=user["id"],
        **payload.model_dump(),
    )
    doc = po.model_dump()
    doc.pop("sold_quantity", None)
    await db.purchase_orders.insert_one(doc)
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
        ]
    date_filter = {}
    if from_date:
        date_filter["$gte"] = from_date
    if to_date:
        date_filter["$lte"] = to_date
    if date_filter:
        query["purchase_date"] = date_filter

    docs = await db.purchase_orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    sold_map = await _sold_quantities(user["id"])
    pos = [PurchaseOrder(**d, sold_quantity=sold_map.get(d["id"], 0)) for d in docs]

    if status == "sold":
        pos = [p for p in pos if p.sold_quantity >= p.quantity]
    elif status == "in_stock":
        pos = [p for p in pos if p.sold_quantity < p.quantity]
    return pos


@router.get("/purchase-orders/{po_id}", response_model=PurchaseOrder)
async def get_po(po_id: str, user: dict = Depends(get_current_user)):
    doc = await db.purchase_orders.find_one({"id": po_id, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Purchase order not found.")
    sold = await sold_quantity_for_po(user["id"], po_id)
    return PurchaseOrder(**doc, sold_quantity=sold)


@router.put("/purchase-orders/{po_id}", response_model=PurchaseOrder)
async def update_po(po_id: str, payload: PurchaseOrderUpdate, user: dict = Depends(get_current_user)):
    doc = await db.purchase_orders.find_one({"id": po_id, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Purchase order not found.")
    sold = await sold_quantity_for_po(user["id"], po_id)
    if payload.quantity < sold:
        raise HTTPException(
            status_code=400,
            detail=f"Quantity cannot be less than already sold quantity ({sold}).",
        )
    updates = payload.model_dump()
    updates["updated_at"] = datetime.now(timezone.utc)
    await db.purchase_orders.update_one({"id": po_id, "user_id": user["id"]}, {"$set": updates})
    doc.update(updates)
    return PurchaseOrder(**doc, sold_quantity=sold)


@router.delete("/purchase-orders/{po_id}", status_code=204)
async def delete_po(po_id: str, user: dict = Depends(get_current_user)):
    sold = await sold_quantity_for_po(user["id"], po_id)
    if sold > 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete: this purchase order has recorded sales. Delete its sales first.",
        )
    result = await db.purchase_orders.delete_one({"id": po_id, "user_id": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Purchase order not found.")


@router.get("/dashboard/stats", response_model=DashboardStats)
async def dashboard_stats(user: dict = Depends(get_current_user)):
    pos = await db.purchase_orders.find({"user_id": user["id"]}, {"_id": 0}).to_list(5000)
    sales = await db.sales.find({"user_id": user["id"]}, {"_id": 0}).to_list(5000)
    purchased_items = sum(p["quantity"] for p in pos)
    sold_items = sum(s["quantity"] for s in sales)
    total_purchase = sum(p["actual_price"] * p["quantity"] for p in pos)
    total_sales_value = sum(s["sold_price"] * s["quantity"] for s in sales)
    net_profit = sum((s["sold_price"] - s["actual_price"]) * s["quantity"] for s in sales)
    return DashboardStats(
        total_orders=len(pos),
        total_sales=len(sales),
        purchased_items=purchased_items,
        sold_items=sold_items,
        in_stock_items=purchased_items - sold_items,
        total_purchase_value=round(total_purchase, 2),
        total_sales_value=round(total_sales_value, 2),
        net_profit=round(net_profit, 2),
    )


MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
               "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


@router.get("/dashboard/monthly", response_model=List[MonthlyStat])
async def dashboard_monthly(user: dict = Depends(get_current_user)):
    pos = await db.purchase_orders.find({"user_id": user["id"]}, {"_id": 0}).to_list(5000)
    sales = await db.sales.find({"user_id": user["id"]}, {"_id": 0}).to_list(5000)
    months: dict = {}

    def bucket(month: str) -> dict:
        if month not in months:
            months[month] = {"investment": 0.0, "sold_amount": 0.0, "profit": 0.0, "loss": 0.0}
        return months[month]

    for p in pos:
        bucket(p["purchase_date"][:7])["investment"] += p["actual_price"] * p["quantity"]

    for s in sales:
        b = bucket(s["sale_date"][:7])
        sold_total = s["sold_price"] * s["quantity"]
        item_net = (s["sold_price"] - s["actual_price"]) * s["quantity"]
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
