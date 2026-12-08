
from sqlalchemy import Column, Integer, String, Boolean
from app.database.connection import Base


class User(Base):
    __tablename__ = "users"

    # Unique ID for each user
    id = Column(Integer, primary_key=True, index=True)

    name = Column(String, nullable=False)

    email = Column(String, unique=True, index=True, nullable=False)

    hashed_password = Column(String, nullable=False)

    # Role name
    role = Column(String, nullable=False)

    # Role ID: 1 = Manager, 2 = Team Leader
    role_id = Column(Integer, nullable=False)

    is_active = Column(Boolean, default=True)
