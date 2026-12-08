
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from jose import jwt
import bcrypt

from database import engine, Base, get_db
import models


app = FastAPI(
    title="Employee Utilization Management System",
    description="Backend API for Manager and Team Leader",
    version="1.0.0"
)


# JWT configuration
# Development key only. Use a secure environment variable in production.
SECRET_KEY = "dev-secret-key-change-before-production"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60


# Create database tables
Base.metadata.create_all(bind=engine)


# Login request structure
class LoginRequest(BaseModel):
    email: str
    password: str
    role: str


# Home API
@app.get("/")
def home():
    return {
        "message": "Employee Utilization Management System API is running!"
    }


# Health API
@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }


# Login API
@app.post("/login")
def login(
    login_data: LoginRequest,
    db: Session = Depends(get_db)
):
    # Check selected role
    if login_data.role not in ["Manager", "Team Leader"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid role selected"
        )

    # Find user by email
    user = db.query(models.User).filter(
        models.User.email == login_data.email
    ).first()

    # Check whether user exists
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Check account status
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is inactive"
        )

    # Verify password
    password_valid = bcrypt.checkpw(
        login_data.password.encode("utf-8"),
        user.hashed_password.encode("utf-8")
    )

    if not password_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Verify selected role matches database role
    if user.role != login_data.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot log in using this role"
        )

    # Generate JWT access token
    expire_time = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    token_data = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "exp": expire_time
    }

    access_token = jwt.encode(
        token_data,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "role": user.role
        }
    }
