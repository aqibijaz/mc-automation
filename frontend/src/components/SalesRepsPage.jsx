import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TablePagination, TextField, MenuItem, Select,
  FormControl, InputLabel, InputAdornment, Chip, IconButton, Button,
  Tooltip, Stack, Dialog, DialogTitle, DialogContent, DialogActions,
  CircularProgress, LinearProgress, Avatar, Divider, Alert, Snackbar,
  ToggleButton, ToggleButtonGroup, Badge,
} from '@mui/material';
import {
  Search, Add, Edit, Delete, PersonOff, PersonAdd,
  FilterList, Close, People, Badge as BadgeIcon,
  Phone as PhoneIcon, Email, Refresh,
} from '@mui/icons-material';
import { getSalesReps, createSalesRep, updateSalesRep, toggleSalesRep, deleteSalesRep } from '../api';

// ── Role config ───────────────────────────────────────────────────────────────
const ROLE_CFG = {
  salesman:   { label: 'Salesman',   color: 'primary',   bg: '#eff6ff', text: '#1d4ed8', avatar: '#3b82f6' },
  dispatcher: { label: 'Dispatcher', color: 'secondary', bg: '#f5f3ff', text: '#6d28d9', avatar: '#8b5cf6' },
};

const EMPTY_FORM = { name: '', callingName: '', role: 'salesman', email: '', phone: '' };

const ROWS_OPTIONS = [5, 10, 25, 50];

export default function SalesRepsPage() {
  // ── Data ────────────────────────────────────────────────────────────────────
  const [reps,    setReps]    = useState([]);
  const [total,   setTotal]   = useState(0);
  const [loading, setLoading] = useState(false);

  // ── Pagination ──────────────────────────────────────────────────────────────
  const [page,    setPage]    = useState(0);
  const [rowsPP,  setRowsPP]  = useState(10);

  // ── Filters ─────────────────────────────────────────────────────────────────
  const [searchInput, setSearchInput] = useState('');
  const [search,      setSearch]      = useState('');
  const [roleFilter,  setRoleFilter]  = useState('');
  const [activeFilter,setActiveFilter]= useState('');   // '' | 'true' | 'false'

  // ── Create / Edit dialog ────────────────────────────────────────────────────
  const [dialog,      setDialog]      = useState(null); // null | 'create' | repObject
  const [form,        setForm]        = useState(EMPTY_FORM);
  const [formErrors,  setFormErrors]  = useState({});
  const [saving,      setSaving]      = useState(false);

  // ── Delete confirm ──────────────────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting,     setDeleting]     = useState(false);

  // ── Snackbar ─────────────────────────────────────────────────────────────────
  const [snack, setSnack] = useState({ open: false, msg: '', severity: 'success' });
  const toast = (msg, severity = 'success') => setSnack({ open: true, msg, severity });

  // ── Load ────────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await getSalesReps({
        page: page + 1, limit: rowsPP,
        search, role: roleFilter, active: activeFilter,
      });
      setReps(data.reps || []);
      setTotal(data.total || 0);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [page, rowsPP, search, roleFilter, activeFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(0); }, [search, roleFilter, activeFilter]);

  // ── Form helpers ─────────────────────────────────────────────────────────────
  function openCreate() {
    setForm(EMPTY_FORM);
    setFormErrors({});
    setDialog('create');
  }

  function openEdit(rep) {
    setForm({ name: rep.name, callingName: rep.callingName, role: rep.role, email: rep.email || '', phone: rep.phone || '' });
    setFormErrors({});
    setDialog(rep);
  }

  function validate() {
    const errs = {};
    if (!form.name.trim())        errs.name        = 'Full name is required';
    if (!form.callingName.trim()) errs.callingName  = 'Calling name is required';
    if (!form.role)               errs.role         = 'Role is required';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true);
    try {
      if (dialog === 'create') {
        await createSalesRep(form);
        toast(`${form.name} created successfully`);
      } else {
        await updateSalesRep(dialog._id, form);
        toast(`${form.name} updated successfully`);
      }
      setDialog(null);
      load();
    } catch (err) {
      toast(err.response?.data?.error || 'Save failed', 'error');
    } finally { setSaving(false); }
  }

  async function handleToggle(rep) {
    try {
      await toggleSalesRep(rep._id);
      toast(`${rep.name} ${rep.isActive ? 'deactivated' : 'activated'}`);
      load();
    } catch { toast('Failed to update status', 'error'); }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSalesRep(deleteTarget._id);
      toast(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
      load();
    } catch { toast('Delete failed', 'error'); }
    finally { setDeleting(false); }
  }

  // ── Avatar initials ──────────────────────────────────────────────────────────
  function initials(name) {
    return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  }

  const isEditing = dialog && dialog !== 'create';

  return (
    <Box sx={{ px: '24px', pt: '28px', pb: '32px' }}>

      {/* ── Page header ── */}
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={3} flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h5" fontWeight={800} color="text.primary" gutterBottom={false}>
            Sales Representatives
          </Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Manage your sales team — salesmen and dispatchers
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={openCreate}
          sx={{
            background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
            fontWeight: 700,
            px: 2.5,
            '&:hover': { background: 'linear-gradient(135deg, #2563eb, #7c3aed)' },
          }}
        >
          Add Sales Rep
        </Button>
      </Stack>

      {/* ── Stats cards ── */}
      <Stack direction="row" gap={2} mb={3} flexWrap="wrap">
        {[
          { label: 'Total Reps',   value: total,                                  color: '#3b82f6', bg: '#eff6ff' },
          { label: 'Salesmen',     value: reps.filter(r => r.role === 'salesman').length,   color: '#2563eb', bg: '#dbeafe' },
          { label: 'Dispatchers',  value: reps.filter(r => r.role === 'dispatcher').length, color: '#7c3aed', bg: '#ede9fe' },
          { label: 'Active',       value: reps.filter(r => r.isActive).length,    color: '#16a34a', bg: '#dcfce7' },
        ].map(stat => (
          <Paper
            key={stat.label}
            variant="outlined"
            sx={{
              px: 2.5, py: 2, borderRadius: 2, minWidth: 140, flex: 1,
              borderColor: stat.color + '33',
              background: stat.bg,
            }}
          >
            <Typography variant="h4" fontWeight={800} color={stat.color}>{stat.value}</Typography>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>{stat.label}</Typography>
          </Paper>
        ))}
      </Stack>

      {/* ── Filters ── */}
      <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
        <Stack direction="row" gap={2} flexWrap="wrap" alignItems="center">

          {/* Search */}
          <TextField
            size="small"
            placeholder="Search name, calling name, email…"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && setSearch(searchInput)}
            InputProps={{
              startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>,
            }}
            sx={{ minWidth: 260, flex: 1 }}
          />

          {/* Role filter */}
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Role</InputLabel>
            <Select label="Role" value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
              <MenuItem value=""><em>All Roles</em></MenuItem>
              <MenuItem value="salesman">Salesman</MenuItem>
              <MenuItem value="dispatcher">Dispatcher</MenuItem>
            </Select>
          </FormControl>

          {/* Active filter */}
          <ToggleButtonGroup
            size="small"
            exclusive
            value={activeFilter}
            onChange={(_, v) => setActiveFilter(v ?? '')}
            sx={{ height: 40 }}
          >
            <ToggleButton value="">All</ToggleButton>
            <ToggleButton value="true">Active</ToggleButton>
            <ToggleButton value="false">Inactive</ToggleButton>
          </ToggleButtonGroup>

          <Button variant="contained" size="small" startIcon={<FilterList />}
            onClick={() => setSearch(searchInput)}>
            Search
          </Button>

          <Tooltip title="Refresh">
            <IconButton size="small" onClick={load}><Refresh /></IconButton>
          </Tooltip>

          {(searchInput || roleFilter || activeFilter) && (
            <Button size="small" color="inherit" startIcon={<Close />}
              onClick={() => { setSearchInput(''); setSearch(''); setRoleFilter(''); setActiveFilter(''); }}>
              Clear
            </Button>
          )}
        </Stack>
      </Paper>

      {/* ── Table ── */}
      <Paper
        variant="outlined"
        sx={{ borderRadius: 2, overflow: 'hidden', boxShadow: '0 1px 8px rgba(0,0,0,0.06)' }}
      >
        {loading && <LinearProgress />}

        <TableContainer>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                {['#', 'Representative', 'Calling Name', 'Role', 'Contact', 'Status', 'Created', 'Actions'].map(h => (
                  <TableCell key={h} sx={thStyle}>{h}</TableCell>
                ))}
              </TableRow>
            </TableHead>

            <TableBody>
              {reps.length === 0 && !loading ? (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 8 }}>
                    <Stack alignItems="center" gap={1}>
                      <People sx={{ fontSize: 48, color: 'text.disabled' }} />
                      <Typography color="text.secondary">
                        No sales reps found. Click <strong>Add Sales Rep</strong> to get started.
                      </Typography>
                    </Stack>
                  </TableCell>
                </TableRow>
              ) : (
                reps.map((rep, idx) => {
                  const roleCfg = ROLE_CFG[rep.role] || ROLE_CFG.salesman;
                  const rowNum  = page * rowsPP + idx + 1;
                  return (
                    <TableRow
                      key={rep._id}
                      hover
                      sx={{
                        opacity: rep.isActive ? 1 : 0.55,
                        '&:last-child td': { border: 0 },
                        transition: 'opacity 0.2s',
                      }}
                    >
                      {/* # */}
                      <TableCell sx={{ color: 'text.disabled', fontSize: 12, width: 40 }}>
                        {rowNum}
                      </TableCell>

                      {/* Representative */}
                      <TableCell>
                        <Stack direction="row" alignItems="center" gap={1.5}>
                          <Avatar
                            sx={{
                              width: 36, height: 36, fontSize: 13, fontWeight: 700,
                              background: `linear-gradient(135deg, ${roleCfg.avatar}, ${roleCfg.avatar}cc)`,
                            }}
                          >
                            {initials(rep.name)}
                          </Avatar>
                          <Box>
                            <Typography variant="body2" fontWeight={600} lineHeight={1.3}>
                              {rep.name}
                            </Typography>
                            {rep.email && (
                              <Typography variant="caption" color="text.secondary">
                                {rep.email}
                              </Typography>
                            )}
                          </Box>
                        </Stack>
                      </TableCell>

                      {/* Calling Name */}
                      <TableCell>
                        <Stack direction="row" alignItems="center" gap={0.5}>
                          <BadgeIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
                          <Typography variant="body2" fontStyle="italic" color="text.secondary">
                            "{rep.callingName}"
                          </Typography>
                        </Stack>
                      </TableCell>

                      {/* Role */}
                      <TableCell>
                        <Chip
                          label={roleCfg.label}
                          size="small"
                          sx={{
                            background: roleCfg.bg,
                            color: roleCfg.text,
                            fontWeight: 700,
                            fontSize: 11,
                            border: `1px solid ${roleCfg.text}33`,
                          }}
                        />
                      </TableCell>

                      {/* Contact */}
                      <TableCell>
                        <Stack gap={0.3}>
                          {rep.phone && (
                            <Stack direction="row" alignItems="center" gap={0.5}>
                              <PhoneIcon sx={{ fontSize: 12, color: 'text.disabled' }} />
                              <Typography variant="caption" fontFamily="monospace">{rep.phone}</Typography>
                            </Stack>
                          )}
                          {rep.email && (
                            <Stack direction="row" alignItems="center" gap={0.5}>
                              <Email sx={{ fontSize: 12, color: 'text.disabled' }} />
                              <Typography variant="caption">{rep.email}</Typography>
                            </Stack>
                          )}
                          {!rep.phone && !rep.email && (
                            <Typography variant="caption" color="text.disabled">—</Typography>
                          )}
                        </Stack>
                      </TableCell>

                      {/* Status */}
                      <TableCell>
                        <Chip
                          label={rep.isActive ? 'Active' : 'Inactive'}
                          size="small"
                          color={rep.isActive ? 'success' : 'default'}
                          variant={rep.isActive ? 'filled' : 'outlined'}
                          sx={{ fontWeight: 600, fontSize: 11 }}
                        />
                      </TableCell>

                      {/* Created */}
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(rep.createdAt).toLocaleDateString('en-US', {
                            month: 'short', day: 'numeric', year: 'numeric',
                          })}
                        </Typography>
                      </TableCell>

                      {/* Actions */}
                      <TableCell align="right">
                        <Stack direction="row" gap={0.5} justifyContent="flex-end">
                          <Tooltip title="Edit">
                            <IconButton size="small" color="primary" onClick={() => openEdit(rep)}>
                              <Edit fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title={rep.isActive ? 'Deactivate' : 'Activate'}>
                            <IconButton
                              size="small"
                              color={rep.isActive ? 'warning' : 'success'}
                              onClick={() => handleToggle(rep)}
                            >
                              {rep.isActive ? <PersonOff fontSize="small" /> : <PersonAdd fontSize="small" />}
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete">
                            <IconButton size="small" color="error" onClick={() => setDeleteTarget(rep)}>
                              <Delete fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <Divider />
        <TablePagination
          component="div"
          count={total}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={rowsPP}
          onRowsPerPageChange={e => { setRowsPP(+e.target.value); setPage(0); }}
          rowsPerPageOptions={ROWS_OPTIONS}
          showFirstButton
          showLastButton
          labelRowsPerPage="Rows:"
        />
      </Paper>

      {/* ── Create / Edit Dialog ── */}
      <Dialog
        open={!!dialog}
        onClose={() => !saving && setDialog(null)}
        maxWidth="sm"
        fullWidth
        PaperProps={{ sx: { borderRadius: 3 } }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <Stack direction="row" alignItems="center" gap={1.5}>
              <Avatar sx={{ background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)', width: 36, height: 36 }}>
                {isEditing ? <Edit sx={{ fontSize: 18 }} /> : <Add sx={{ fontSize: 18 }} />}
              </Avatar>
              <Box>
                <Typography variant="h6" fontWeight={700}>
                  {isEditing ? 'Edit Sales Rep' : 'Add Sales Rep'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {isEditing ? `Editing: ${dialog.name}` : 'Create a new team member'}
                </Typography>
              </Box>
            </Stack>
            <IconButton size="small" onClick={() => setDialog(null)} disabled={saving}>
              <Close />
            </IconButton>
          </Stack>
        </DialogTitle>

        <Divider />

        <DialogContent sx={{ pt: 2.5 }}>
          <Stack gap={2.5}>

            {/* Full Name */}
            <TextField
              label="Full Name"
              placeholder="e.g. John Smith"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              error={!!formErrors.name}
              helperText={formErrors.name}
              fullWidth
              required
              autoFocus
            />

            {/* Calling Name */}
            <TextField
              label="Calling Name"
              placeholder="Name used when calling customers"
              value={form.callingName}
              onChange={e => setForm(f => ({ ...f, callingName: e.target.value }))}
              error={!!formErrors.callingName}
              helperText={formErrors.callingName || 'The name this person uses when calling leads'}
              fullWidth
              required
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <BadgeIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
              }}
            />

            {/* Role */}
            <FormControl fullWidth required error={!!formErrors.role}>
              <InputLabel>Role</InputLabel>
              <Select
                label="Role"
                value={form.role}
                onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
              >
                <MenuItem value="salesman">
                  <Stack direction="row" alignItems="center" gap={1}>
                    <Chip label="Salesman" size="small" sx={{ background: '#dbeafe', color: '#1d4ed8', fontWeight: 700 }} />
                    <Typography variant="caption" color="text.secondary">Handles outbound sales calls</Typography>
                  </Stack>
                </MenuItem>
                <MenuItem value="dispatcher">
                  <Stack direction="row" alignItems="center" gap={1}>
                    <Chip label="Dispatcher" size="small" sx={{ background: '#ede9fe', color: '#6d28d9', fontWeight: 700 }} />
                    <Typography variant="caption" color="text.secondary">Manages dispatch operations</Typography>
                  </Stack>
                </MenuItem>
              </Select>
              {formErrors.role && (
                <Typography variant="caption" color="error" sx={{ mt: 0.5, ml: 1.5 }}>{formErrors.role}</Typography>
              )}
            </FormControl>

            <Divider>
              <Typography variant="caption" color="text.secondary">Optional Contact Info</Typography>
            </Divider>

            {/* Email */}
            <TextField
              label="Email Address"
              type="email"
              placeholder="john@company.com"
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              fullWidth
              InputProps={{
                startAdornment: <InputAdornment position="start"><Email fontSize="small" color="action" /></InputAdornment>,
              }}
            />

            {/* Phone */}
            <TextField
              label="Phone Number"
              placeholder="+1 (555) 000-0000"
              value={form.phone}
              onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
              fullWidth
              InputProps={{
                startAdornment: <InputAdornment position="start"><PhoneIcon fontSize="small" color="action" /></InputAdornment>,
              }}
            />
          </Stack>
        </DialogContent>

        <Divider />
        <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
          <Button onClick={() => setDialog(null)} disabled={saving} color="inherit" variant="outlined">
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : (isEditing ? <Edit /> : <Add />)}
            sx={{
              background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
              fontWeight: 700,
              px: 3,
              '&:hover': { background: 'linear-gradient(135deg, #2563eb, #7c3aed)' },
            }}
          >
            {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Create Rep'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Delete Confirm Dialog ── */}
      <Dialog
        open={!!deleteTarget}
        onClose={() => !deleting && setDeleteTarget(null)}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { borderRadius: 3 } }}
      >
        <DialogTitle>
          <Stack direction="row" alignItems="center" gap={1.5}>
            <Avatar sx={{ background: '#fef2f2', width: 36, height: 36 }}>
              <Delete sx={{ color: '#dc2626', fontSize: 20 }} />
            </Avatar>
            <Typography fontWeight={700}>Delete Sales Rep</Typography>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Are you sure you want to delete{' '}
            <strong>{deleteTarget?.name}</strong>?
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting} color="inherit" variant="outlined">
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDelete}
            disabled={deleting}
            startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : <Delete />}
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Snackbar ── */}
      <Snackbar
        open={snack.open}
        autoHideDuration={3500}
        onClose={() => setSnack(s => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          severity={snack.severity}
          variant="filled"
          onClose={() => setSnack(s => ({ ...s, open: false }))}
          sx={{ borderRadius: 2 }}
        >
          {snack.msg}
        </Alert>
      </Snackbar>

    </Box>
  );
}

// ── Table header style ────────────────────────────────────────────────────────
const thStyle = {
  fontWeight: 700,
  fontSize: 11,
  textTransform: 'uppercase',
  letterSpacing: 0.8,
  bgcolor: 'grey.50',
  color: 'text.secondary',
  whiteSpace: 'nowrap',
  py: 1.5,
};
