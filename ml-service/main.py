"""
Authority-Based Stock Predictor — ML Service
FastAPI application entry point
"""

import os

# Prevent OpenMP / BLAS thread explosion inside low-memory 512 MB cloud containers
_low_mem_hint = os.environ.get("LOW_MEMORY_MODE", "").strip().lower()
if _low_mem_hint in ("1", "true", "yes") or (
    _low_mem_hint not in ("0", "false", "no")
    and any(os.environ.get(k) for k in ("RENDER", "RAILWAY_ENVIRONMENT", "FLY_APP_NAME", "KOYEB_APP_NAME"))
):
    for _env_key in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS", "LOKY_MAX_CPU_COUNT"):
        os.environ.setdefault(_env_key, "1")

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio

from routers import predict, stock, posts, whatif, search
from routers import ws_live                          # ← L9 WebSocket live feed
from services.ml_model import is_model_trained, load_models, train_models, is_low_memory_mode
from services.sentiment import _get_finbert, should_use_local_finbert


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: load or train ML models cleanly within memory constraints."""
    print("[Startup] Loading ML models...")
    loop = asyncio.get_running_loop()   # get_event_loop() is deprecated in Python 3.10+
    if is_model_trained():
        load_models()
        print("[Startup] ML models loaded from disk")
    else:
        print("[Startup] No saved models found - training in background...")
        loop.run_in_executor(None, train_models)
        print("[Startup] Training started. Using formula fallback until complete.")
    if not is_low_memory_mode() and should_use_local_finbert():
        loop.run_in_executor(None, _get_finbert)
    yield
    print("[Shutdown] ML Service shutting down")


app = FastAPI(
    title="SSFC — Social Signal Financial Causality ML Service",
    description="9-layer causal AI platform: X/Twitter + FinBERT + Granger Causality + LightGBM + HFT Detection + SHAP + CFI.",
    version="4.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# CORS — allow requests from configured backend/frontend origins
_allowed_origins = [
    o.strip().rstrip("/")
    for o in os.environ.get(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:3001",
    ).split(",")
    if o.strip()
]
_allow_all_origins = "*" in _allowed_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if _allow_all_origins else _allowed_origins,
    allow_credentials=not _allow_all_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(stock.router,    prefix="/stock",   tags=["Stock Data"])
app.include_router(posts.router,    prefix="/posts",   tags=["Authority Posts"])
app.include_router(predict.router,  prefix="/predict", tags=["Predictions"])
app.include_router(whatif.router,   prefix="/whatif",  tags=["What-If Simulator"])
app.include_router(search.router,                      tags=["Search"])
app.include_router(ws_live.router,  prefix="/ws",      tags=["WebSocket Live Feed"])


@app.get("/", tags=["Health"])
async def root():
    return {
        "service": "SSFC — Social Signal Financial Causality ML Service",
        "status": "running",
        "version": "4.0.0",
        "layers": [
            "L1: GDELT + Google News + X/Twitter + StockTwits + Reddit + Yahoo (6 sources)",
            "L2: FinBERT NLP + Ultimatum Detector + Entity Extractor",
            "L3: TrustTracker (Granger-correlation) + AuthorityFilter",
            "L4: Granger Causality Engine (statsmodels)",
            "L5: XGBoost + RF + LightGBM ensemble v6 + Isotonic Calibration",
            "L6: HFT Bot Reaction Detector",
            "L7: SHAP Explainability + Attention Highlights",
            "L8: Confidence Fusion Index (7-signal CFI)",
            "L9: Sector Predictions + WebSocket Live Feed",
        ],
    }


@app.get("/health", tags=["Health"])
async def health_check():
    from services.ml_model import is_model_trained
    return {
        "status": "healthy",
        "model_trained": is_model_trained(),
        "model_type": "xgboost" if is_model_trained() else "weighted_formula",
    }
