"""
Authority-Based Stock Predictor — ML Service
FastAPI application entry point
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio

from routers import predict, stock, posts
from services.ml_model import is_model_trained, load_models, train_models


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: load or train XGBoost models."""
    print("[Startup] Loading ML models...")
    if is_model_trained():
        load_models()
        print("[Startup] XGBoost models loaded from disk")
    else:
        print("[Startup] No saved models found - training in background...")
        loop = asyncio.get_event_loop()
        loop.run_in_executor(None, train_models)
        print("[Startup] Training started. Using formula fallback until complete.")
    yield
    print("[Shutdown] ML Service shutting down")


app = FastAPI(
    title="Authority-Based Stock Predictor ML Service",
    description="Enhanced ML service with XGBoost, Google News, and fundamentals analysis.",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# CORS — allow requests from backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(stock.router, prefix="/stock", tags=["Stock Data"])
app.include_router(posts.router, prefix="/posts", tags=["Authority Posts"])
app.include_router(predict.router, prefix="/predict", tags=["Predictions"])


@app.get("/", tags=["Health"])
async def root():
    return {
        "service": "Authority-Based Stock Predictor ML Service",
        "status": "running",
        "version": "2.0.0",
        "enhancements": [
            "XGBoost ML model (self-trained on historical data)",
            "Google News RSS integration",
            "Fundamentals scoring (P/E, growth, margins, beta)",
            "Enhanced technicals: MACD, Bollinger Bands, Stochastic, OBV",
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
