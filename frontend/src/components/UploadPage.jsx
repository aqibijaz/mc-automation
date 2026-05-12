import { useState, useEffect, useRef } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, Button, IconButton, TextField,
  InputAdornment, LinearProgress, Stack, Chip, Divider, Alert, Snackbar,
  Tooltip, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
  Checkbox, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import {
  UploadFile, Search, Delete, DeleteSweep, Refresh, FilterList,
  Close, CheckCircle, HourglassEmpty, ErrorOutline, Phone, Email,
  LocationOn, Person, Replay, Terminal, ExpandMore, ExpandLess,
} from '@mui/icons-material';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import {
  uploadPdf, getRecords, getJobStatus, retryFailed, deleteRecord, deleteAllRecords,
  batchCarrierCallsByCerts,
} from '../api';
import DateRangePicker from './DateRangePicker';
import CarrierCallModal, { CallStatusChip } from './CarrierCallModal';

const UPLOAD_ST = { IDLE: 'idle', UPLOADING: 'uploading', SUCCESS: 'success', ERROR: 'error' };

// Format phone number: "2516090722" → "(251) 609-0722"
function fmtPhone(p) {
  if (!p) return null;
  const d = String(p).replace(/\D/g, '');
  if (d.length === 10) return `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`;
  return p;
}

export default function UploadPage({ onGoToLeads }) {
  const [uploadSt,      setUploadSt]      = useState(UPLOAD_ST.IDLE);
  const [progress,      setProgress]      = useState(0);
  const [uploadResult,  setUploadResult]  = useState(null);
  const [uploadError,   setUploadError]   = useState('');
  const [dragOver,      setDragOver]      = useState(false);

  // Records + pagination
  const [records,       setRecords]       = useState([]);
  const [totalRecords,  setTotalRecords]  = useState(0);
  const [loadingRecs,   setLoadingRecs]   = useState(false);
  const [recPage,       setRecPage]       = useState(0);
  const [recLimit,      setRecLimit]      = useState(25);

  // Filters
  const [searchInput,   setSearchInput]   = useState('');
  const [search,        setSearch]        = useState('');
  const [dateFrom,      setDateFrom]      = useState(null);
  const [dateTo,        setDateTo]        = useState(null);
  const [enrichFilter,  setEnrichFilter]  = useState('');

  // Selection
  const [selected,      setSelected]      = useState(new Set());

  // Job progress (enrichment)
  const [job,           setJob]           = useState({ running: false, done: 0, failed: 0, total: 0, progress: 0, pending: 0 });

  // Delete
  const [deleting,      setDeleting]      = useState({});
  const [confirmDelAll, setConfirmDelAll] = useState(false);
  const [deletingAll,   setDeletingAll]   = useState(false);

  // Logs panel
  const [showLogs,      setShowLogs]      = useState(false);
  const [retrying,      setRetrying]      = useState(false);
  const logsEndRef = useRef(null);

  const [snack, setSnack] = useState({ open: false, msg: '', severity: 'success' });
  const toast = (msg, severity = 'success') => setSnack({ open: true, msg, severity });

  // Call modal state
  const [callModal,   setCallModal]   = useState(null); // certificate object
  const [callRecords, setCallRecords] = useState({});   // certId → call record

  const fileRef  = useRef();
  const pollRef  = useRef(null);

  // ── On mount ────────────────────────────────────────────────────────────────
  useEffect(() => { fetchRecords(); pollJob(); }, []); // eslint-disable-line

  // Re-fetch when page/limit changes
  useEffect(() => { fetchRecords(); }, [recPage, recLimit]); // eslint-disable-line

  // Poll job while running
  useEffect(() => {
    if (job.running || job.pending > 0) {
      if (!pollRef.current) {
        pollRef.current = setInterval(async () => {
          const j = await pollJob();
          // Refresh table when job finishes
          if (!j?.running && !j?.pending) fetchRecords();
        }, 2000);
      }
    } else {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    }
    return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  }, [job.running, job.pending]); // eslint-disable-line

  async function pollJob() {
    try {
      const { data } = await getJobStatus();
      const j = data.data || {};
      setJob(j);
      return j;
    } catch { return null; }
  }

  async function fetchRecords(overrides = {}) {
    setLoadingRecs(true);
    try {
      const params = {
        page:         (overrides.page  ?? recPage) + 1,
        limit:        overrides.limit  ?? recLimit,
        search:       overrides.search ?? search,
        enrichFilter: overrides.enrich ?? enrichFilter,
      };
      if (dateFrom) params.dateFrom = dateFrom.format('YYYY-MM-DD');
      if (dateTo)   params.dateTo   = dateTo.format('YYYY-MM-DD');
      const { data } = await getRecords(params);
      const recs = data.records || [];
      setRecords(recs);
      setTotalRecords(data.total || 0);
      // Load call records for this page
      fetchCallRecordsForPage(recs);
    } catch { setRecords([]); }
    finally { setLoadingRecs(false); }
  }

  async function fetchCallRecordsForPage(recs) {
    if (!recs || recs.length === 0) return;
    try {
      // ONE request for all certs on this page — not N individual requests
      const certIds = recs.map(r => r._id);
      const { data } = await batchCarrierCallsByCerts(certIds);
      setCallRecords(prev => ({ ...prev, ...(data.map || {}) }));
    } catch { /* silent — call status is non-critical */ }
  }

  function applyFilters() {
    setRecPage(0); setSelected(new Set());
    fetchRecords({ page: 0, search: searchInput, enrich: enrichFilter });
  }

  function clearFilters() {
    setSearchInput(''); setSearch('');
    setDateFrom(null); setDateTo(null);
    setEnrichFilter('');
    setRecPage(0); setSelected(new Set());
    fetchRecords({ page: 0, search: '', enrich: '' });
  }

  // ── Upload ──────────────────────────────────────────────────────────────────
  async function handleFile(file) {
    if (!file || !file.name.endsWith('.pdf')) { setUploadError('Please select a PDF file.'); return; }
    setUploadSt(UPLOAD_ST.UPLOADING); setProgress(0); setUploadError(''); setUploadResult(null);
    const fd = new FormData();
    fd.append('pdf', file);
    try {
      const { data } = await uploadPdf(fd, setProgress);
      setUploadResult(data);
      setUploadSt(UPLOAD_ST.SUCCESS);
      setRecPage(0); setSelected(new Set());
      // Start polling job immediately
      await pollJob();
      await fetchRecords({ page: 0 });
      toast(`${data.inserted} new records saved — enriching ${data.enriching || 0} with carrier details…`);
    } catch (err) {
      setUploadError(err.response?.data?.error || err.message);
      setUploadSt(UPLOAD_ST.ERROR);
    }
  }

  function onDrop(e) { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]); }

  // ── Selection helpers ───────────────────────────────────────────────────────
  const allPageIds   = records.map(r => r._id);
  const allSelected  = allPageIds.length > 0 && allPageIds.every(id => selected.has(id));
  const someSelected = allPageIds.some(id => selected.has(id)) && !allSelected;
  function toggleAll() {
    const next = new Set(selected);
    if (allSelected) allPageIds.forEach(id => next.delete(id));
    else             allPageIds.forEach(id => next.add(id));
    setSelected(next);
  }
  function toggleRow(id) {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  }

  // ── Delete ──────────────────────────────────────────────────────────────────
  async function handleDeleteRecord(id) {
    setDeleting(d => ({ ...d, [id]: true }));
    try {
      await deleteRecord(id);
      setTotalRecords(t => t - 1);
      toast('Record deleted');
      fetchRecords();
    } catch (err) {
      toast(err.response?.data?.error || 'Delete failed', 'error');
    } finally { setDeleting(d => ({ ...d, [id]: false })); }
  }

  async function handleDeleteAll() {
    setDeletingAll(true); setConfirmDelAll(false);
    try {
      await deleteAllRecords();
      setRecords([]); setTotalRecords(0); setSelected(new Set());
      setUploadResult(null); setUploadSt(UPLOAD_ST.IDLE);
      toast('All records deleted');
    } catch (err) {
      toast(err.response?.data?.error || 'Delete all failed', 'error');
    } finally { setDeletingAll(false); }
  }

  async function handleRetryFailed() {
    setRetrying(true);
    try {
      const { data } = await retryFailed();
      toast(data.message, data.retrying > 0 ? 'info' : 'warning');
      await pollJob();
    } catch (err) {
      toast(err.response?.data?.error || 'Retry failed', 'error');
    } finally { setRetrying(false); }
  }

  // Auto-scroll logs to bottom when new entries arrive
  useEffect(() => {
    if (showLogs && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [job.logs?.length, showLogs]); // eslint-disable-line

  const hasRecords  = totalRecords > 0;
  const isUploading = uploadSt === UPLOAD_ST.UPLOADING;
  const hasFilters  = searchInput || dateFrom || dateTo || enrichFilter;
  const jobActive   = job.running || job.pending > 0;

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
    <Box sx={{ px: '24px', pt: '28px', pb: '32px' }}>

      {/* ── Page header ── */}
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={3} flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h5" fontWeight={800}>Upload PDF</Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Upload an FMCSA Register PDF — MC numbers are stored and enriched with carrier details automatically
          </Typography>
        </Box>
        {hasRecords && (
          <Button variant="outlined" color="error" startIcon={<DeleteSweep />}
            onClick={() => setConfirmDelAll(true)} disabled={deletingAll}>
            Delete All
          </Button>
        )}
      </Stack>

      {/* ── Job progress banner ── */}
      {jobActive && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2, bgcolor: '#fffbeb', borderColor: '#fde68a' }}>
          <Stack direction="row" alignItems="center" gap={2} mb={1}>
            <CircularProgress size={20} color="warning" />
            <Typography variant="body2" fontWeight={700} color="warning.dark">
              Fetching carrier details from API…
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
              {job.done + job.failed} / {job.total} completed · {job.pending} remaining
            </Typography>
            <Button size="small" variant="text" color="inherit"
              startIcon={showLogs ? <ExpandLess /> : <Terminal />}
              onClick={() => setShowLogs(v => !v)} sx={{ fontSize: 12 }}>
              {showLogs ? 'Hide Logs' : 'Show Logs'}
            </Button>
          </Stack>
          <LinearProgress variant="determinate" value={job.progress}
            sx={{ borderRadius: 2, height: 8, bgcolor: '#fef3c7', '& .MuiLinearProgress-bar': { bgcolor: '#f59e0b' } }} />
          <Stack direction="row" gap={2} mt={1}>
            <Typography variant="caption" color="success.main">✅ {job.done} enriched</Typography>
            {job.failed > 0 && <Typography variant="caption" color="error.main">❌ {job.failed} failed</Typography>}
            <Typography variant="caption" color="text.secondary">{job.progress}% complete</Typography>
            {job.proxyPool && (
              <Typography variant="caption" color="text.secondary">
                🌐 {job.proxyPool.size} proxies active
              </Typography>
            )}
          </Stack>
        </Paper>
      )}

      {/* ── Job complete banner ── */}
      {!jobActive && job.total > 0 && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2, bgcolor: '#f0fdf4', borderColor: '#86efac' }}>
          <Stack direction="row" alignItems="center" gap={2}>
            <CheckCircle color="success" />
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2" fontWeight={700} color="success.dark">
                ✅ Carrier enrichment complete — {job.done} enriched{job.failed > 0 ? `, ${job.failed} failed` : ''}
              </Typography>
            </Box>
            <Stack direction="row" gap={1}>
              {job.failed > 0 && (
                <Button size="small" variant="outlined" color="error"
                  startIcon={retrying ? <CircularProgress size={14} color="inherit" /> : <Replay />}
                  disabled={retrying} onClick={handleRetryFailed}>
                  {retrying ? 'Retrying…' : `Retry ${job.failed} Failed`}
                </Button>
              )}
              <Button size="small" variant="text" color="inherit"
                startIcon={showLogs ? <ExpandLess /> : <Terminal />}
                onClick={() => setShowLogs(v => !v)} sx={{ fontSize: 12 }}>
                {showLogs ? 'Hide Logs' : 'View Logs'}
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}

      {/* ── Live log panel ── */}
      {showLogs && job.logs && job.logs.length > 0 && (
        <Paper variant="outlined" sx={{ mb: 2, borderRadius: 2, overflow: 'hidden', border: '1px solid #1e293b' }}>
          <Stack direction="row" alignItems="center" px={2} py={1}
            sx={{ bgcolor: '#0f172a', borderBottom: '1px solid #334155' }}>
            <Terminal sx={{ fontSize: 14, color: '#94a3b8', mr: 1 }} />
            <Typography variant="caption" fontWeight={700} color="#94a3b8" sx={{ flex: 1, letterSpacing: 1 }}>
              ENRICHMENT LOGS — {job.logs.length} entries
            </Typography>
            <IconButton size="small" onClick={() => setShowLogs(false)} sx={{ color: '#64748b' }}>
              <Close fontSize="small" />
            </IconButton>
          </Stack>
          <Box sx={{
            bgcolor: '#0f172a', maxHeight: 280, overflowY: 'auto', p: 1.5,
            fontFamily: 'monospace', fontSize: 12,
          }}>
            {job.logs.map((entry, i) => {
              const color = entry.level === 'error' ? '#f87171'
                          : entry.level === 'warn'  ? '#fbbf24'
                          : entry.msg.startsWith('✅') ? '#4ade80'
                          : '#94a3b8';
              return (
                <Box key={i} sx={{ display: 'flex', gap: 1.5, mb: 0.3, lineHeight: 1.6 }}>
                  <Typography component="span" sx={{ color: '#475569', fontSize: 11, flexShrink: 0, fontFamily: 'monospace' }}>
                    {new Date(entry.ts).toLocaleTimeString()}
                  </Typography>
                  <Typography component="span" sx={{ color, fontSize: 12, fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    {entry.msg}
                  </Typography>
                </Box>
              );
            })}
            <div ref={logsEndRef} />
          </Box>
        </Paper>
      )}

      {/* ── Drop zone ── */}
      <Paper variant="outlined" onClick={() => !isUploading && fileRef.current.click()}
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)} onDrop={onDrop}
        sx={{ mb: 2, p: 4, textAlign: 'center', cursor: isUploading ? 'default' : 'pointer',
          borderStyle: 'dashed', borderWidth: 2,
          borderColor: dragOver ? 'primary.main' : 'divider',
          bgcolor: dragOver ? '#eff6ff' : 'grey.50', transition: 'all 0.2s', borderRadius: 3,
          '&:hover': { borderColor: isUploading ? 'divider' : 'primary.main', bgcolor: isUploading ? 'grey.50' : '#f0f7ff' } }}>
        <input ref={fileRef} type="file" accept=".pdf,application/pdf"
          style={{ display: 'none' }} onChange={e => handleFile(e.target.files[0])} />
        <UploadFile sx={{ fontSize: 48, color: dragOver ? 'primary.main' : 'text.disabled', mb: 1 }} />
        <Typography variant="body1" fontWeight={600} color={dragOver ? 'primary.main' : 'text.secondary'}>
          {isUploading ? `Uploading… ${progress}%` : hasRecords ? 'Drop another PDF to add more records' : 'Click or drag & drop a PDF here'}
        </Typography>
        <Typography variant="caption" color="text.disabled" mt={0.5} display="block">
          Supports PDF files up to 50 MB · MC numbers are automatically enriched with carrier details
        </Typography>
        {isUploading && <LinearProgress variant="determinate" value={progress} sx={{ mt: 2, borderRadius: 2, height: 6 }} />}
      </Paper>

      {/* Upload alerts */}
      {uploadSt === UPLOAD_ST.ERROR && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setUploadSt(UPLOAD_ST.IDLE)}>{uploadError}</Alert>
      )}
      {uploadSt === UPLOAD_ST.SUCCESS && uploadResult && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setUploadSt(UPLOAD_ST.IDLE)}>
          <strong>{uploadResult.inserted}</strong> new records saved
          {uploadResult.skipped > 0 && <>, <strong>{uploadResult.skipped}</strong> duplicates skipped</>}
          {uploadResult.enriching > 0 && <> · fetching carrier details for <strong>{uploadResult.enriching}</strong> records in background</>}
        </Alert>
      )}

      {/* ── Filters ── */}
      <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
        <Stack direction="row" gap={2} flexWrap="wrap" alignItems="center">
          <TextField size="small" placeholder="Search MC, company, phone…" value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && applyFilters()}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }}
            sx={{ minWidth: 240, flex: 1 }} />

          <DateRangePicker value={[dateFrom, dateTo]}
            onChange={([s, e]) => { setDateFrom(s); setDateTo(e); }}
            placeholder="Date range" />

          <ToggleButtonGroup size="small" exclusive value={enrichFilter}
            onChange={(_, v) => setEnrichFilter(v ?? '')} sx={{ height: 40 }}>
            <ToggleButton value="">All</ToggleButton>
            <ToggleButton value="enriched"
              sx={{ color: 'success.main', '&.Mui-selected': { bgcolor: '#f0fdf4', color: 'success.main' } }}>
              ✅ Enriched
            </ToggleButton>
            <ToggleButton value="unenriched"
              sx={{ color: 'warning.main', '&.Mui-selected': { bgcolor: '#fffbeb', color: 'warning.main' } }}>
              ⏳ Pending
            </ToggleButton>
          </ToggleButtonGroup>

          <Button variant="contained" size="small" startIcon={<FilterList />} onClick={applyFilters}>Apply</Button>
          {hasFilters && <Button size="small" color="inherit" startIcon={<Close />} onClick={clearFilters}>Clear</Button>}
        </Stack>
      </Paper>

      {/* ── Table ── */}
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', boxShadow: '0 1px 8px rgba(0,0,0,0.04)' }}>

        {/* Toolbar */}
        <Stack direction="row" justifyContent="space-between" alignItems="center"
          px={2} py={1.5} flexWrap="wrap" gap={1.5} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
          <Stack direction="row" alignItems="center" gap={1.5}>
            <Typography variant="subtitle1" fontWeight={700}>Carrier Records</Typography>
            <Chip label={totalRecords} size="small" sx={{ fontWeight: 700, bgcolor: 'grey.100' }} />
            {jobActive && (
              <Chip icon={<CircularProgress size={10} color="inherit" />}
                label={`Enriching ${job.pending} remaining`} size="small" color="warning" variant="outlined" sx={{ fontWeight: 600 }} />
            )}
          </Stack>
          <Tooltip title="Refresh">
            <IconButton size="small" onClick={() => { fetchRecords(); pollJob(); }}><Refresh /></IconButton>
          </Tooltip>
        </Stack>

        {(loadingRecs || jobActive) && <LinearProgress color={jobActive ? 'warning' : 'primary'} />}

        <TableContainer>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" sx={th}>
                  <Checkbox size="small" checked={allSelected} indeterminate={someSelected} onChange={toggleAll} />
                </TableCell>
                <TableCell sx={th}>#</TableCell>
                <TableCell sx={th}>MC Number</TableCell>
                <TableCell sx={th}>Carrier Name</TableCell>
                <TableCell sx={th}>Phone</TableCell>
                <TableCell sx={th}>Address</TableCell>
                <TableCell sx={th}>Officer</TableCell>
                <TableCell sx={th}>Published</TableCell>
                <TableCell sx={th}>Created</TableCell>
                <TableCell sx={th}>Status</TableCell>
                <TableCell sx={th}>Call Status</TableCell>
                <TableCell sx={th} align="center">Del</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {records.length === 0 && !loadingRecs ? (
                <TableRow>
                  <TableCell colSpan={12} align="center" sx={{ py: 8 }}>
                    <Stack alignItems="center" gap={1}>
                      <UploadFile sx={{ fontSize: 48, color: 'text.disabled' }} />
                      <Typography color="text.secondary">No records yet. Upload a PDF to get started.</Typography>
                    </Stack>
                  </TableCell>
                </TableRow>
              ) : records.map((r, i) => {
                const isSelected = selected.has(r._id);
                const rowNum     = recPage * recLimit + i + 1;
                const address    = [r.physicalStreet, r.physicalCity, r.physicalState, r.physicalZip].filter(Boolean).join(', ');
                const isEnriching = jobActive && !r.enriched && !r.enrichError;

                return (
                  <TableRow key={r._id} hover selected={isSelected}
                    onClick={() => setCallModal(r)}
                    sx={{ cursor: 'pointer', bgcolor: isSelected ? '#f0f7ff' : r.enriched ? 'inherit' : '#fffdf5', '&:last-child td': { border: 0 } }}>

                    <TableCell padding="checkbox">
                      <Checkbox size="small" checked={isSelected} onChange={() => toggleRow(r._id)} onClick={e => e.stopPropagation()} />
                    </TableCell>

                    <TableCell sx={{ color: 'text.disabled', fontSize: 12, width: 36 }}>{rowNum}</TableCell>

                    {/* MC Number */}
                    <TableCell>
                      <Typography variant="caption" fontFamily="monospace" color="primary.main" fontWeight={700}>
                        {r.number}
                      </Typography>
                    </TableCell>

                    {/* Carrier Name */}
                    <TableCell sx={{ minWidth: 180 }}>
                      {r.legalName ? (
                        <Box>
                          <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 200 }}>{r.legalName}</Typography>
                          {r.dbaName && <Typography variant="caption" color="text.secondary">DBA: {r.dbaName}</Typography>}
                        </Box>
                      ) : (
                        <Typography variant="caption" color="text.disabled" fontStyle="italic">
                          {isEnriching ? '🔄 Fetching…' : r.title}
                        </Typography>
                      )}
                    </TableCell>

                    {/* Phone */}
                    <TableCell sx={{ minWidth: 130 }}>
                      {r.phone ? (
                        <Stack gap={0.2}>
                          <Stack direction="row" alignItems="center" gap={0.5}>
                            <Phone sx={{ fontSize: 12, color: 'success.main' }} />
                            <Typography variant="caption" fontFamily="monospace" fontWeight={600} color="success.dark">
                              {fmtPhone(r.phone)}
                            </Typography>
                          </Stack>
                          {r.cellPhone && r.cellPhone !== r.phone && (
                            <Typography variant="caption" color="text.secondary" fontFamily="monospace">
                              📱 {fmtPhone(r.cellPhone)}
                            </Typography>
                          )}
                        </Stack>
                      ) : (
                        <Typography variant="caption" color="text.disabled" fontStyle="italic">
                          {isEnriching ? '…' : '—'}
                        </Typography>
                      )}
                    </TableCell>

                    {/* Address */}
                    <TableCell sx={{ minWidth: 160 }}>
                      {address ? (
                        <Stack direction="row" alignItems="flex-start" gap={0.5}>
                          <LocationOn sx={{ fontSize: 12, color: 'text.disabled', mt: 0.2, flexShrink: 0 }} />
                          <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.4 }}>
                            {address}
                          </Typography>
                        </Stack>
                      ) : (
                        <Typography variant="caption" color="text.disabled">—</Typography>
                      )}
                    </TableCell>

                    {/* Officer */}
                    <TableCell>
                      {r.officer1 ? (
                        <Stack direction="row" alignItems="center" gap={0.5}>
                          <Person sx={{ fontSize: 12, color: 'text.disabled' }} />
                          <Typography variant="caption">{r.officer1}</Typography>
                        </Stack>
                      ) : (
                        <Typography variant="caption" color="text.disabled">—</Typography>
                      )}
                    </TableCell>

                    {/* Published */}
                    <TableCell>
                      <Typography variant="caption" color="text.secondary" fontFamily="monospace">
                        {r.published || '—'}
                      </Typography>
                    </TableCell>

                    {/* Created */}
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '—'}
                      </Typography>
                    </TableCell>

                    {/* Enrichment status */}
                    <TableCell>
                      {r.enriched ? (
                        <Chip icon={<CheckCircle sx={{ fontSize: '13px !important' }} />}
                          label="Enriched" size="small" color="success" variant="outlined"
                          sx={{ fontWeight: 600, fontSize: 10 }} />
                      ) : r.enrichError ? (
                        <Tooltip title={r.enrichError}>
                          <Chip icon={<ErrorOutline sx={{ fontSize: '13px !important' }} />}
                            label="Failed" size="small" color="error" variant="outlined"
                            sx={{ fontWeight: 600, fontSize: 10 }} />
                        </Tooltip>
                      ) : (
                        <Chip icon={<HourglassEmpty sx={{ fontSize: '13px !important' }} />}
                          label={isEnriching ? 'Fetching' : 'Pending'} size="small"
                          color={isEnriching ? 'warning' : 'default'} variant="outlined"
                          sx={{ fontWeight: 600, fontSize: 10 }} />
                      )}
                    </TableCell>

                    {/* Call Status */}
                    <TableCell>
                      {callRecords[r._id]
                        ? <CallStatusChip status={callRecords[r._id].status} />
                        : <Chip label="Not Called" size="small" variant="outlined" sx={{ fontSize: 10, color: 'text.disabled' }} />
                      }
                    </TableCell>

                    {/* Delete */}
                    <TableCell align="center" sx={{ width: 50 }}>
                      <Tooltip title="Delete">
                        <span>
                          <IconButton size="small" color="error" disabled={deleting[r._id]}
                            onClick={e => { e.stopPropagation(); handleDeleteRecord(r._id); }}>
                            {deleting[r._id] ? <CircularProgress size={14} color="error" /> : <Delete fontSize="small" />}
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>

        <Divider />
        <TablePagination component="div" count={totalRecords} page={recPage}
          onPageChange={(_, p) => setRecPage(p)} rowsPerPage={recLimit}
          onRowsPerPageChange={e => { setRecLimit(+e.target.value); setRecPage(0); }}
          rowsPerPageOptions={[10, 25, 50, 100]} showFirstButton showLastButton labelRowsPerPage="Rows:" />
      </Paper>

      {/* Delete All dialog */}
      <Dialog open={confirmDelAll} onClose={() => setConfirmDelAll(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle>
          <Stack direction="row" alignItems="center" gap={1.5}>
            <DeleteSweep color="error" />
            <Typography fontWeight={700}>Delete All Records</Typography>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            This will permanently delete all <strong>{totalRecords}</strong> carrier records. This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button onClick={() => setConfirmDelAll(false)} color="inherit" variant="outlined">Cancel</Button>
          <Button variant="contained" color="error" onClick={handleDeleteAll} disabled={deletingAll}
            startIcon={deletingAll ? <CircularProgress size={16} color="inherit" /> : <DeleteSweep />}>
            {deletingAll ? 'Deleting…' : 'Delete All'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar */}
      <Snackbar open={snack.open} autoHideDuration={4000} onClose={() => setSnack(s => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
        <Alert severity={snack.severity} variant="filled" onClose={() => setSnack(s => ({ ...s, open: false }))} sx={{ borderRadius: 2 }}>
          {snack.msg}
        </Alert>
      </Snackbar>

      {/* Carrier Call Modal */}
      {callModal && (
        <CarrierCallModal
          open={!!callModal}
          onClose={() => setCallModal(null)}
          certificate={callModal}
          existingCall={callRecords[callModal._id] || null}
          onSaved={(updatedCall) => {
            setCallRecords(prev => ({ ...prev, [callModal._id]: updatedCall }));
            toast('Call record saved');
            setCallModal(null);
          }}
        />
      )}

    </Box>
    </LocalizationProvider>
  );
}

const th = {
  fontWeight: 700, fontSize: 11, textTransform: 'uppercase',
  letterSpacing: 0.8, bgcolor: 'grey.50', color: 'text.secondary',
  whiteSpace: 'nowrap', py: 1.5,
};
