
from datetime import datetime, timedelta, timezone

from jose import jwt
import bcrypt


# JWT configuration
SECRET_KEY = "dev-secret-key-change-before-production"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60


# Verify user password
def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(
        plain_password.encode("utf-8"),
        hashed_password.encode("utf-8")
    )


# Generate JWT access token
def create_access_token(user_id: int, email: str, role: str, role_id: int):
    expire_time = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    token_data = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "role_id": role_id,
        "exp": expire_time
    }

    access_token = jwt.encode(
        token_data,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return access_token
