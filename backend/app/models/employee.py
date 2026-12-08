from sqlalchemy import Column, Float, Integer, String, Text

from app.database.connection import Base


class Employee(Base):
    """Resource Directory record plus the HR details shown on Employee Profile."""

    __tablename__ = "employees"
    # Never reuse the id of a deleted employee.
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True, index=True)

    # Directory fields
    employee_id = Column(String, unique=True, index=True, nullable=False)  # e.g. EMP021
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    designation = Column(String, nullable=False)
    department = Column(String, nullable=False)
    current_work = Column(String, nullable=False, default="Not Assigned")
    resource_type = Column(String, nullable=False, default="Non-Billable")
    skill = Column(String, nullable=False)  # primary skill(s), comma-separated
    utilization = Column(Float, nullable=False, default=0)

    # Profile fields
    date_of_birth = Column(String, nullable=True)  # YYYY-MM-DD
    personal_email = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    emergency_phone = Column(String, nullable=True)
    address = Column(String, nullable=True)
    date_of_joining = Column(String, nullable=True)  # YYYY-MM-DD
    total_experience_years = Column(Float, nullable=True)
    skills = Column(Text, nullable=True)  # JSON array of strings
