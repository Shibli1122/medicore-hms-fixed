from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from typing import Optional, List
from datetime import date
from database import get_db_connection, release_connection

router = APIRouter()


class VitalSigns(BaseModel):
    bp: Optional[str] = None
    pulse: Optional[int] = None
    temperature: Optional[float] = None
    weight: Optional[float] = None
    height: Optional[float] = None
    spo2: Optional[int] = None


class MedicalRecordCreate(BaseModel):
    patient_id: str
    appointment_id: Optional[str] = None
    doctor_id: str
    visit_date: date
    chief_complaint: str
    diagnosis: str
    diagnosis_code: Optional[str] = None
    treatment_plan: Optional[str] = None
    vital_signs: Optional[VitalSigns] = None
    notes: Optional[str] = None
    follow_up_date: Optional[date] = None


class PrescriptionItemCreate(BaseModel):
    medicine_name: str
    dosage: str
    frequency: str
    duration: str
    instructions: Optional[str] = None


class PrescriptionCreate(BaseModel):
    record_id: str
    patient_id: str
    doctor_id: str
    valid_until: Optional[date] = None
    notes: Optional[str] = None
    items: List[PrescriptionItemCreate]


# GET /api/records/patient/{patient_id}  ← BEFORE /{record_id}
@router.get("/patient/{patient_id}")
def get_patient_records(patient_id: str):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            SELECT mr.*, u.full_name AS doctor_name, a.appointment_code
            FROM medical_records mr
            JOIN users u ON mr.doctor_id = u.id
            LEFT JOIN appointments a ON mr.appointment_id = a.id
            WHERE mr.patient_id = %s
            ORDER BY mr.visit_date DESC
        """, (patient_id,))
        return [dict(r) for r in cur.fetchall()]
    finally:
        cur.close()
        release_connection(conn)


# GET /api/records/prescriptions/patient/{patient_id}  ← BEFORE /{record_id}
@router.get("/prescriptions/patient/{patient_id}")
def get_patient_prescriptions(patient_id: str):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            SELECT pr.*, u.full_name AS doctor_name,
                   json_agg(json_build_object(
                       'medicine_name', pi.medicine_name,
                       'dosage', pi.dosage,
                       'frequency', pi.frequency,
                       'duration', pi.duration,
                       'instructions', pi.instructions
                   ) ORDER BY pi.id) AS items
            FROM prescriptions pr
            JOIN users u ON pr.doctor_id = u.id
            JOIN prescription_items pi ON pr.id = pi.prescription_id
            WHERE pr.patient_id = %s
            GROUP BY pr.id, u.full_name
            ORDER BY pr.prescribed_date DESC
        """, (patient_id,))
        return [dict(r) for r in cur.fetchall()]
    finally:
        cur.close()
        release_connection(conn)


# POST /api/records/prescriptions/new  ← BEFORE /{record_id}
@router.post("/prescriptions/new")
def create_prescription(rx: PrescriptionCreate):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            INSERT INTO prescriptions (record_id, patient_id, doctor_id, valid_until, notes)
            VALUES (%s,%s,%s,%s,%s) RETURNING id
        """, (rx.record_id, rx.patient_id, rx.doctor_id, rx.valid_until, rx.notes))
        rx_id = cur.fetchone()['id']

        for item in rx.items:
            cur.execute("""
                INSERT INTO prescription_items
                (prescription_id, medicine_name, dosage, frequency, duration, instructions)
                VALUES (%s,%s,%s,%s,%s,%s)
            """, (rx_id, item.medicine_name, item.dosage, item.frequency, item.duration, item.instructions))

        conn.commit()
        return {"message": "Prescription created", "prescription_id": str(rx_id)}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        release_connection(conn)


# GET /api/records/{record_id}
@router.get("/{record_id}")
def get_record(record_id: str):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            SELECT mr.*, u.full_name AS doctor_name,
                   p.full_name AS patient_name, p.patient_code
            FROM medical_records mr
            JOIN users u ON mr.doctor_id = u.id
            JOIN patients p ON mr.patient_id = p.id
            WHERE mr.id = %s
        """, (record_id,))
        record = cur.fetchone()
        if not record:
            raise HTTPException(status_code=404, detail="Record not found")

        cur.execute("""
            SELECT pr.*,
                   json_agg(json_build_object(
                       'medicine_name', pi.medicine_name,
                       'dosage', pi.dosage,
                       'frequency', pi.frequency,
                       'duration', pi.duration,
                       'instructions', pi.instructions
                   )) AS items
            FROM prescriptions pr
            JOIN prescription_items pi ON pr.id = pi.prescription_id
            WHERE pr.record_id = %s
            GROUP BY pr.id
        """, (record_id,))
        prescriptions = cur.fetchall()

        result = dict(record)
        result['prescriptions'] = [dict(p) for p in prescriptions]
        return result
    finally:
        cur.close()
        release_connection(conn)


# POST /api/records
@router.post("/")
def create_record(record: MedicalRecordCreate, request: Request):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        import json
        vital_signs_json = json.dumps(record.vital_signs.dict()) if record.vital_signs else None

        cur.execute("""
            INSERT INTO medical_records
            (patient_id, appointment_id, doctor_id, visit_date, chief_complaint,
             diagnosis, diagnosis_code, treatment_plan, vital_signs, notes, follow_up_date)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s,%s)
            RETURNING *
        """, (
            record.patient_id, record.appointment_id, record.doctor_id,
            record.visit_date, record.chief_complaint, record.diagnosis,
            record.diagnosis_code, record.treatment_plan, vital_signs_json,
            record.notes, record.follow_up_date
        ))
        new_record = cur.fetchone()

        if record.appointment_id:
            cur.execute(
                "UPDATE appointments SET status='Completed', updated_at=NOW() WHERE id=%s",
                (record.appointment_id,)
            )

        conn.commit()
        return {"message": "Medical record created", "record": dict(new_record)}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        release_connection(conn)
