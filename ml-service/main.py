"""
Authority-Based Stock Predictor — ML Service
FastAPI application entry point
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import predict, stock, posts

app = FastAPI(
    title="Authority-Based Stock Predictor ML Service",
    description="ML service for predicting stock movements using authority post sentiment and technical indicators.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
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
        "version": "1.0.0",
    }


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "healthy"}
