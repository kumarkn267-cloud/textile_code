from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from database import client, db  # noqa: E402
from routes.auth import router as auth_router  # noqa: E402
from routes.purchase_orders import router as po_router  # noqa: E402
from routes.sales import router as sales_router  # noqa: E402

app = FastAPI(title="TextileTrack API")

api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"message": "TextileTrack API running"}


api_router.include_router(auth_router)
api_router.include_router(po_router)
api_router.include_router(sales_router)

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def startup_event():
    await db.users.create_index("mobile_number", unique=True)
    await db.purchase_orders.create_index([("user_id", 1), ("created_at", -1)])
    await db.sales.create_index([("user_id", 1), ("created_at", -1)])
    await db.sales.create_index([("user_id", 1), ("po_id", 1)])


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
