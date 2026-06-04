from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from datetime import date
from database import get_db_connection, release_connection

router = APIRouter()


class BillItem(BaseModel):
    item_description: str
    item_type: str
    quantity: int = 1
    unit_price: float


class BillCreate(BaseModel):
    patient_id: str
    appointment_id: Optional[str] = None
    due_date: Optional[date] = None
    discount_percent: float = 0.0
    tax_percent: float = 0.0
    insurance_claim: float = 0.0
    payment_method: Optional[str] = None
    notes: Optional[str] = None
    items: List[BillItem]


class PaymentUpdate(BaseModel):
    paid_amount: float
    payment_method: str
    notes: Optional[str] = None


def generate_bill_number(cur):
    from datetime import datetime
    year = datetime.now().year
    cur.execute("SELECT COUNT(*) AS cnt FROM bills WHERE bill_number LIKE %s", (f"BILL-{year}-%",))
    count = cur.fetchone()['cnt'] + 1
    return f"BILL-{year}-{str(count).zfill(4)}"


# GET /api/billing
@router.get("/")
def get_bills(patient_id: Optional[str] = None, status: Optional[str] = None, page: int = 1, limit: int = 10):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        conditions = []
        params = []
        if patient_id:
            params.append(patient_id)
            conditions.append("b.patient_id = %s")
        if status:
            params.append(status)
            conditions.append("b.payment_status = %s")

        where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
        offset = (page - 1) * limit

        cur.execute(f"SELECT COUNT(*) AS cnt FROM bills b {where}", params)
        total = cur.fetchone()['cnt']

        cur.execute(f"""
            SELECT b.*, p.full_name AS patient_name, p.patient_code
            FROM bills b
            JOIN patients p ON b.patient_id = p.id
            {where}
            ORDER BY b.bill_date DESC
            LIMIT %s OFFSET %s
        """, params + [limit, offset])

        return {
            "bills": [dict(r) for r in cur.fetchall()],
            "total": total,
            "page": page,
            "pages": -(-total // limit)
        }
    finally:
        cur.close()
        release_connection(conn)


# ─────────────────────────────────────────────────────────────────────────────
# FIX: /patient/{patient_id} MUST come before /{bill_id}
# otherwise FastAPI matches "patient" as a bill_id and returns 404
# ─────────────────────────────────────────────────────────────────────────────

# GET /api/billing/patient/{patient_id}  ← BEFORE /{bill_id}
@router.get("/patient/{patient_id}")
def get_patient_bills(patient_id: str):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            SELECT * FROM bills WHERE patient_id = %s ORDER BY bill_date DESC
        """, (patient_id,))
        return [dict(r) for r in cur.fetchall()]
    finally:
        cur.close()
        release_connection(conn)


# GET /api/billing/{bill_id}
@router.get("/{bill_id}")
def get_bill(bill_id: str):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            SELECT b.*, p.full_name AS patient_name, p.patient_code, p.phone AS patient_phone,
                   p.insurance_provider, p.insurance_number
            FROM bills b
            JOIN patients p ON b.patient_id = p.id
            WHERE b.id = %s
        """, (bill_id,))
        bill = cur.fetchone()
        if not bill:
            raise HTTPException(status_code=404, detail="Bill not found")

        cur.execute("SELECT * FROM bill_items WHERE bill_id = %s ORDER BY id", (bill_id,))
        items = cur.fetchall()

        result = dict(bill)
        result['items'] = [dict(i) for i in items]
        return result
    finally:
        cur.close()
        release_connection(conn)


# POST /api/billing
@router.post("/")
def create_bill(bill: BillCreate):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        bill_number = generate_bill_number(cur)
        subtotal = sum(item.unit_price * item.quantity for item in bill.items)
        discount_amount = subtotal * (bill.discount_percent / 100)
        tax_amount = (subtotal - discount_amount) * (bill.tax_percent / 100)
        total = subtotal - discount_amount + tax_amount - bill.insurance_claim

        cur.execute("""
            INSERT INTO bills (bill_number, patient_id, appointment_id, due_date,
                subtotal, discount_percent, tax_percent, total_amount, insurance_claim,
                payment_method, notes)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *
        """, (
            bill_number, bill.patient_id, bill.appointment_id, bill.due_date,
            subtotal, bill.discount_percent, bill.tax_percent, total,
            bill.insurance_claim, bill.payment_method, bill.notes
        ))
        new_bill = cur.fetchone()
        bill_id = new_bill['id']

        for item in bill.items:
            cur.execute("""
                INSERT INTO bill_items (bill_id, item_description, item_type, quantity, unit_price, total_price)
                VALUES (%s,%s,%s,%s,%s,%s)
            """, (bill_id, item.item_description, item.item_type, item.quantity, item.unit_price, item.unit_price * item.quantity))

        conn.commit()
        return {"message": "Bill created", "bill": dict(new_bill)}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        release_connection(conn)


# POST /api/billing/{bill_id}/payment
@router.post("/{bill_id}/payment")
def process_payment(bill_id: str, payment: PaymentUpdate):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("SELECT total_amount, paid_amount FROM bills WHERE id = %s", (bill_id,))
        bill = cur.fetchone()
        if not bill:
            raise HTTPException(status_code=404, detail="Bill not found")

        new_paid = float(bill['paid_amount']) + payment.paid_amount
        total = float(bill['total_amount'])

        if new_paid >= total:
            status = "Paid"
        elif new_paid > 0:
            status = "Partial"
        else:
            status = "Pending"

        cur.execute("""
            UPDATE bills SET paid_amount=%s, payment_status=%s, payment_method=%s,
            updated_at=NOW() WHERE id=%s RETURNING *
        """, (new_paid, status, payment.payment_method, bill_id))
        updated = cur.fetchone()
        conn.commit()
        return {"message": f"Payment recorded. Status: {status}", "bill": dict(updated)}
    except HTTPException:
        raise
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        release_connection(conn)
