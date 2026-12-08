
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database.connection import engine, Base
from app.models.user import User
from app.models.employee import Employee
from app.auth.routes import router as auth_router
from app.employees.routes import router as employees_router
from app.employees.seed import ensure_autoincrement, seed_employees
from app.database.connection import SessionLocal

app = FastAPI(
    title="Employee Utilization Management System",
    description="Backend API for Manager and Team Leader",
    version="1.0.0"
)

# Allow frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Base.metadata.create_all(bind=engine)
ensure_autoincrement(engine)

# First run: copy the 20 mock employees into the database.
with SessionLocal() as db:
    seed_employees(db)

app.include_router(auth_router)
app.include_router(employees_router)

@app.get("/")
def home():
    return {
        "message": "Employee Utilization Management System API is running!"
    }

@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }
