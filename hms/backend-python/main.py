import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from routes import records, billing, analytics

load_dotenv()

app = FastAPI(
    title="Hospital Management System - Python Service",
    description="Handles Medical Records, Billing, and Analytics",
    version="1.0.0"
)

# FIX: Lock CORS to the known Node gateway origin, not wildcard
# In production this should be the Node backend URL (it's the only caller)
node_origin = os.getenv("NODE_API_URL", "http://localhost:5000")
frontend_origin = os.getenv("FRONTEND_URL", "http://localhost:3000")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[node_origin, frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health_check():
    return {"status": "OK", "service": "Python FastAPI", "version": "1.0.0"}

# Include routers
app.include_router(records.router, prefix="/api/records", tags=["Medical Records"])
app.include_router(billing.router, prefix="/api/billing", tags=["Billing"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["Analytics"])

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PYTHON_PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
