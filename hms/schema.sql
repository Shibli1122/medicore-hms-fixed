-- ============================================
-- HOSPITAL MANAGEMENT SYSTEM - DATABASE SCHEMA
-- ============================================

-- Database must be created manually before running this script
-- Run: sudo -u postgres psql -c "CREATE DATABASE hospital_db;"

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================
-- USERS & AUTH
-- =====================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'doctor', 'nurse', 'receptionist')),
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================-- DEPARTMENTS
-- =====================
CREATE TABLE departments (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    head_doctor_id UUID REFERENCES users(id),
    floor_number INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================
-- DOCTORS (extends users)
-- =====================
CREATE TABLE doctors (
    id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    specialization VARCHAR(100) NOT NULL,
    department_id INT REFERENCES departments(id),
    license_number VARCHAR(50) UNIQUE NOT NULL,
    years_experience INT DEFAULT 0,
    consultation_fee DECIMAL(10,2) DEFAULT 0.00,
    available_days VARCHAR(100) DEFAULT 'Mon,Tue,Wed,Thu,Fri'
);

-- =====================
-- PATIENTS
-- =====================
CREATE TABLE patients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_code VARCHAR(20) UNIQUE NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    date_of_birth DATE NOT NULL,
    gender VARCHAR(10) CHECK (gender IN ('Male', 'Female', 'Other')),
    blood_group VARCHAR(5),
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(100),
    address TEXT,
    emergency_contact_name VARCHAR(100),
    emergency_contact_phone VARCHAR(20),
    allergies TEXT,
    chronic_conditions TEXT,
    insurance_provider VARCHAR(100),
    insurance_number VARCHAR(50),
    registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================
-- APPOINTMENTS
-- =====================
CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    appointment_code VARCHAR(20) UNIQUE NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES doctors(id),
    department_id INT REFERENCES departments(id),
    appointment_date DATE NOT NULL,
    appointment_time TIME NOT NULL,
    status VARCHAR(20) DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Confirmed', 'In-Progress', 'Completed', 'Cancelled', 'No-Show')),
    type VARCHAR(30) DEFAULT 'Consultation' CHECK (type IN ('Consultation', 'Follow-Up', 'Emergency', 'Routine Check-Up', 'Surgery')),
    reason TEXT,
    notes TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================
-- MEDICAL RECORDS
-- =====================
CREATE TABLE medical_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES appointments(id),
    doctor_id UUID NOT NULL REFERENCES doctors(id),
    visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
    chief_complaint TEXT NOT NULL,
    diagnosis TEXT NOT NULL,
    diagnosis_code VARCHAR(20),
    treatment_plan TEXT,
    vital_signs JSONB,  -- { bp, pulse, temp, weight, height, spo2 }
    notes TEXT,
    follow_up_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================
-- PRESCRIPTIONS
-- =====================
CREATE TABLE prescriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES patients(id),
    doctor_id UUID NOT NULL REFERENCES doctors(id),
    prescribed_date DATE DEFAULT CURRENT_DATE,
    valid_until DATE,
    status VARCHAR(20) DEFAULT 'Active' CHECK (status IN ('Active', 'Completed', 'Cancelled')),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE prescription_items (
    id SERIAL PRIMARY KEY,
    prescription_id UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    medicine_name VARCHAR(100) NOT NULL,
    dosage VARCHAR(50) NOT NULL,
    frequency VARCHAR(50) NOT NULL,
    duration VARCHAR(50) NOT NULL,
    instructions TEXT
);

-- =====================
-- BILLING
-- =====================
CREATE TABLE bills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    bill_number VARCHAR(20) UNIQUE NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id),
    appointment_id UUID REFERENCES appointments(id),
    bill_date DATE DEFAULT CURRENT_DATE,
    due_date DATE,
    subtotal DECIMAL(12,2) DEFAULT 0.00,
    discount_percent DECIMAL(5,2) DEFAULT 0.00,
    tax_percent DECIMAL(5,2) DEFAULT 0.00,
    total_amount DECIMAL(12,2) DEFAULT 0.00,
    paid_amount DECIMAL(12,2) DEFAULT 0.00,
    payment_status VARCHAR(20) DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Partial', 'Paid', 'Overdue', 'Waived')),
    payment_method VARCHAR(30),
    insurance_claim DECIMAL(12,2) DEFAULT 0.00,
    notes TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE bill_items (
    id SERIAL PRIMARY KEY,
    bill_id UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
    item_description VARCHAR(200) NOT NULL,
    item_type VARCHAR(50) CHECK (item_type IN ('Consultation', 'Lab Test', 'Medication', 'Procedure', 'Room Charge', 'Other')),
    quantity INT DEFAULT 1,
    unit_price DECIMAL(10,2) NOT NULL,
    total_price DECIMAL(10,2) NOT NULL
);

-- =====================
-- INDEXES
-- =====================
CREATE INDEX idx_appointments_date ON appointments(appointment_date);
CREATE INDEX idx_appointments_patient ON appointments(patient_id);
CREATE INDEX idx_appointments_doctor ON appointments(doctor_id);
CREATE INDEX idx_medical_records_patient ON medical_records(patient_id);
CREATE INDEX idx_bills_patient ON bills(patient_id);
CREATE INDEX idx_patients_code ON patients(patient_code);

-- =====================
-- SEED DATA
-- =====================
INSERT INTO users (id, username, password_hash, role, full_name, email, phone) VALUES
('550e8400-e29b-41d4-a716-446655440001', 'admin', '$2b$10$rQZ8kHWKtGY4GqhJKzPxWuOx1fQWXjYz5VkEzGkMhBx5sXsUdUqTi', 'admin', 'System Administrator', 'admin@hospital.com', '+1-555-0001'),
('550e8400-e29b-41d4-a716-446655440002', 'dr.smith', '$2b$10$rQZ8kHWKtGY4GqhJKzPxWuOx1fQWXjYz5VkEzGkMhBx5sXsUdUqTi', 'doctor', 'Dr. James Smith', 'j.smith@hospital.com', '+1-555-0002'),
('550e8400-e29b-41d4-a716-446655440003', 'dr.jones', '$2b$10$rQZ8kHWKtGY4GqhJKzPxWuOx1fQWXjYz5VkEzGkMhBx5sXsUdUqTi', 'doctor', 'Dr. Sarah Jones', 's.jones@hospital.com', '+1-555-0003'),
('550e8400-e29b-41d4-a716-446655440004', 'receptionist1', '$2b$10$rQZ8kHWKtGY4GqhJKzPxWuOx1fQWXjYz5VkEzGkMhBx5sXsUdUqTi', 'receptionist', 'Alice Brown', 'a.brown@hospital.com', '+1-555-0004');
-- NOTE: All users have password: "password123"

INSERT INTO departments (name, description, floor_number) VALUES
('Cardiology', 'Heart and cardiovascular diseases', 3),
('Neurology', 'Brain and nervous system disorders', 4),
('Orthopedics', 'Bone, joint and muscle conditions', 2),
('General Medicine', 'General health and primary care', 1),
('Pediatrics', 'Children health care', 2);

INSERT INTO doctors (id, specialization, department_id, license_number, years_experience, consultation_fee) VALUES
('550e8400-e29b-41d4-a716-446655440002', 'Cardiologist', 1, 'LIC-2024-001', 15, 150.00),
('550e8400-e29b-41d4-a716-446655440003', 'Neurologist', 2, 'LIC-2024-002', 10, 200.00);

INSERT INTO patients (id, patient_code, full_name, date_of_birth, gender, blood_group, phone, email, address) VALUES
(uuid_generate_v4(), 'PAT-2024-001', 'John Doe', '1985-03-15', 'Male', 'O+', '+1-555-1001', 'john.doe@email.com', '123 Main St, City'),
(uuid_generate_v4(), 'PAT-2024-002', 'Jane Wilson', '1990-07-22', 'Female', 'A+', '+1-555-1002', 'jane.w@email.com', '456 Oak Ave, Town'),
(uuid_generate_v4(), 'PAT-2024-003', 'Robert Johnson', '1975-11-08', 'Male', 'B-', '+1-555-1003', 'r.johnson@email.com', '789 Pine Rd, Village');
