from fastapi import APIRouter
from database import get_db_connection, release_connection

router = APIRouter()


# GET /api/analytics/dashboard
@router.get("/dashboard")
def get_dashboard_stats():
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("SELECT COUNT(*) AS cnt FROM patients")
        total_patients = cur.fetchone()['cnt']

        cur.execute("SELECT COUNT(*) AS cnt FROM appointments WHERE appointment_date = CURRENT_DATE")
        today_appointments = cur.fetchone()['cnt']

        cur.execute("SELECT COUNT(*) AS cnt FROM appointments WHERE status = 'Scheduled' AND appointment_date >= CURRENT_DATE")
        pending_appointments = cur.fetchone()['cnt']

        cur.execute("SELECT COALESCE(SUM(total_amount),0) AS total FROM bills WHERE bill_date = CURRENT_DATE")
        today_revenue = float(cur.fetchone()['total'])

        cur.execute("SELECT COALESCE(SUM(total_amount),0) AS total FROM bills WHERE EXTRACT(MONTH FROM bill_date) = EXTRACT(MONTH FROM CURRENT_DATE) AND EXTRACT(YEAR FROM bill_date) = EXTRACT(YEAR FROM CURRENT_DATE)")
        monthly_revenue = float(cur.fetchone()['total'])

        cur.execute("SELECT COUNT(*) AS cnt FROM bills WHERE payment_status = 'Pending'")
        pending_bills = cur.fetchone()['cnt']

        cur.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'doctor' AND is_active = TRUE")
        active_doctors = cur.fetchone()['cnt']

        cur.execute("""
            SELECT status, COUNT(*) AS count
            FROM appointments
            WHERE appointment_date = CURRENT_DATE
            GROUP BY status
        """)
        appt_by_status = {row['status']: row['count'] for row in cur.fetchall()}

        cur.execute("""
            SELECT DATE(bill_date) AS day, COALESCE(SUM(total_amount),0) AS revenue
            FROM bills
            WHERE bill_date >= CURRENT_DATE - INTERVAL '6 days'
            GROUP BY DATE(bill_date)
            ORDER BY day
        """)
        revenue_trend = [{"day": str(r['day']), "revenue": float(r['revenue'])} for r in cur.fetchall()]

        cur.execute("""
            SELECT dep.name, COUNT(a.id) AS count
            FROM appointments a
            JOIN departments dep ON a.department_id = dep.id
            WHERE EXTRACT(MONTH FROM a.appointment_date) = EXTRACT(MONTH FROM CURRENT_DATE)
            GROUP BY dep.name ORDER BY count DESC LIMIT 5
        """)
        dept_stats = [dict(r) for r in cur.fetchall()]

        cur.execute("""
            SELECT patient_code, full_name, gender, registered_at
            FROM patients ORDER BY registered_at DESC LIMIT 5
        """)
        recent_patients = [dict(r) for r in cur.fetchall()]

        cur.execute("""
            SELECT DATE(appointment_date) AS day, COUNT(*) AS count
            FROM appointments
            WHERE appointment_date >= CURRENT_DATE - INTERVAL '6 days'
            GROUP BY DATE(appointment_date) ORDER BY day
        """)
        appt_trend = [{"day": str(r['day']), "count": r['count']} for r in cur.fetchall()]

        return {
            "summary": {
                "total_patients": total_patients,
                "today_appointments": today_appointments,
                "pending_appointments": pending_appointments,
                "today_revenue": today_revenue,
                "monthly_revenue": monthly_revenue,
                "pending_bills": pending_bills,
                "active_doctors": active_doctors
            },
            "appointments_by_status": appt_by_status,
            "revenue_trend": revenue_trend,
            "appointment_trend": appt_trend,
            "department_stats": dept_stats,
            "recent_patients": [dict(r) for r in recent_patients]
        }
    finally:
        cur.close()
        release_connection(conn)


# GET /api/analytics/appointments/monthly
@router.get("/appointments/monthly")
def get_monthly_appointments():
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            SELECT TO_CHAR(appointment_date, 'Mon YYYY') AS month,
                   COUNT(*) AS total,
                   COUNT(CASE WHEN status='Completed' THEN 1 END) AS completed,
                   COUNT(CASE WHEN status='Cancelled' THEN 1 END) AS cancelled
            FROM appointments
            WHERE appointment_date >= CURRENT_DATE - INTERVAL '6 months'
            GROUP BY TO_CHAR(appointment_date, 'Mon YYYY'), DATE_TRUNC('month', appointment_date)
            ORDER BY DATE_TRUNC('month', appointment_date)
        """)
        return [dict(r) for r in cur.fetchall()]
    finally:
        cur.close()
        release_connection(conn)


# GET /api/analytics/billing/summary
@router.get("/billing/summary")
def get_billing_summary():
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            SELECT
                payment_status,
                COUNT(*) AS count,
                COALESCE(SUM(total_amount),0) AS total,
                COALESCE(SUM(paid_amount),0) AS paid
            FROM bills
            GROUP BY payment_status
        """)
        return [dict(r) for r in cur.fetchall()]
    finally:
        cur.close()
        release_connection(conn)
