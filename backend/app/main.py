import os

from dotenv import load_dotenv
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine

from app.api.admin import router as admin_router
from app.api.auth import get_current_user
from app.api.procurement import init_procurement_tables, router as procurement_router
from app.api.vendor import init_vendor_tables, router as vendor_router
from app.api.vendors import router as vendors_router


load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env.docker"))

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL environment variable is required.")

engine = create_engine(
    DATABASE_URL,
    connect_args={"sslmode": "require"} if "postgresql" in DATABASE_URL else {},
)


@app.on_event("startup")
def on_startup() -> None:
    init_vendor_tables()
    init_procurement_tables()


@app.get("/")
def root():
    return {"message": "Backend running!"}


@app.get("/testdb")
def test_db():
    try:
        with engine.connect():
            return {"status": "connected"}
    except Exception as exc:
        return {"status": "error", "detail": str(exc)}


@app.get("/protected")
def protected(user=Depends(get_current_user)):
    return {"user": user}


app.include_router(admin_router, prefix="/admin", tags=["Admin"])
app.include_router(procurement_router, prefix="/procurement", tags=["Procurement"])
app.include_router(vendor_router, prefix="/vendor", tags=["Vendor"])
app.include_router(vendors_router, prefix="/vendors", tags=["Vendors"])
