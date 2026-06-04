import os
import sys
import psycopg2
import psycopg2.extras
import psycopg2.pool
from dotenv import load_dotenv

load_dotenv()

# FIX: Fail fast if DB_PASSWORD not set
if not os.getenv("DB_PASSWORD"):
    print("FATAL: DB_PASSWORD environment variable is not set. Copy .env.example to .env and fill in values.", file=sys.stderr)
    sys.exit(1)

# FIX: Use a thread-safe connection pool instead of opening a new connection per request
_pool = psycopg2.pool.ThreadedConnectionPool(
    minconn=2,
    maxconn=20,
    host=os.getenv("DB_HOST", "localhost"),
    port=int(os.getenv("DB_PORT", 5432)),
    database=os.getenv("DB_NAME", "hospital_db"),
    user=os.getenv("DB_USER", "postgres"),
    password=os.getenv("DB_PASSWORD"),
    cursor_factory=psycopg2.extras.RealDictCursor
)


def get_db_connection():
    """Return a pooled connection. Caller MUST call conn.close() to return it to the pool."""
    return _pool.getconn()


def release_connection(conn):
    """Explicitly return a connection to the pool (same as conn.close() with pooling)."""
    _pool.putconn(conn)
