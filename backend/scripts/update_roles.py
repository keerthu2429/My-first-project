
import sqlite3
from pathlib import Path

# Get the existing database path
BACKEND_DIR = Path(__file__).resolve().parent.parent
DATABASE_PATH = BACKEND_DIR / "utilization.db"

# Connect to the existing database
connection = sqlite3.connect(DATABASE_PATH)
cursor = connection.cursor()

try:
    # Check existing users table columns
    cursor.execute("PRAGMA table_info(users)")
    columns = [column[1] for column in cursor.fetchall()]

    # Add role_id column if it does not exist
    if "role_id" not in columns:
        cursor.execute(
            "ALTER TABLE users ADD COLUMN role_id INTEGER"
        )
        print("Role ID column added successfully!")
    else:
        print("Role ID column already exists.")

    # Assign Role IDs
    cursor.execute("""
        UPDATE users
        SET role_id = CASE
            WHEN role = 'Manager' THEN 1
            WHEN role = 'Team Leader' THEN 2
            ELSE NULL
        END
    """)

    connection.commit()

    print("Role IDs assigned successfully!")

    # Display updated user details
    cursor.execute("""
        SELECT id, name, email, role, role_id
        FROM users
    """)

    print("\nUpdated User Details:")

    for user in cursor.fetchall():
        print(user)

except Exception as error:
    connection.rollback()
    print("Database update failed:", error)
    raise

finally:
    connection.close()
