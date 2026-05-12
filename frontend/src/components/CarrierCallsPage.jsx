import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, Button, IconButton, TextField,
  InputAdornment, Stack, Chip, Divider, Alert, Snackbar, CircularProgress,
  Select, MenuItem, FormControl, InputLabel, LinearProgress,
} from '@mui/material';
import { Search, Refresh, Phone, FilterList, Close } from '@mui/icons-material';
import { getCarrierCalls } from '../api';
import CarrierCallModal, { CallStatusChip } from './CarrierCallModal';

const TRUCK_LABELS = {
  box_truck:    '📦 Box Truck',
  dry_van:      '🚛 Dry Van',
  reefer:       '❄️ Reefer',
  flatbed:      '🏗️ Flatbed',
  hotshot:      '🔥 HotShot',
  power_only:   '⚡ Power Only',
  cargo_van:    '🚐 Cargo Van',
  sprinter_van: '🚌 Sprinter Van',
};

const REGION_LABELS = {
  western:  '🌅 Western',
  mountain: '⛰️ Mountain',
  central:  '🌾 Central',
  eastern:  '🏙️ Eastern',
};

const STATUS_OPTIONS = [
  { value: '',               label: 'All Statuses' },
  { value: 'pending',        label: 'Pending' },
  { value: 'qualified',      label: 'Qualified' },
  { value: 'call_back',      label: 'Call Back' },
  { value: 'follow_up',      label: 'Follow Up' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'no_answer',      label: 'No Answer' },
  { value: 'disqualified',   label: 'Disqualified' },
];

const TRUCK_OPTIONS = [
  { value: '',             label: 'All Trucks' },
  { value: 'box_truck',    label: '📦 Box Truck' },
  { value: 'dry_van',      label: '🚛 Dry Van' },
  { value: 'reefer',       label: '❄️ Reefer' },
  { value: 'flatbed',      label: '🏗️ Flatbed' },
  { value: 'hotshot',      label: '🔥 HotShot' },
  { value: 'power_only',   label: '⚡ Power Only' },
];

const th = {
  fontWeight: 700, fontSize: 11, textTransform: 'uppercase',
  letterSpacing: 0.8, bgcolor: 'grey.50', color: 'text.secondary',
};

function StatCard({ label, value, color = 'text.primary', bg = 'background.paper' }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, flex: 1, minWidth: 120, bgcolor: bg }}>
      <Typography variant="h4" fontWeight={800} color={color}>{value ?? 0}</Typography>
      <Typography variant="caption" color="text.secondary" fontWeight={600}>{label}</Typography>
    </Paper>
  );
}

export default function CarrierCallsPage() {
  const [calls,       setCalls]       = useState([]);
  const [total,       setTotal]       = useState(0);
  const [stats,       setStats]       = useState({});
  const [loading,     setLoading]     = useState(false);
  const [page,        setPage]        = useState(0);
  const [limit,       setLimit]       = useState(25);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [search,      setSearch]      = useState('');
  const [statusFilter,setStatusFilter]= useState('');
  const [truckFilter, setTruckFilter] = useState('');

  // Modal
  const [modal,       setModal]       = useState(null); // { certificate, existingCall }

  const [snack, setSnack] = useState({ open: false, msg: '', severity: 'success' });
  const toast = (msg, severity = 'success') => setSnack({ open: true, msg, severity });

  const fetchCalls = useCallback(async (overrides = {}) => {
    setLoading(true);
    try {
      const params = {
        page:      (overrides.page  ?? page) + 1,
        limit:     overrides.limit  ?? limit,
        search:    overrides.search ?? search,
        status:    overrides.status ?? statusFilter,
        truckType: overrides.truck  ?? truckFilter,
      };
      const { data } = await getCarrierCalls(params);
      setCalls(data.calls || []);
      setTotal(data.total || 0);
      setStats(data.stats || {});
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to load calls', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, truckFilter]);

  useEffect(() => { fetchCalls(); }, [page, limit]); // eslint-disable-line

  function applyFilters() {
    setPage(0);
    fetchCalls({ page: 0, search: searchInput, status: statusFilter, truck: truckFilter });
  }

  function clearFilters() {
    setSearchInput(''); setSearch(''); setStatusFilter(''); setTruckFilter('');
    setPage(0);
    fetchCalls({ page: 0, search: '', status: '', truck: '' });
  }

  function handleSaved(updatedCall) {
    toast('Call record saved');
    fetchCalls();
    setModal(null);
  }

  function openModal(call) {
    // Build a minimal certificate object from the call record
    const cert = {
      _id:       call.certificateId,
      number:    call.mcNumber,
      legalName: call.companyName,
      phone:     call.phone,
    };
    setModal({ certificate: cert, existingCall: call });
  }

  const totalCalls = total;
  const qualified  = stats.qualified      || 0;
  const callBack   = stats.call_back      || 0;
  const notInt     = stats.not_interested || 0;
  const noAnswer   = stats.no_answer      || 0;

  return (
    <Box sx={{ px: '24px', pt: '28px', pb: '32px' }}>

      {/* Header */}
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={3} flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h5" fontWeight={800}>📋 Carrier Calls</Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Track and manage all carrier qualification calls
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<Refresh />} onClick={() => fetchCalls()} disabled={loading}>
          Refresh
        </Button>
      </Stack>

      {/* Stats */}
      <Stack direction="row" gap={2} mb={3} flexWrap="wrap">
        <StatCard label="Total Calls"    value={totalCalls} />
        <StatCard label="Qualified"      value={qualified}  color="#2e7d32" bg="#f0fdf4" />
        <StatCard label="Call Back"      value={callBack}   color="#1565c0" bg="#eff6ff" />
        <StatCard label="Not Interested" value={notInt}     color="#c62828" bg="#fff5f5" />
        <StatCard label="No Answer"      value={noAnswer}   color="#616161" bg="#f5f5f5" />
      </Stack>

      {/* Filters */}
      <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
        <Stack direction="row" gap={2} flexWrap="wrap" alignItems="center">
          <TextField
            size="small" placeholder="Search company, MC, phone…" value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && applyFilters()}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }}
            sx={{ minWidth: 240, flex: 1 }}
          />
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>Status</InputLabel>
            <Select value={statusFilter} label="Status" onChange={e => setStatusFilter(e.target.value)}>
              {STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>Truck Type</InputLabel>
            <Select value={truckFilter} label="Truck Type" onChange={e => setTruckFilter(e.target.value)}>
              {TRUCK_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </Select>
          </FormControl>
          <Button variant="contained" size="small" startIcon={<FilterList />} onClick={applyFilters}>Apply</Button>
          {(searchInput || statusFilter || truckFilter) && (
            <Button size="small" color="inherit" startIcon={<Close />} onClick={clearFilters}>Clear</Button>
          )}
        </Stack>
      </Paper>

      {/* Table */}
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center"
          px={2} py={1.5} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
          <Stack direction="row" alignItems="center" gap={1.5}>
            <Typography variant="subtitle1" fontWeight={700}>Call Records</Typography>
            <Chip label={total} size="small" sx={{ fontWeight: 700, bgcolor: 'grey.100' }} />
          </Stack>
          <IconButton size="small" onClick={() => fetchCalls()}><Refresh /></IconButton>
        </Stack>

        {loading && <LinearProgress />}

        <TableContainer>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell sx={th}>#</TableCell>
                <TableCell sx={th}>Company</TableCell>
                <TableCell sx={th}>MC#</TableCell>
                <TableCell sx={th}>Phone</TableCell>
                <TableCell sx={th}>Truck Type</TableCell>
                <TableCell sx={th}>Regions</TableCell>
                <TableCell sx={th}>Status</TableCell>
                <TableCell sx={th}>Called At</TableCell>
                <TableCell sx={th} align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {calls.length === 0 && !loading ? (
                <TableRow>
                  <TableCell colSpan={9} align="center" sx={{ py: 8 }}>
                    <Stack alignItems="center" gap={1}>
                      <Phone sx={{ fontSize: 48, color: 'text.disabled' }} />
                      <Typography color="text.secondary">No call records yet. Click a carrier in the Upload page to start calling.</Typography>
                    </Stack>
                  </TableCell>
                </TableRow>
              ) : calls.map((call, i) => {
                const rowNum  = page * limit + i + 1;
                const regions = (call.operations?.preferredRegions || []).map(r => REGION_LABELS[r] || r);
                return (
                  <TableRow key={call._id} hover
                    onClick={() => openModal(call)}
                    sx={{ cursor: 'pointer', '&:last-child td': { border: 0 } }}>
                    <TableCell sx={{ color: 'text.disabled', fontSize: 12, width: 36 }}>{rowNum}</TableCell>
                    <TableCell sx={{ minWidth: 160 }}>
                      <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 200 }}>
                        {call.companyName || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" fontFamily="monospace" color="primary.main" fontWeight={700}>
                        {call.mcNumber}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {call.phone ? (
                        <Stack direction="row" alignItems="center" gap={0.5}>
                          <Phone sx={{ fontSize: 12, color: 'success.main' }} />
                          <Typography variant="caption" fontFamily="monospace">{call.phone}</Typography>
                        </Stack>
                      ) : <Typography variant="caption" color="text.disabled">—</Typography>}
                    </TableCell>
                    <TableCell>
                      {call.truckType
                        ? <Typography variant="caption" fontWeight={600}>{TRUCK_LABELS[call.truckType] || call.truckType}</Typography>
                        : <Typography variant="caption" color="text.disabled">—</Typography>}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 160 }}>
                      <Stack direction="row" gap={0.5} flexWrap="wrap">
                        {regions.length > 0
                          ? regions.map(r => <Chip key={r} label={r} size="small" sx={{ fontSize: 10, height: 20 }} />)
                          : <Typography variant="caption" color="text.disabled">—</Typography>}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <CallStatusChip status={call.status} />
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {call.calledAt ? new Date(call.calledAt).toLocaleDateString() : '—'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Button size="small" variant="outlined" startIcon={<Phone />}
                        onClick={e => { e.stopPropagation(); openModal(call); }}
                        sx={{ fontSize: 11 }}>
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>

        <Divider />
        <TablePagination
          component="div" count={total} page={page}
          onPageChange={(_, p) => setPage(p)} rowsPerPage={limit}
          onRowsPerPageChange={e => { setLimit(+e.target.value); setPage(0); }}
          rowsPerPageOptions={[10, 25, 50, 100]} showFirstButton showLastButton labelRowsPerPage="Rows:"
        />
      </Paper>

      {/* Modal */}
      {modal && (
        <CarrierCallModal
          open={!!modal}
          onClose={() => setModal(null)}
          certificate={modal.certificate}
          existingCall={modal.existingCall}
          onSaved={handleSaved}
        />
      )}

      <Snackbar open={snack.open} autoHideDuration={4000} onClose={() => setSnack(s => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
        <Alert severity={snack.severity} variant="filled" onClose={() => setSnack(s => ({ ...s, open: false }))} sx={{ borderRadius: 2 }}>
          {snack.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
}
