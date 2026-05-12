import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, TextField, MenuItem, Select,
  FormControl, InputLabel, InputAdornment, Chip, IconButton, Button,
  Tooltip, LinearProgress, Stack, Divider, Avatar, Snackbar, Alert,
} from '@mui/material';
import {
  Search, Refresh, ContentCopy, Check, FilterList, Close,
  AssignmentInd, Phone,
} from '@mui/icons-material';
import { LocalizationProvider, DatePicker } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs from 'dayjs';
import { getAssignedLeads, getSalesReps } from '../api';

const STATUS_CFG = {
  pending:       { label: 'Pending',        color: 'default',   icon: '⏳' },
  fetching:      { label: 'Fetching…',      color: 'warning',   icon: '🔄' },
  ready_to_call: { label: 'Ready to Call',  color: 'success',   icon: '✅' },
  called:        { label: 'Called',         color: 'primary',   icon: '📞' },
  feedback_done: { label: 'Feedback Done',  color: 'secondary', icon: '💬' },
  no_answer:     { label: 'No Answer',      color: 'error',     icon: '📵' },
  not_found:     { label: 'Not Found',      color: 'default',   icon: '❓' },
};

const ROLE_COLORS = { salesman: '#3b82f6', dispatcher: '#8b5cf6' };
const ROWS_OPTIONS = [10, 25, 50, 100];

export default function AssignedLeadsPage() {
  const [leads,        setLeads]        = useState([]);
  const [total,        setTotal]        = useState(0);
  const [loading,      setLoading]      = useState(false);
  const [page,         setPage]         = useState(0);
  const [rowsPerPage,  setRowsPerPage]  = useState(25);

  // Filters
  const [searchInput,  setSearchInput]  = useState('');
  const [search,       setSearch]       = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [repFilter,    setRepFilter]    = useState('');
  const [dateFilter,   setDateFilter]   = useState(null);

  // Sales reps for filter dropdown
  const [salesReps,    setSalesReps]    = useState([]);

  const [copied,       setCopied]       = useState(null);
  const [snack,        setSnack]        = useState({ open: false, msg: '', severity: 'success' });

  // Load sales reps on mount
  useEffect(() => {
    getSalesReps({ limit: 200 }).then(({ data }) => setSalesReps(data.reps || [])).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: page + 1, limit: rowsPerPage, search, status: statusFilter };
      if (repFilter)   params.salesRepId = repFilter;
      if (dateFilter)  params.date = dateFilter.format('YYYY-MM-DD');
      const { data } = await getAssignedLeads(params);
      setLeads(data.leads || []);
      setTotal(data.total || 0);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [page, rowsPerPage, search, statusFilter, repFilter, dateFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(0); }, [search, statusFilter, repFilter, dateFilter]);

  function handleCopy(lead) {
    if (!lead.phone) return;
    navigator.clipboard.writeText(lead.phone);
    setCopied(lead._id);
    setTimeout(() => setCopied(null), 2000);
  }

  function clearFilters() {
    setSearchInput(''); setSearch(''); setStatusFilter(''); setRepFilter(''); setDateFilter(null); setPage(0);
  }

  const hasFilters = searchInput || statusFilter || repFilter || dateFilter;

  // Stats from current page
  const statuses = Object.keys(STATUS_CFG);
  const statusCounts = statuses.reduce((acc, k) => { acc[k] = leads.filter(l => l.status === k).length; return acc; }, {});

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <Box sx={{ px: '24px', pt: '28px', pb: '32px' }}>

        {/* Header */}
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={3} flexWrap="wrap" gap={2}>
          <Box>
            <Typography variant="h5" fontWeight={800}>
              <AssignmentInd sx={{ mr: 1, verticalAlign: 'middle', color: '#8b5cf6' }} />
              Assigned Leads
            </Typography>
            <Typography variant="body2" color="text.secondary" mt={0.5}>
              {total} leads assigned to sales reps
            </Typography>
          </Box>
          <Button variant="outlined" size="small" startIcon={<Refresh />} onClick={load}>Refresh</Button>
        </Stack>

        {/* Stats cards */}
        <Stack direction="row" gap={2} mb={3} flexWrap="wrap">
          {[
            { label: 'Total Assigned', value: total,                                          color: '#8b5cf6', bg: '#f5f3ff' },
            { label: 'Ready to Call',  value: leads.filter(l => l.status === 'ready_to_call').length, color: '#16a34a', bg: '#f0fdf4' },
            { label: 'Called',         value: leads.filter(l => l.status === 'called').length,        color: '#2563eb', bg: '#eff6ff' },
            { label: 'Feedback Done',  value: leads.filter(l => l.status === 'feedback_done').length, color: '#7c3aed', bg: '#ede9fe' },
          ].map(stat => (
            <Paper key={stat.label} variant="outlined" sx={{ px: 2.5, py: 2, borderRadius: 2, minWidth: 140, flex: 1, borderColor: stat.color + '33', background: stat.bg }}>
              <Typography variant="h4" fontWeight={800} color={stat.color}>{stat.value}</Typography>
              <Typography variant="caption" color="text.secondary" fontWeight={600}>{stat.label}</Typography>
            </Paper>
          ))}
        </Stack>

        {/* Filters */}
        <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
          <Stack direction="row" gap={2} flexWrap="wrap" alignItems="center">
            <TextField size="small" placeholder="Search company, number, phone…" value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && (setSearch(searchInput), setPage(0))}
              InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }}
              sx={{ minWidth: 240, flex: 1 }} />

            {/* Sales Rep filter */}
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Sales Rep</InputLabel>
              <Select label="Sales Rep" value={repFilter} onChange={e => setRepFilter(e.target.value)}>
                <MenuItem value=""><em>All Reps</em></MenuItem>
                {salesReps.map(rep => (
                  <MenuItem key={rep._id} value={rep._id}>
                    <Stack direction="row" alignItems="center" gap={1}>
                      <Avatar sx={{ width: 22, height: 22, fontSize: 10, fontWeight: 700, bgcolor: ROLE_COLORS[rep.role] || '#64748b' }}>
                        {rep.name?.charAt(0)?.toUpperCase() || '?'}
                      </Avatar>
                      <Typography variant="body2">{rep.name}</Typography>
                      <Chip label={rep.role} size="small" sx={{ fontSize: 10, height: 18 }} />
                    </Stack>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Status filter */}
            <FormControl size="small" sx={{ minWidth: 170 }}>
              <InputLabel>Status</InputLabel>
              <Select label="Status" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
                <MenuItem value=""><em>All Statuses</em></MenuItem>
                {Object.entries(STATUS_CFG).map(([k, v]) => (
                  <MenuItem key={k} value={k}><Stack direction="row" alignItems="center" gap={1}><span>{v.icon}</span><span>{v.label}</span></Stack></MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Date filter (assigned date) */}
            <DatePicker label="Assigned Date" value={dateFilter} onChange={val => setDateFilter(val)}
              slotProps={{ textField: { size: 'small', sx: { width: 170 } }, actionBar: { actions: ['clear', 'today'] } }} />

            <Button variant="contained" size="small" startIcon={<FilterList />} onClick={() => { setSearch(searchInput); setPage(0); }}>Apply</Button>

            {hasFilters && (
              <Button size="small" color="inherit" startIcon={<Close />} onClick={clearFilters}>Clear</Button>
            )}
          </Stack>
        </Paper>

        {/* Status chips */}
        <Stack direction="row" gap={1} flexWrap="wrap" mb={2}>
          {Object.entries(STATUS_CFG).map(([k, cfg]) => {
            const count = statusCounts[k] || 0;
            if (!count) return null;
            return (
              <Chip key={k} label={`${cfg.icon} ${cfg.label} ${count}`} size="small" color={cfg.color}
                variant={statusFilter === k ? 'filled' : 'outlined'}
                onClick={() => { setStatusFilter(statusFilter === k ? '' : k); setPage(0); }}
                sx={{ cursor: 'pointer', fontWeight: 600 }} />
            );
          })}
        </Stack>

        {/* Table */}
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', boxShadow: '0 1px 8px rgba(0,0,0,0.06)' }}>
          {loading && <LinearProgress />}
          <TableContainer>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  {['#', 'Company', 'MC Number', 'Phone', 'Assigned To', 'Role', 'Status', 'Published', 'Assigned On'].map(h => (
                    <TableCell key={h} sx={thStyle}>{h}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {leads.length === 0 && !loading ? (
                  <TableRow>
                    <TableCell colSpan={9} align="center" sx={{ py: 8 }}>
                      <Stack alignItems="center" gap={1}>
                        <AssignmentInd sx={{ fontSize: 48, color: 'text.disabled' }} />
                        <Typography color="text.secondary">
                          No assigned leads found. Go to <strong>Leads</strong>, select leads, and assign them to a sales rep.
                        </Typography>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ) : leads.map((lead, idx) => {
                  const cfg = STATUS_CFG[lead.status] || STATUS_CFG.pending;
                  const rep = lead.assignedTo;
                  const rowNum = page * rowsPerPage + idx + 1;

                  return (
                    <TableRow key={lead._id} hover sx={{ '&:last-child td': { border: 0 } }}>
                      <TableCell sx={{ color: 'text.disabled', fontSize: 12, width: 40 }}>{rowNum}</TableCell>

                      <TableCell>
                        <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 200 }}>
                          {lead.companyName || '—'}
                        </Typography>
                      </TableCell>

                      <TableCell>
                        <Typography variant="caption" fontFamily="monospace" color="primary.main">{lead.fullNumber}</Typography>
                      </TableCell>

                      <TableCell>
                        {lead.phone ? (
                          <Stack direction="row" alignItems="center" gap={0.5}>
                            <Phone sx={{ fontSize: 13, color: 'success.main' }} />
                            <Typography variant="body2" fontFamily="monospace" fontWeight={600}>{lead.phone}</Typography>
                            <Tooltip title={copied === lead._id ? 'Copied!' : 'Copy'}>
                              <IconButton size="small" onClick={() => handleCopy(lead)}>
                                {copied === lead._id ? <Check fontSize="small" color="success" /> : <ContentCopy fontSize="small" />}
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        ) : (
                          <Typography variant="caption" color="text.disabled" fontStyle="italic">No phone</Typography>
                        )}
                      </TableCell>

                      {/* Assigned To */}
                      <TableCell>
                        {rep && rep.name ? (
                          <Stack direction="row" alignItems="center" gap={1}>
                            <Avatar sx={{ width: 28, height: 28, fontSize: 11, fontWeight: 700, bgcolor: ROLE_COLORS[rep.role] || '#64748b' }}>
                              {rep.name.charAt(0).toUpperCase()}
                            </Avatar>
                            <Box>
                              <Typography variant="body2" fontWeight={600} lineHeight={1.2}>{rep.name}</Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>"{rep.callingName}"</Typography>
                            </Box>
                          </Stack>
                        ) : <Typography variant="caption" color="text.disabled">—</Typography>}
                      </TableCell>

                      {/* Role */}
                      <TableCell>
                        {rep && (
                          <Chip label={rep.role} size="small"
                            sx={{ fontSize: 10, fontWeight: 700, bgcolor: rep.role === 'salesman' ? '#dbeafe' : '#ede9fe', color: rep.role === 'salesman' ? '#1d4ed8' : '#6d28d9' }} />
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
                          {lead.assignedAt ? new Date(lead.assignedAt).toLocaleString() : '—'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <Divider />
          <TablePagination component="div" count={total} page={page}
            onPageChange={(_, p) => setPage(p)} rowsPerPage={rowsPerPage}
            onRowsPerPageChange={e => { setRowsPerPage(+e.target.value); setPage(0); }}
            rowsPerPageOptions={ROWS_OPTIONS} showFirstButton showLastButton labelRowsPerPage="Rows:" />
        </Paper>

        <Snackbar open={snack.open} autoHideDuration={3000} onClose={() => setSnack(s => ({ ...s, open: false }))} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
          <Alert severity={snack.severity} variant="filled" onClose={() => setSnack(s => ({ ...s, open: false }))} sx={{ borderRadius: 2 }}>{snack.msg}</Alert>
        </Snackbar>

      </Box>
    </LocalizationProvider>
  );
}

const thStyle = { fontWeight: 700, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, bgcolor: 'grey.50', color: 'text.secondary', whiteSpace: 'nowrap', py: 1.5 };
