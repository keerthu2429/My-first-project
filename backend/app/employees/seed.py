"""Fills the employees table from the frontend mock data the first time it runs."""

import json
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.models.employee import Employee

DATA_DIR = Path(__file__).resolve().parents[3] / "frontend" / "data"


def seed_employees(db: Session) -> None:
    if db.query(Employee).first():
        return

    directory_file = DATA_DIR / "resourceDirectoryData.json"
    profiles_file = DATA_DIR / "employeeProfilesData.json"
    if not directory_file.exists():
        return

    directory = json.loads(directory_file.read_text(encoding="utf-8"))
    profiles = {}
    if profiles_file.exists():
        profiles = {
            item["id"]: item
            for item in json.loads(profiles_file.read_text(encoding="utf-8"))
        }

    for item in directory:
        profile = profiles.get(item["id"], {})
        personal = profile.get("personal", {})
        employment = profile.get("employment", {})

        db.add(
            Employee(
                id=item["id"],
                employee_id=item["employeeId"],
                name=item["name"],
                email=item["email"].lower(),
                designation=item["designation"],
                department=item["department"],
                current_work=item["currentWork"],
                resource_type=item["resourceType"],
                skill=item["skill"],
                utilization=item["utilization"],
                date_of_birth=personal.get("dateOfBirth"),
                personal_email=personal.get("personalEmail"),
                phone=personal.get("phone"),
                emergency_phone=personal.get("emergencyContact", {}).get("phone"),
                address=personal.get("address"),
                date_of_joining=employment.get("dateOfJoining"),
                total_experience_years=employment.get("totalExperienceYears"),
                skills=json.dumps(profile.get("skills", [])),
            )
        )

    db.commit()


def ensure_autoincrement(engine: Engine) -> None:
    """Rebuilds an older employees table so deleted ids are never reused."""
    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT sql FROM sqlite_master WHERE type='table' AND name='employees'")
        ).fetchone()
        if not row or "AUTOINCREMENT" in row[0].upper():
            return

        conn.execute(text("ALTER TABLE employees RENAME TO employees_old"))
        conn.execute(text("DROP INDEX IF EXISTS ix_employees_id"))
        conn.execute(text("DROP INDEX IF EXISTS ix_employees_employee_id"))
        conn.execute(text("DROP INDEX IF EXISTS ix_employees_email"))
        Employee.__table__.create(conn)
        conn.execute(text("INSERT INTO employees SELECT * FROM employees_old"))
        conn.execute(text("DROP TABLE employees_old"))
