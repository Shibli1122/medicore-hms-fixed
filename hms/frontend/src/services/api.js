import axios from 'axios';

const API = axios.create({ baseURL: '/api' });

// Attach JWT to every request
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('hms_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 globally
API.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('hms_token');
      localStorage.removeItem('hms_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ── Auth ──────────────────────────────────
export const login = (data) => API.post('/auth/login', data);
export const getMe = () => API.get('/auth/me');

// ── Patients ──────────────────────────────
export const getPatients = (params) => API.get('/patients', { params });
export const getPatient = (id) => API.get(`/patients/${id}`);
export const createPatient = (data) => API.post('/patients', data);
export const updatePatient = (id, data) => API.put(`/patients/${id}`, data);
export const deletePatient = (id) => API.delete(`/patients/${id}`);

// ── Appointments ──────────────────────────
export const getAppointments = (params) => API.get('/appointments', { params });
export const getTodayAppointments = () => API.get('/appointments/today');
export const getAppointment = (id) => API.get(`/appointments/${id}`);
export const createAppointment = (data) => API.post('/appointments', data);
export const updateAppointmentStatus = (id, status) => API.patch(`/appointments/${id}/status`, { status });
export const updateAppointment = (id, data) => API.put(`/appointments/${id}`, data);
export const getDoctors = () => API.get('/appointments/doctors/list');

// ── Medical Records (Python) ──────────────
export const getPatientRecords = (patientId) => API.get(`/records/patient/${patientId}`);
export const getRecord = (id) => API.get(`/records/${id}`);
export const createRecord = (data) => API.post('/records', data);
export const createPrescription = (data) => API.post('/records/prescriptions/new', data);
export const getPatientPrescriptions = (patientId) => API.get(`/records/prescriptions/patient/${patientId}`);

// ── Billing (Python) ──────────────────────
export const getBills = (params) => API.get('/billing', { params });
export const getBill = (id) => API.get(`/billing/${id}`);
export const createBill = (data) => API.post('/billing', data);
export const processPayment = (id, data) => API.post(`/billing/${id}/payment`, data);
export const getPatientBills = (patientId) => API.get(`/billing/patient/${patientId}`);

// ── Analytics (Python) ────────────────────
export const getDashboardStats = () => API.get('/analytics/dashboard');
export const getMonthlyAppointments = () => API.get('/analytics/appointments/monthly');
export const getBillingSummary = () => API.get('/analytics/billing/summary');

// ── Users ─────────────────────────────────
export const getUsers = () => API.get('/users');
export const getDepartments = () => API.get('/users/departments');
