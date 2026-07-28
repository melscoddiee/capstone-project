import os
import threading

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy import create_engine, text

from app.api.admin import router as admin_router
from app.api.auth import get_current_user
from app.api.driver import init_driver_route_tables, router as driver_router
from app.api.pickup import router as pickup_router
from app.api.procurement import init_procurement_tables, router as procurement_router
from app.api.resources import router as resources_router
from app.api.route import router as route_router
from app.api.service_applications import router as service_applications_router
from app.api.vendor import init_vendor_tables, router as vendor_router
from app.api.vendors import router as vendors_router
from app.services.auth_service import is_legacy_vendor_auth_enabled
from app.services.pickup_generation_service import run_pickup_generation_scheduler
from app.core.api_errors import error_payload

APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
IS_PRODUCTION = APP_ENV in {"production", "prod"}

if not IS_PRODUCTION:
    load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env.docker"))

app = FastAPI()


@app.exception_handler(StarletteHTTPException)
async def localized_http_exception_handler(
    _request: Request,
    exc: StarletteHTTPException,
) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=jsonable_encoder(error_payload(exc.status_code, exc.detail)),
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def localized_validation_exception_handler(
    _request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "detail": jsonable_encoder(exc.errors()),
            "error_code": "api.validation_failed",
            "error_params": {},
        },
    )
CORS_ALLOW_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOW_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
CORS_ALLOW_ORIGIN_REGEX = os.getenv(
    "CORS_ALLOW_ORIGIN_REGEX",
    "" if IS_PRODUCTION else r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$",
)
APP_AUTO_INIT_TABLES = os.getenv("APP_AUTO_INIT_TABLES", "false" if IS_PRODUCTION else "true").lower() == "true"

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ALLOW_ORIGINS,
    allow_origin_regex=CORS_ALLOW_ORIGIN_REGEX or None,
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

AUTO_GENERATE_PICKUP_JOBS = os.getenv("AUTO_GENERATE_PICKUP_JOBS", "true").lower() == "true"
AUTO_GENERATE_LOOKAHEAD_DAYS = int(os.getenv("AUTO_GENERATE_LOOKAHEAD_DAYS", "1"))
AUTO_GENERATE_INTERVAL_MINUTES = int(os.getenv("AUTO_GENERATE_INTERVAL_MINUTES", "30"))
pickup_scheduler_stop_event = threading.Event()
pickup_scheduler_thread = None


@app.on_event("startup")
def on_startup() -> None:
    if not APP_AUTO_INIT_TABLES:
        return
    if is_legacy_vendor_auth_enabled():
        init_vendor_tables()
    init_procurement_tables()
    init_driver_route_tables()


@app.on_event("startup")
def startup_pickup_scheduler():
    global pickup_scheduler_thread

    if not AUTO_GENERATE_PICKUP_JOBS or pickup_scheduler_thread:
        return

    pickup_scheduler_stop_event.clear()
    pickup_scheduler_thread = threading.Thread(
        target=run_pickup_generation_scheduler,
        args=(pickup_scheduler_stop_event, AUTO_GENERATE_LOOKAHEAD_DAYS, AUTO_GENERATE_INTERVAL_MINUTES),
        daemon=True,
        name="pickup-generation-scheduler",
    )
    pickup_scheduler_thread.start()


@app.on_event("shutdown")
def shutdown_pickup_scheduler():
    global pickup_scheduler_thread
    pickup_scheduler_stop_event.set()
    pickup_scheduler_thread = None


@app.get("/")
def root():
    return {"message": "Backend running!"}


@app.get("/health/live")
def health_live():
    # Liveness: the process is up and able to respond. No dependencies checked.
    return {"status": "alive"}


@app.get("/health/ready")
def health_ready():
    # Readiness: the app can serve traffic (database reachable).
    # Never leak the raw exception detail to the caller.
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ready"}
    except Exception:
        return JSONResponse(status_code=503, content={"status": "not_ready"})


@app.get("/protected")
def protected(user=Depends(get_current_user)):
    return {"user": user}


app.include_router(admin_router, prefix="/admin", tags=["Admin"])
app.include_router(driver_router, prefix="/driver", tags=["Driver"])
app.include_router(pickup_router, prefix="/pickup", tags=["Pickup"])
app.include_router(procurement_router, prefix="/procurement", tags=["Procurement"])
app.include_router(resources_router, prefix="/resources", tags=["Resources"])
app.include_router(route_router, prefix="/route", tags=["Route"])
app.include_router(service_applications_router, prefix="/service-applications", tags=["Service Applications"])
app.include_router(vendor_router, prefix="/vendor", tags=["Vendor"])
app.include_router(vendors_router, prefix="/vendors", tags=["Vendors"])
