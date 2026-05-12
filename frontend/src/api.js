import axios from 'axios';

const api = axios.create({ baseURL: 'http://localhost:3001' });

// ── Upload / Certificates ─────────────────────────────────────────────────────
export const uploadPdf       = (formData, onProgress) =>
  api.post('/api/upload/pdf', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => onProgress?.(Math.round((e.loaded * 100) / e.total)),
  });

export const getRecords      = (params)  => api.get('/api/upload/records', { params });
export const getJobStatus    = ()        => api.get('/api/upload/job-status');
export const retryFailed     = ()        => api.post('/api/upload/retry-failed');
export const deleteRecord    = (id)      => api.delete(`/api/upload/records/${id}`);
export const deleteAllRecords= ()        => api.delete('/api/upload/records');
export const syncSelected    = (certIds) => api.post('/api/upload/sync-selected', { certIds });

// ── Leads ─────────────────────────────────────────────────────────────────────
export const createLeadFromCert = (certId)           => api.post(`/api/leads/from-certificate/${certId}`);
export const getLeads           = (params)            => api.get('/api/leads', { params });
export const getLead            = (id)                => api.get(`/api/leads/${id}`);

// Background queue — returns 202 immediately
export const findPhone          = (id)                => api.post(`/api/leads/${id}/find-phone`);
export const findPhonesBulk     = ()                  => api.post('/api/leads/find-phones-bulk');
export const getQueueStatus     = ()                  => api.get('/api/leads/queue/status');

export const updateStatus       = (id, status)        => api.patch(`/api/leads/${id}/status`, { status });
export const addFeedback        = (id, note, addedBy) => api.post(`/api/leads/${id}/feedback`, { note, addedBy });
export const assignLead         = (id, salesRepId)    => api.patch(`/api/leads/${id}/assign`, { salesRepId });
export const assignLeadsBulk    = (leadIds, salesRepId) => api.patch('/api/leads/assign-bulk', { leadIds, salesRepId });
export const getAssignedLeads   = (params)            => api.get('/api/leads/assigned', { params });

// ── Carrier Calls ─────────────────────────────────────────────────────────────
export const getCarrierCalls          = (params)            => api.get('/api/carrier-calls', { params });
export const getCarrierCallByCert     = (certId)            => api.get(`/api/carrier-calls/by-cert/${certId}`);
export const batchCarrierCallsByCerts = (certIds)           => api.post('/api/carrier-calls/batch-by-certs', { certIds });
export const createCarrierCall        = (data)              => api.post('/api/carrier-calls', data);
export const updateCarrierCall        = (id, data)          => api.put(`/api/carrier-calls/${id}`, data);
export const updateCallStatus         = (id, status, extra) => api.patch(`/api/carrier-calls/${id}/status`, { status, ...extra });

// ── Sales Reps ────────────────────────────────────────────────────────────────
export const getSalesReps      = (params)  => api.get('/api/sales-reps', { params });
export const createSalesRep    = (data)    => api.post('/api/sales-reps', data);
export const updateSalesRep    = (id, data)=> api.put(`/api/sales-reps/${id}`, data);
export const toggleSalesRep    = (id)      => api.patch(`/api/sales-reps/${id}/toggle-active`);
export const deleteSalesRep    = (id)      => api.delete(`/api/sales-reps/${id}`);
