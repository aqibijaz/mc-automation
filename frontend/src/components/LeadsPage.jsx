import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, TextField, MenuItem, Select,
  FormControl, InputLabel, InputAdornment, Chip, IconButton, Button,
  Tooltip, Alert, LinearProgress, Stack, Collapse, Divider,
  Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
  Checkbox, Avatar, Snackbar,
} from '@mui/material';
import {
  Search, Refresh, Phone, ContentCopy, Check, FindInPage,
  ExpandMore, ExpandLess, Send, FilterList, AssignmentInd, Close,
} from '@mui/icons-material';
import { LocalizationProvider, DatePicker } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs from 'dayjs';
import { getLeads, findPhone, findPhonesBulk, getQueueStatus, updateStatus, addFeedback, assignLeadsBulk, getSalesReps } from '../api';

const STATUS_CFG = {
  pending:       { label: 'Pending',        color: 'default',   icon: '⏳' },
  fetching:      { label: 'Fetching…',      color: 'warning',   icon: '🔄' },
  ready_to_call: { label: 'Ready to Call',  color: 'success',   icon: '✅' },
  called:        { label: 'Called',         color: 'primary',   icon: '📞' },
  feedback_done: { label: 'Feedback Done',  color: 'secondary', icon: '💬' },
  no_answer:     { label: 'No Answer',      color: 'error',     icon: '📵' },
  not_found:     { label: 'Not Found',      color: 'default',   icon: '❓' },
};

const NEXT_STATUSES = {
  ready_to_call: ['called', 'no_answer'],
  called:        ['feedback_done', 'no_answer'],
  no_answer:     ['called', 'feedback_done'],
  feedback_done: ['called'],
};

const ROWS_OPTIONS = [10, 25, 50, 100];
const POLL_MS = 3000;

const ROLE_COLORS = { salesman: '#3b82f6', dispatcher: '#8b5cf6' };

export default function LeadsPage() {
  const [leads,        setLeads]        = useState([]);
  const [total,        setTotal]        = useState(0);
  const [loading,      setLoading]      = useState(false);
  const [page,         setPage]         = useState(0);
  const [rowsPerPage,  setRowsPerPage]  = useState(25);
  const [search,       setSearch]       = useState('');
  const [searchInput,  setSearchInput]  = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter,   setDateFilter]   = useState(dayjs());
  const [queue,        setQueue]        = useState({ running: false, queueLength: 0, current: null, queued: [] });
  const [enqueueing,   setEnqueueing]   = useState({});
  const [fbDialog,     setFbDialog]     = useState(null);
  const [fbText,       setFbText]       = useState('');
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [expandedRow,  setExpandedRow]  = useState(null);
  const [copied,       setCopied]       = useState(null);

  // Selection
  const [selected,     setSelected]     = useState(new Set());

  // Assign dialog
  const [assignOpen,   setAssignOpen]   = useState(false);
  const [salesReps,    setSalesReps]    = useState([]);
  const [assignRepId,  setAssignRepId]  = useState('');
  const [assigning,    setAssigning]    = useState(false);

  const [snack, setSnack] = useState({ open: false, msg: '', severity: 'success' });
  const toast = (msg, severity = 'success') => setSnack({ open: true, msg, severity });

  const pollRef = useRef(null);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: page + 1, limit: rowsPerPage, search, status: statusFilter };
      if (dateFilter) params.date = dateFilter.format('YYYY-MM-DD');
      const { data } = await getLeads(params);
      setLeads(data.leads || []);
      setTotal(data.total || 0);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [page, rowsPerPage, search, statusFilter, dateFilter]);

  const pollQueue = useCallback(async () => {
    try {
      const { data } = await getQueueStatus();
      const q = data.data;
      setQueue(q);
      if (q.running || q.queueLength > 0) loadLeads();
    } catch { /* silent */ }
  }, [loadLeads]);

  useEffect(() => {
    if (queue.running || queue.queueLength > 0) {
      if (!pollRef.current) pollRef.current = setInterval(pollQueue, POLL_MS);
    } else {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; loadLeads(); }
    }
    return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  }, [queue.running, queue.queueLength, pollQueue, loadLeads]);

  useEffect(() => { loadLeads(); pollQueue(); }, [loadLeads, pollQueue]);
  useEffect(() => { setPage(0); setSelected(new Set()); }, [search, statusFilter, dateFilter]);

  // Load sales reps for assign dialog
  async function openAssignDialog() {
    try {
      const { data } = await getSalesReps({ limit: 100, active: 'true' });
      setSalesReps(data.reps || []);
    } catch { setSalesReps([]); }
    setAssignRepId('');
    setAssignOpen(true);
  }

  async function handleAssign() {
    if (!assignRepId || selected.size === 0) return;
    setAssigning(true);
    try {
      const { data } = await assignLeadsBulk([...selected], assignRepId);
      toast(`${data.modified} lead(s) assigned successfully`);
      setAssignOpen(false);
      setSelected(new Set());
      loadLeads();
    } catch (err) {
      toast(err.response?.data?.error || 'Assignment failed', 'error');
    } finally { setAssigning(false); }
  }

  // Selection helpers
  const allPageIds = leads.map(l => l._id);
  const allSelected = allPageIds.length > 0 && allPageIds.every(id => selected.has(id));
  const someSelected = allPageIds.some(id => selected.has(id)) && !allSelected;

  function toggleAll() {
    const next = new Set(selected);
    if (allSelected) { allPageIds.forEach(id => next.delete(id)); }
    else { allPageIds.forEach(id => next.add(id)); }
    setSelected(next);
  }

  function toggleRow(id) {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  }

  async function handleFindPhone(lead) {
    setEnqueueing(e => ({ ...e, [lead._id]: true }));
    try {
      const { data } = await findPhone(lead._id);
      setQueue(data.queue || queue);
      setLeads(ls => ls.map(l => l._id === lead._id ? { ...l, status: 'fetching' } : l));
    } catch { /* silent */ }
    finally { setEnqueueing(e => ({ ...e, [lead._id]: false })); }
  }

  async function handleFindAll() {
    try {
      const { data } = await findPhonesBulk();
      setQueue(data.queue || queue);
      loadLeads();
    } catch { /* silent */ }
  }

  async function handleStatus(lead, newStatus) {
    try {
      const { data } = await updateStatus(lead._id, newStatus);
      setLeads(ls => ls.map(l => l._id === lead._id ? data.data : l));
    } catch { /* silent */ }
  }

  function handleCopy(lead) {
    if (!lead.phone) return;
    navigator.clipboard.writeText(lead.phone);
    setCopied(lead._id);
    setTimeout(() => setCopied(null), 2000);
  }

  async function handleFeedbackSubmit() {
    if (!fbText.trim() || !fbDialog) return;
    setFbSubmitting(true);
    try {
      const { data } = await addFeedback(fbDialog._id, fbText.trim());
      setLeads(ls => ls.map(l => l._id === fbDialog._id ? data.data : l));
      setFbDialog(null); setFbText('');
    } catch { /* silent */ }
    finally { setFbSubmitting(false); }
  }

  const pendingCount = leads.filter(l => l.status === 'pending' || l.status === 'not_found').length;
  const dateLabel = dateFilter ? dateFilter.format('ddd, MMM D YYYY') : 'All dates';
  const colSpan = 10;

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <Box sx={{ px: '24px', pt: '28px', pb: '32px' }}>

        {/* Header */}
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={2} flexWrap="wrap" gap={2}>
          <Box>
            <Typography variant="h5" fontWeight={800}>📞 Leads</Typography>
            <Typography variant="body2" color="text.secondary" mt={0.5}>{total} leads · {dateLabel}</Typography>
          </Box>
          <Stack direction="row" gap={1} flexWrap="wrap">
            <Button variant="outlined" size="small" startIcon={<Refresh />} onClick={() => { loadLeads(); pollQueue(); }}>Refresh</Button>
            {selected.size > 0 && (
              <Button variant="contained" size="small" color="secondary" startIcon={<AssignmentInd />} onClick={openAssignDialog}>
                Assign {selected.size} Lead{selected.size > 1 ? 's' : ''}
              </Button>
            )}
            {pendingCount > 0 && (
              <Button variant="contained" size="small" startIcon={<FindInPage />} onClick={handleFindAll}
                sx={{ background: 'linear-gradient(135deg,#3b82f6,#8b5cf6)', '&:hover': { background: 'linear-gradient(135deg,#2563eb,#7c3aed)' } }}>
                Find All Phones ({pendingCount})
              </Button>
            )}
          </Stack>
        </Stack>

        {/* Queue banner */}
        {(queue.running || queue.queueLength > 0) && (
          <Alert severity="warning" icon={<CircularProgress size={18} color="inherit" />} sx={{ mb: 2 }}
            action={<Typography variant="caption" fontWeight={700} sx={{ mr: 1 }}>{queue.queueLength} remaining · LIVE</Typography>}>
            <strong>Background phone lookup running</strong>
          </Alert>
        )}

        {/* Filters */}
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Stack direction="row" gap={2} flexWrap="wrap" alignItems="center">
            <TextField size="small" placeholder="Search company, number, phone…" value={searchInput}
              onChange={e => setSearchInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (setSearch(searchInput), setPage(0))}
              InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }}
              sx={{ minWidth: 260, flex: 1 }} />
            <DatePicker label="Date" value={dateFilter} onChange={val => setDateFilter(val)}
              slotProps={{ textField: { size: 'small', sx: { width: 170 } }, actionBar: { actions: ['clear', 'today'] } }} />
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel>Status</InputLabel>
              <Select label="Status" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
                <MenuItem value=""><em>All Statuses</em></MenuItem>
                {Object.entries(STATUS_CFG).map(([k, v]) => (
                  <MenuItem key={k} value={k}><Stack direction="row" alignItems="center" gap={1}><span>{v.icon}</span><span>{v.label}</span></Stack></MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button variant="contained" size="small" startIcon={<FilterList />} onClick={() => { setSearch(searchInput); setPage(0); }}>Apply</Button>
            {(searchInput || statusFilter || !dateFilter?.isSame(dayjs(), 'day')) && (
              <Button size="small" color="inherit" onClick={() => { setSearchInput(''); setSearch(''); setStatusFilter(''); setDateFilter(dayjs()); setPage(0); }}>Clear</Button>
            )}
          </Stack>
        </Paper>

        {/* Status chips */}
        <Stack direction="row" gap={1} flexWrap="wrap" mb={2}>
          {Object.entries(STATUS_CFG).map(([k, cfg]) => {
            const count = leads.filter(l => l.status === k).length;
            if (!count) return null;
            return (
              <Chip key={k} label={`${cfg.icon} ${cfg.label} ${count}`} size="small" color={cfg.color}
                variant={statusFilter === k ? 'filled' : 'outlined'}
                onClick={() => { setStatusFilter(statusFilter === k ? '' : k); setPage(0); }}
                sx={{ cursor: 'pointer', fontWeight: 600 }} />
            );
          })}
        </Stack>

        {/* Selection bar */}
        {selected.size > 0 && (
          <Alert severity="info" sx={{ mb: 1.5 }}
            action={
              <Stack direction="row" gap={1}>
                <Button size="small" color="inherit" variant="outlined" startIcon={<AssignmentInd />} onClick={openAssignDialog}>
                  Assign to Sales Rep
                </Button>
                <IconButton size="small" onClick={() => setSelected(new Set())}><Close fontSize="small" /></IconButton>
              </Stack>
            }>
            <strong>{selected.size}</strong> lead{selected.size > 1 ? 's' : ''} selected
          </Alert>
        )}

        {/* Table */}
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          {loading && <LinearProgress />}
          <TableContainer>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" sx={th}>
                    <Checkbox size="small" checked={allSelected} indeterminate={someSelected} onChange={toggleAll} />
                  </TableCell>
                  <TableCell sx={th}>#</TableCell>
                  <TableCell sx={th}>Company</TableCell>
                  <TableCell sx={th}>MC Number</TableCell>
                  <TableCell sx={th}>Phone</TableCell>
                  <TableCell sx={th}>Assigned To</TableCell>
                  <TableCell sx={th}>Status</TableCell>
                  <TableCell sx={th}>Published</TableCell>
                  <TableCell sx={th}>Created</TableCell>
                  <TableCell sx={th} align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {leads.length === 0 && !loading ? (
                  <TableRow>
                    <TableCell colSpan={colSpan} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                      No leads found. Adjust filters or upload a PDF.
                    </TableCell>
                  </TableRow>
                ) : leads.map((lead, idx) => {
                  const cfg        = STATUS_CFG[lead.status] || STATUS_CFG.pending;
                  const isInQueue  = queue.current === String(lead._id) || (queue.queued || []).includes(String(lead._id));
                  const canFind    = lead.status === 'pending' || lead.status === 'not_found';
                  const nextSts    = NEXT_STATUSES[lead.status] || [];
                  const isExpanded = expandedRow === lead._id;
                  const isSelected = selected.has(lead._id);
                  const rowNum     = page * rowsPerPage + idx + 1;
                  const rep        = lead.assignedTo;

                  return (
                    <>
                      <TableRow key={lead._id} hover selected={isSelected}
                        sx={{ bgcolor: lead.status === 'fetching' ? '#fffdf5' : isSelected ? '#f0f7ff' : 'inherit', '&:last-child td': { border: 0 } }}>

                        <TableCell padding="checkbox">
                          <Checkbox size="small" checked={isSelected} onChange={() => toggleRow(lead._id)} />
                        </TableCell>

                        <TableCell sx={{ color: 'text.secondary', fontSize: 12 }}>{rowNum}</TableCell>

                        <TableCell>
                          <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 200 }}>
                            {lead.companyName || '—'}
                          </Typography>
                        </TableCell>

                        <TableCell>
                          <Typography variant="caption" fontFamily="monospace" color="primary.main">{lead.fullNumber}</Typography>
                          {isInQueue && lead.status !== 'fetching' && (
                            <Chip label="In Queue" size="small" color="warning" sx={{ ml: 1, height: 18, fontSize: 10 }} />
                          )}
                        </TableCell>

                        <TableCell>
                          {lead.phone ? (
                            <Stack direction="row" alignItems="center" gap={0.5}>
                              <Typography variant="body2" fontFamily="monospace" fontWeight={600}>{lead.phone}</Typography>
                              <Tooltip title={copied === lead._id ? 'Copied!' : 'Copy'}>
                                <IconButton size="small" onClick={() => handleCopy(lead)}>
                                  {copied === lead._id ? <Check fontSize="small" color="success" /> : <ContentCopy fontSize="small" />}
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          ) : (
                            <Typography variant="caption" color="text.disabled" fontStyle="italic">
                              {lead.status === 'fetching' ? 'Looking up…' : 'No phone yet'}
                            </Typography>
                          )}
                        </TableCell>

                        {/* Assigned To */}
                        <TableCell>
                          {rep && rep.name ? (
                            <Stack direction="row" alignItems="center" gap={0.75}>
                              <Avatar sx={{ width: 22, height: 22, fontSize: 10, fontWeight: 700, bgcolor: ROLE_COLORS[rep.role] || '#64748b' }}>
                                {rep.name.charAt(0).toUpperCase()}
                              </Avatar>
                              <Box>
                                <Typography variant="caption" fontWeight={600} display="block" lineHeight={1.2}>{rep.callingName || rep.name}</Typography>
                                <Typography variant="caption" color="text.disabled" sx={{ fontSize: 10 }}>{rep.role}</Typography>
                              </Box>
                            </Stack>
                          ) : (
                            <Typography variant="caption" color="text.disabled">—</Typography>
                          )}
                        </TableCell>

                        <TableCell>
                          <Chip label={`${cfg.icon} ${cfg.label}`} size="small" color={cfg.color} variant="outlined" sx={{ fontWeight: 600, fontSize: 11 }} />
                        </TableCell>

                        <TableCell>
                          <Typography variant="caption" color="text.secondary">{lead.publishedDate || '—'}</Typography>
                        </TableCell>

                        <TableCell>
                          <Typography variant="caption" color="text.secondary">
                            {lead.createdAt ? new Date(lead.createdAt).toLocaleDateString() : '—'}
                          </Typography>
                        </TableCell>

                        <TableCell align="center">
                          <Stack direction="row" gap={0.5} justifyContent="center" flexWrap="wrap">
                            {canFind && !isInQueue && (
                              <Tooltip title="Find phone">
                                <span>
                                  <IconButton size="small" color="info" disabled={enqueueing[lead._id]} onClick={() => handleFindPhone(lead)}>
                                    {enqueueing[lead._id] ? <CircularProgress size={16} /> : <Phone fontSize="small" />}
                                  </IconButton>
                                </span>
                              </Tooltip>
                            )}
                            {nextSts.map(ns => {
                              const nc = STATUS_CFG[ns];
                              return (
                                <Tooltip key={ns} title={`Mark as ${nc.label}`}>
                                  <Chip label={`${nc.icon} ${nc.label}`} size="small" color={nc.color} variant="outlined"
                                    onClick={() => handleStatus(lead, ns)} sx={{ cursor: 'pointer', fontSize: 10, height: 22 }} />
                                </Tooltip>
                              );
                            })}
                            {['called', 'feedback_done', 'no_answer'].includes(lead.status) && (
                              <Tooltip title="Add feedback">
                                <IconButton size="small" color="secondary" onClick={() => { setFbDialog(lead); setFbText(''); }}>
                                  <Send fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {lead.feedbacks?.length > 0 && (
                              <Tooltip title={isExpanded ? 'Hide' : `${lead.feedbacks.length} feedback(s)`}>
                                <IconButton size="small" onClick={() => setExpandedRow(isExpanded ? null : lead._id)}>
                                  {isExpanded ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
                                </IconButton>
                              </Tooltip>
                            )}
                          </Stack>
                        </TableCell>
                      </TableRow>

                      {/* Feedback expand row */}
                      {isExpanded && lead.feedbacks?.length > 0 && (
                        <TableRow key={`${lead._id}-fb`}>
                          <TableCell colSpan={colSpan} sx={{ py: 0, bgcolor: '#f8fafc' }}>
                            <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                              <Box sx={{ p: 2 }}>
                                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
                                  Feedback History
                                </Typography>
                                <Stack gap={1} mt={1}>
                                  {lead.feedbacks.map((fb, i) => (
                                    <Paper key={fb._id || i} variant="outlined" sx={{ p: 1.5, borderRadius: 1.5 }}>
                                      <Typography variant="body2">{fb.note}</Typography>
                                      <Typography variant="caption" color="text.secondary">{fb.addedBy} · {new Date(fb.calledAt).toLocaleString()}</Typography>
                                    </Paper>
                                  ))}
                                </Stack>
                              </Box>
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      )}
                    </>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <Divider />
          <TablePagination component="div" count={total} page={page}
            onPageChange={(_, p) => setPage(p)} rowsPerPage={rowsPerPage}
            onRowsPerPageChange={e => { setRowsPerPage(+e.target.value); setPage(0); }}
            rowsPerPageOptions={ROWS_OPTIONS} labelRowsPerPage="Rows:" showFirstButton showLastButton />
        </Paper>

        {/* Assign Dialog */}
        <Dialog open={assignOpen} onClose={() => !assigning && setAssignOpen(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogTitle>
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Stack direction="row" alignItems="center" gap={1.5}>
                <Avatar sx={{ background: 'linear-gradient(135deg,#3b82f6,#8b5cf6)', width: 36, height: 36 }}>
                  <AssignmentInd sx={{ fontSize: 18 }} />
                </Avatar>
                <Box>
                  <Typography variant="h6" fontWeight={700}>Assign Leads</Typography>
                  <Typography variant="caption" color="text.secondary">Assigning {selected.size} lead{selected.size > 1 ? 's' : ''}</Typography>
                </Box>
              </Stack>
              <IconButton size="small" onClick={() => setAssignOpen(false)} disabled={assigning}><Close /></IconButton>
            </Stack>
          </DialogTitle>
          <Divider />
          <DialogContent sx={{ pt: 2.5 }}>
            <FormControl fullWidth>
              <InputLabel>Select Sales Rep</InputLabel>
              <Select label="Select Sales Rep" value={assignRepId} onChange={e => setAssignRepId(e.target.value)}>
                {salesReps.length === 0 && <MenuItem disabled>No active sales reps found</MenuItem>}
                {salesReps.map(rep => (
                  <MenuItem key={rep._id} value={rep._id}>
                    <Stack direction="row" alignItems="center" gap={1.5}>
                      <Avatar sx={{ width: 28, height: 28, fontSize: 11, fontWeight: 700, bgcolor: ROLE_COLORS[rep.role] || '#64748b' }}>
                        {rep.name?.charAt(0)?.toUpperCase() || '?'}
                      </Avatar>
                      <Box>
                        <Typography variant="body2" fontWeight={600}>{rep.name}</Typography>
                        <Typography variant="caption" color="text.secondary">"{rep.callingName}" · {rep.role}</Typography>
                      </Box>
                    </Stack>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </DialogContent>
          <Divider />
          <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
            <Button onClick={() => setAssignOpen(false)} disabled={assigning} color="inherit" variant="outlined">Cancel</Button>
            <Button variant="contained" disabled={!assignRepId || assigning} onClick={handleAssign}
              startIcon={assigning ? <CircularProgress size={16} color="inherit" /> : <AssignmentInd />}
              sx={{ background: 'linear-gradient(135deg,#3b82f6,#8b5cf6)', fontWeight: 700, '&:hover': { background: 'linear-gradient(135deg,#2563eb,#7c3aed)' } }}>
              {assigning ? 'Assigning…' : 'Assign'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Feedback Dialog */}
        <Dialog open={!!fbDialog} onClose={() => setFbDialog(null)} maxWidth="sm" fullWidth>
          <DialogTitle><Stack direction="row" alignItems="center" gap={1}><Send color="secondary" />Add Feedback</Stack></DialogTitle>
          <DialogContent>
            {fbDialog && (
              <Box mb={2}>
                <Typography variant="body2" fontWeight={600}>{fbDialog.companyName}</Typography>
                <Typography variant="caption" color="text.secondary" fontFamily="monospace">{fbDialog.fullNumber}</Typography>
                {fbDialog.phone && <Typography variant="body2" color="primary" fontFamily="monospace" mt={0.5}>📱 {fbDialog.phone}</Typography>}
              </Box>
            )}
            <TextField autoFocus multiline rows={4} fullWidth label="Feedback / Notes"
              placeholder="Enter call outcome, notes, next steps…" value={fbText} onChange={e => setFbText(e.target.value)} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setFbDialog(null)} color="inherit">Cancel</Button>
            <Button variant="contained" color="secondary" disabled={fbSubmitting || !fbText.trim()} onClick={handleFeedbackSubmit}
              startIcon={fbSubmitting ? <CircularProgress size={16} color="inherit" /> : <Send />}>
              {fbSubmitting ? 'Saving…' : 'Save Feedback'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Snackbar */}
        <Snackbar open={snack.open} autoHideDuration={3500} onClose={() => setSnack(s => ({ ...s, open: false }))} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
          <Alert severity={snack.severity} variant="filled" onClose={() => setSnack(s => ({ ...s, open: false }))} sx={{ borderRadius: 2 }}>{snack.msg}</Alert>
        </Snackbar>

      </Box>
    </LocalizationProvider>
  );
}

const th = { fontWeight: 700, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, bgcolor: 'grey.50', whiteSpace: 'nowrap' };
