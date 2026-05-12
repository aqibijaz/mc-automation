import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Box, Typography, Stepper, Step, StepLabel, Button, Chip,
  Stack, Paper, IconButton, TextField, Alert, CircularProgress,
  Divider, Tooltip,
} from '@mui/material';
import {
  Close, CheckCircle, ArrowBack, ArrowForward, Save,
  Phone, LocalShipping, ContentCopy, Check, Person,
} from '@mui/icons-material';
import { createCarrierCall, updateCarrierCall } from '../api';

// ── Constants ─────────────────────────────────────────────────────────────────
const TRUCK_TYPES = [
  { id: 'box_truck',    label: 'Box Truck',    icon: '📦', accepted: true,  rate: '$1.40–$2/mile · $3,000–$5,000/week' },
  { id: 'dry_van',      label: 'Dry Van',      icon: '🚛', accepted: true,  rate: '$1.90–$3/mile · $5,000–$8,000/week' },
  { id: 'reefer',       label: 'Reefer',       icon: '❄️', accepted: true,  rate: '$2–$4/mile · $6,000–$8,000/week' },
  { id: 'flatbed',      label: 'Flatbed',      icon: '🏗️', accepted: true,  rate: '$2–$3/mile · $5,000–$7,000/week' },
  { id: 'hotshot',      label: 'HotShot',      icon: '🔥', accepted: true,  rate: '$2–$3/mile · $5,000–$7,000/week' },
  { id: 'power_only',   label: 'Power Only',   icon: '⚡', accepted: true,  rate: '$2–$3/mile · $5,000–$7,000/week' },
  { id: 'cargo_van',    label: 'Cargo Van',    icon: '🚐', accepted: false, rate: null },
  { id: 'sprinter_van', label: 'Sprinter Van', icon: '🚌', accepted: false, rate: null },
];

const REGIONS = [
  { id: 'western',  label: 'Western',  icon: '🌅' },
  { id: 'mountain', label: 'Mountain', icon: '⛰️' },
  { id: 'central',  label: 'Central',  icon: '🌾' },
  { id: 'eastern',  label: 'Eastern',  icon: '🏙️' },
];

const STATUS_COLORS = {
  pending:        { color: 'default',  label: 'Pending' },
  no_answer:      { color: '#9e9e9e',  label: 'No Answer' },
  call_back:      { color: '#1976d2',  label: 'Call Back' },
  not_interested: { color: '#d32f2f',  label: 'Not Interested' },
  qualified:      { color: '#2e7d32',  label: 'Qualified' },
  follow_up:      { color: '#e65100',  label: 'Follow Up' },
  disqualified:   { color: '#b71c1c',  label: 'Disqualified' },
};

const STEPS = ['Truck Type', 'Equipment', 'Operations', 'Outcome'];

// ── Toggle Chip helper ────────────────────────────────────────────────────────
function ToggleChip({ label, selected, onClick, color = 'primary', disabled = false, sx = {} }) {
  return (
    <Chip
      label={label}
      onClick={disabled ? undefined : onClick}
      variant={selected ? 'filled' : 'outlined'}
      color={selected ? color : 'default'}
      disabled={disabled}
      sx={{
        cursor: disabled ? 'default' : 'pointer',
        fontWeight: selected ? 700 : 500,
        fontSize: 13,
        height: 36,
        px: 0.5,
        transition: 'all 0.15s',
        ...sx,
      }}
    />
  );
}

// ── YesNo helper ─────────────────────────────────────────────────────────────
function YesNo({ value, onChange, label }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" fontWeight={600} display="block" mb={0.5}>
        {label}
      </Typography>
      <Stack direction="row" gap={1}>
        <ToggleChip label="YES" selected={value === true}  onClick={() => onChange(true)}  color="success" />
        <ToggleChip label="NO"  selected={value === false} onClick={() => onChange(false)} color="error" />
      </Stack>
    </Box>
  );
}

// ── Question Row ──────────────────────────────────────────────────────────────
function QRow({ label, children }) {
  return (
    <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap"
      sx={{ py: 1.2, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Typography variant="body2" fontWeight={600} sx={{ minWidth: 200, flex: '0 0 auto' }}>
        {label}
      </Typography>
      <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
        {children}
      </Stack>
    </Stack>
  );
}


// ── Step 1: Truck Type ────────────────────────────────────────────────────────
function Step1TruckType({ data, onChange }) {
  const selected = data.truckType;
  const info = TRUCK_TYPES.find(t => t.id === selected);

  return (
    <Box>
      <Typography variant="h6" fontWeight={700} mb={0.5}>What truck do you have?</Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Select the carrier's truck type to continue
      </Typography>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1.5, mb: 2 }}>
        {TRUCK_TYPES.map(t => {
          const isSelected = selected === t.id;
          return (
            <Paper
              key={t.id}
              variant="outlined"
              onClick={() => onChange('truckType', t.id)}
              sx={{
                p: 2, textAlign: 'center', cursor: 'pointer', position: 'relative',
                borderRadius: 2, transition: 'all 0.15s',
                borderColor: isSelected ? (t.accepted ? 'primary.main' : 'error.main') : 'divider',
                bgcolor: isSelected ? (t.accepted ? '#eff6ff' : '#fff5f5') : 'background.paper',
                boxShadow: isSelected ? '0 0 0 2px' + (t.accepted ? '#3b82f6' : '#dc2626') : 'none',
                '&:hover': { borderColor: t.accepted ? 'primary.main' : 'error.main', bgcolor: t.accepted ? '#f0f7ff' : '#fff5f5' },
                opacity: !t.accepted && !isSelected ? 0.7 : 1,
              }}
            >
              {!t.accepted && (
                <Chip label="NO" size="small" color="error"
                  sx={{ position: 'absolute', top: 6, right: 6, fontSize: 10, height: 18, fontWeight: 800 }} />
              )}
              <Typography fontSize={28} mb={0.5}>{t.icon}</Typography>
              <Typography variant="caption" fontWeight={700} display="block" color={isSelected ? (t.accepted ? 'primary.main' : 'error.main') : 'text.primary'}>
                {t.label}
              </Typography>
            </Paper>
          );
        })}
      </Box>

      {info && info.accepted && info.rate && (
        <Alert severity="info" icon={<LocalShipping />}
          sx={{ borderRadius: 2, '& .MuiAlert-message': { fontWeight: 600 } }}>
          <strong>{info.label}:</strong> {info.rate}
        </Alert>
      )}

      {info && !info.accepted && (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          <strong>{info.label}</strong> is not accepted — this carrier does not qualify.
        </Alert>
      )}
    </Box>
  );
}


// ── Step 2: Equipment ─────────────────────────────────────────────────────────
function Step2Equipment({ data, onChange }) {
  const eq = data.equipment || {};
  const tt = data.truckType;

  function setEq(field, val) {
    onChange('equipment', { ...eq, [field]: val });
  }

  // Disqualification check for hotshot
  const hotshotNoCDL = tt === 'hotshot' && eq.hasCDL === false;
  const hotshotShort = tt === 'hotshot' && eq.truckLength && ['30ft'].includes(eq.truckLength);
  const showHotshotWarning = hotshotNoCDL && hotshotShort;

  return (
    <Box>
      <Typography variant="h6" fontWeight={700} mb={0.5}>Equipment Qualification</Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Verify the carrier's equipment meets requirements
      </Typography>

      {/* BOX TRUCK */}
      {tt === 'box_truck' && (
        <Stack gap={0}>
          <QRow label="Min 26ft length?">
            {['26ft', '28ft', 'Other'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.truckLength === v} onClick={() => setEq('truckLength', v)} />
            ))}
          </QRow>
          <QRow label="Has Liftgate?">
            <ToggleChip label="YES" selected={eq.hasLiftgate === true}  onClick={() => setEq('hasLiftgate', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasLiftgate === false} onClick={() => setEq('hasLiftgate', false)} color="error" />
          </QRow>
          <QRow label="Has Pallet Jack?">
            <ToggleChip label="YES" selected={eq.hasPalletJack === true}  onClick={() => setEq('hasPalletJack', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasPalletJack === false} onClick={() => setEq('hasPalletJack', false)} color="error" />
          </QRow>
          <QRow label="Scale 10k lbs?">
            {['10k', 'Other'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.scaleCapacity === v} onClick={() => setEq('scaleCapacity', v)} />
            ))}
          </QRow>
        </Stack>
      )}

      {/* DRY VAN */}
      {tt === 'dry_van' && (
        <Stack gap={0}>
          <QRow label="48ft or 53ft?">
            {['48ft', '53ft'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.trailerLength === v} onClick={() => setEq('trailerLength', v)} />
            ))}
          </QRow>
          <QRow label="Swing door available?">
            <ToggleChip label="YES" selected={eq.hasSwingDoor === true}  onClick={() => setEq('hasSwingDoor', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasSwingDoor === false} onClick={() => setEq('hasSwingDoor', false)} color="error" />
          </QRow>
          <QRow label="Scale 45k lbs?">
            {['45k', 'Other'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.scaleCapacity === v} onClick={() => setEq('scaleCapacity', v)} />
            ))}
          </QRow>
          <QRow label="Has E-tracks and Straps?">
            <ToggleChip label="YES" selected={eq.hasEtracks === true}  onClick={() => { setEq('hasEtracks', true);  setEq('hasStraps', true); }}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasEtracks === false} onClick={() => { setEq('hasEtracks', false); setEq('hasStraps', false); }} color="error" />
          </QRow>
        </Stack>
      )}

      {/* REEFER */}
      {tt === 'reefer' && (
        <Stack gap={0}>
          <QRow label="48ft or 53ft?">
            {['48ft', '53ft'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.trailerLength === v} onClick={() => setEq('trailerLength', v)} />
            ))}
          </QRow>
          <QRow label="Scale 45k lbs?">
            {['45k', 'Other'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.scaleCapacity === v} onClick={() => setEq('scaleCapacity', v)} />
            ))}
          </QRow>
          <QRow label="Can maintain negative temp?">
            <ToggleChip label="YES" selected={eq.canMaintainNegTemp === true}  onClick={() => setEq('canMaintainNegTemp', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.canMaintainNegTemp === false} onClick={() => setEq('canMaintainNegTemp', false)} color="error" />
          </QRow>
          <QRow label="Reefer breakdown coverage?">
            <ToggleChip label="YES" selected={eq.hasReeferBreakdown === true}  onClick={() => setEq('hasReeferBreakdown', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasReeferBreakdown === false} onClick={() => setEq('hasReeferBreakdown', false)} color="error" />
          </QRow>
          <QRow label="$100k motor cargo insurance?">
            <ToggleChip label="YES" selected={eq.hasMotorCargo100k === true}  onClick={() => setEq('hasMotorCargo100k', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasMotorCargo100k === false} onClick={() => setEq('hasMotorCargo100k', false)} color="error" />
          </QRow>
        </Stack>
      )}

      {/* FLATBED */}
      {tt === 'flatbed' && (
        <Stack gap={0}>
          <QRow label="48ft or 53ft?">
            {['48ft', '53ft'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.trailerLength === v} onClick={() => setEq('trailerLength', v)} />
            ))}
          </QRow>
          <QRow label="Scale 45k lbs?">
            {['45k', 'Other'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.scaleCapacity === v} onClick={() => setEq('scaleCapacity', v)} />
            ))}
          </QRow>
          <QRow label="Ramps available?">
            <ToggleChip label="YES" selected={eq.hasRamps === true}  onClick={() => setEq('hasRamps', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasRamps === false} onClick={() => setEq('hasRamps', false)} color="error" />
          </QRow>
          {eq.hasRamps === true && (
            <QRow label="Normal or Mega ramps?">
              {['normal', 'mega'].map(v => (
                <ToggleChip key={v} label={v.charAt(0).toUpperCase() + v.slice(1)} selected={eq.rampType === v} onClick={() => setEq('rampType', v)} />
              ))}
            </QRow>
          )}
          <QRow label="Has Chains, Binders, Straps, Tarps, PPE?">
            <ToggleChip label="YES" selected={eq.hasChains === true}  onClick={() => { setEq('hasChains', true); setEq('hasBinders', true); setEq('hasStraps', true); setEq('hasTarps', true); setEq('hasPPE', true); }} color="success" />
            <ToggleChip label="NO"  selected={eq.hasChains === false} onClick={() => { setEq('hasChains', false); setEq('hasBinders', false); setEq('hasStraps', false); setEq('hasTarps', false); setEq('hasPPE', false); }} color="error" />
          </QRow>
        </Stack>
      )}

      {/* HOTSHOT */}
      {tt === 'hotshot' && (
        <Stack gap={0}>
          <QRow label="Min 30ft–40ft?">
            {['30ft', '35ft', '40ft'].map(v => (
              <ToggleChip key={v} label={v} selected={eq.truckLength === v} onClick={() => setEq('truckLength', v)} />
            ))}
          </QRow>
          <QRow label="CDL Driver?">
            <ToggleChip label="YES" selected={eq.hasCDL === true}  onClick={() => setEq('hasCDL', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasCDL === false} onClick={() => setEq('hasCDL', false)} color="error" />
          </QRow>
          {showHotshotWarning && (
            <Alert severity="warning" sx={{ my: 1, borderRadius: 2 }}>
              ⚠️ No CDL + under 35ft — <strong>no work available</strong> for this carrier.
            </Alert>
          )}
          <QRow label="Scale 10k+ lbs?">
            <ToggleChip label="YES (10k+)" selected={eq.scaleCapacity === '10k+'} onClick={() => setEq('scaleCapacity', '10k+')} color="success" />
            <ToggleChip label="NO (under 10k)" selected={eq.scaleCapacity === 'under10k'} onClick={() => setEq('scaleCapacity', 'under10k')} color="error" />
          </QRow>
          <QRow label="Ramps available?">
            <ToggleChip label="YES" selected={eq.hasRamps === true}  onClick={() => setEq('hasRamps', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasRamps === false} onClick={() => setEq('hasRamps', false)} color="error" />
          </QRow>
          <QRow label="Has Chains, Binders, Straps, Tarps, PPE?">
            <ToggleChip label="YES" selected={eq.hasChains === true}  onClick={() => { setEq('hasChains', true); setEq('hasBinders', true); setEq('hasStraps', true); setEq('hasTarps', true); setEq('hasPPE', true); }} color="success" />
            <ToggleChip label="NO"  selected={eq.hasChains === false} onClick={() => { setEq('hasChains', false); setEq('hasBinders', false); setEq('hasStraps', false); setEq('hasTarps', false); setEq('hasPPE', false); }} color="error" />
          </QRow>
        </Stack>
      )}

      {/* POWER ONLY */}
      {tt === 'power_only' && (
        <Stack gap={0}>
          <QRow label="Trailer Interchange Insurance?">
            <ToggleChip label="YES" selected={eq.hasTrailerInterchange === true}  onClick={() => setEq('hasTrailerInterchange', true)}  color="success" />
            <ToggleChip label="NO"  selected={eq.hasTrailerInterchange === false} onClick={() => setEq('hasTrailerInterchange', false)} color="error" />
          </QRow>
          {eq.hasTrailerInterchange === true && (
            <QRow label="Min $40k coverage?">
              <ToggleChip label="YES ($40k+)" selected={eq.trailerInterchangeAmt === '40k+'} onClick={() => setEq('trailerInterchangeAmt', '40k+')} color="success" />
              <ToggleChip label="NO (under $40k)" selected={eq.trailerInterchangeAmt === 'under40k'} onClick={() => setEq('trailerInterchangeAmt', 'under40k')} color="error" />
            </QRow>
          )}
        </Stack>
      )}

      {!tt && (
        <Alert severity="warning" sx={{ borderRadius: 2 }}>
          Please go back and select a truck type first.
        </Alert>
      )}
    </Box>
  );
}


// ── Step 3: Operations ────────────────────────────────────────────────────────
function Step3Operations({ data, onChange }) {
  const ops = data.operations || {};

  function setOps(field, val) {
    onChange('operations', { ...ops, [field]: val });
  }

  function toggleRegion(regionId) {
    const current = ops.preferredRegions || [];
    const next = current.includes(regionId)
      ? current.filter(r => r !== regionId)
      : [...current, regionId];
    setOps('preferredRegions', next);
  }

  return (
    <Box>
      <Typography variant="h6" fontWeight={700} mb={0.5}>Operations and Regions</Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Understand how and where the carrier operates
      </Typography>

      <Stack gap={0}>
        <QRow label="Started hauling yet?">
          <ToggleChip label="YES" selected={ops.hasStartedHauling === true}  onClick={() => setOps('hasStartedHauling', true)}  color="success" />
          <ToggleChip label="NO"  selected={ops.hasStartedHauling === false} onClick={() => setOps('hasStartedHauling', false)} color="warning" />
        </QRow>

        <QRow label="Drive type?">
          <ToggleChip label="🗺️ Regional" selected={ops.driveType === 'regional'} onClick={() => setOps('driveType', 'regional')} />
          <ToggleChip label="🌎 OTR"      selected={ops.driveType === 'otr'}      onClick={() => setOps('driveType', 'otr')} />
          {ops.driveType === 'regional' && (
            <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
              ~$3,000–$5,000/wk
            </Typography>
          )}
          {ops.driveType === 'otr' && (
            <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
              ~$5,000–$8,000/wk
            </Typography>
          )}
        </QRow>

        <QRow label="Preferred regions?">
          <Stack direction="row" gap={1} flexWrap="wrap">
            {REGIONS.map(r => (
              <ToggleChip
                key={r.id}
                label={`${r.icon} ${r.label}`}
                selected={(ops.preferredRegions || []).includes(r.id)}
                onClick={() => toggleRegion(r.id)}
              />
            ))}
          </Stack>
        </QRow>

        <Box sx={{ py: 1.5 }}>
          <Typography variant="body2" fontWeight={600} mb={1}>
            When / where for first load? <Typography component="span" variant="caption" color="text.secondary">(optional)</Typography>
          </Typography>
          <Stack direction="row" gap={2} flexWrap="wrap">
            <TextField
              size="small"
              placeholder="Location (e.g. Dallas, TX)"
              value={ops.firstLoadLocation || ''}
              onChange={e => setOps('firstLoadLocation', e.target.value)}
              sx={{ flex: 1, minWidth: 200 }}
            />
            <TextField
              size="small"
              placeholder="Date (e.g. Monday, ASAP)"
              value={ops.firstLoadDate || ''}
              onChange={e => setOps('firstLoadDate', e.target.value)}
              sx={{ flex: 1, minWidth: 160 }}
            />
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
}


// ── Step 4: Outcome ───────────────────────────────────────────────────────────
function Step4Outcome({ data, onChange }) {
  const outcome = data.outcome || {};
  const status  = data.status || 'pending';

  function setOutcome(field, val) {
    onChange('outcome', { ...outcome, [field]: val });
  }

  const OUTCOME_OPTIONS = [
    { id: 'qualified',      icon: '✅', label: 'Interested — Agreed to Dispatch', color: '#2e7d32', bg: '#f0fdf4', border: '#86efac' },
    { id: 'call_back',      icon: '📞', label: 'Call Back Later',                 color: '#1565c0', bg: '#eff6ff', border: '#93c5fd' },
    { id: 'follow_up',      icon: '🔄', label: 'Follow Up Needed',                color: '#e65100', bg: '#fff7ed', border: '#fdba74' },
    { id: 'not_interested', icon: '🚫', label: 'Not Interested',                  color: '#c62828', bg: '#fff5f5', border: '#fca5a5' },
    { id: 'no_answer',      icon: '📵', label: 'No Answer',                       color: '#616161', bg: '#f5f5f5', border: '#d4d4d4' },
    { id: 'disqualified',   icon: '❌', label: 'Disqualified',                    color: '#7f1d1d', bg: '#fef2f2', border: '#fca5a5' },
  ];

  return (
    <Box>
      <Typography variant="h6" fontWeight={700} mb={0.5}>Call Outcome</Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Record the result of this call
      </Typography>

      {/* Primary outcome cards */}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5, mb: 2 }}>
        {OUTCOME_OPTIONS.map(opt => {
          const isSelected = status === opt.id;
          return (
            <Paper
              key={opt.id}
              variant="outlined"
              onClick={() => {
                onChange('status', opt.id);
                if (opt.id === 'qualified') {
                  setOutcome('interested', true);
                  setOutcome('agreedToDispatch', true);
                  onChange('outcome', { ...outcome, interested: true, agreedToDispatch: true, marketRateShared: true });
                }
              }}
              sx={{
                p: 2, textAlign: 'center', cursor: 'pointer',
                borderRadius: 2, transition: 'all 0.15s',
                borderColor: isSelected ? opt.color : 'divider',
                bgcolor: isSelected ? opt.bg : 'background.paper',
                boxShadow: isSelected ? `0 0 0 2px ${opt.color}` : 'none',
                '&:hover': { borderColor: opt.color, bgcolor: opt.bg },
              }}
            >
              <Typography fontSize={24} mb={0.5}>{opt.icon}</Typography>
              <Typography variant="caption" fontWeight={700} display="block"
                color={isSelected ? opt.color : 'text.primary'} sx={{ lineHeight: 1.3 }}>
                {opt.label}
              </Typography>
            </Paper>
          );
        })}
      </Box>

      {/* Call back date picker */}
      {status === 'call_back' && (
        <Box mb={2}>
          <Typography variant="body2" fontWeight={600} mb={1}>Call back date & time:</Typography>
          {/* Quick presets */}
          <Stack direction="row" gap={1} mb={1} flexWrap="wrap">
            {[
              { label: '15 min', mins: 15 },
              { label: '30 min', mins: 30 },
              { label: '1 hour', mins: 60 },
              { label: '2 hours', mins: 120 },
              { label: 'Tomorrow 9am', mins: null, fn: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; } },
            ].map(preset => {
              const getVal = () => {
                const d = preset.fn ? preset.fn() : new Date(Date.now() + preset.mins * 60000);
                return d.toISOString().slice(0, 16);
              };
              const isActive = data.callBackDate && data.callBackDate === getVal();
              return (
                <Chip
                  key={preset.label}
                  label={preset.label}
                  size="small"
                  variant={isActive ? 'filled' : 'outlined'}
                  color={isActive ? 'primary' : 'default'}
                  onClick={() => onChange('callBackDate', getVal())}
                  sx={{ cursor: 'pointer', fontWeight: 600, fontSize: 12 }}
                />
              );
            })}
          </Stack>
          <TextField
            type="datetime-local"
            size="small"
            value={data.callBackDate
              ? new Date(data.callBackDate).toISOString().slice(0, 16)
              : ''}
            onChange={e => onChange('callBackDate', e.target.value || null)}
            InputLabelProps={{ shrink: true }}
            sx={{ width: 240 }}
          />
        </Box>
      )}

      {/* Follow up date picker */}
      {status === 'follow_up' && (
        <Box mb={2}>
          <Typography variant="body2" fontWeight={600} mb={1}>Follow up date & time:</Typography>
          {/* Quick presets */}
          <Stack direction="row" gap={1} mb={1} flexWrap="wrap">
            {[
              { label: '15 min', mins: 15 },
              { label: '30 min', mins: 30 },
              { label: '1 hour', mins: 60 },
              { label: '2 hours', mins: 120 },
              { label: 'Tomorrow 9am', mins: null, fn: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; } },
            ].map(preset => {
              const getVal = () => {
                const d = preset.fn ? preset.fn() : new Date(Date.now() + preset.mins * 60000);
                return d.toISOString().slice(0, 16);
              };
              const isActive = data.followUpDate && data.followUpDate === getVal();
              return (
                <Chip
                  key={preset.label}
                  label={preset.label}
                  size="small"
                  variant={isActive ? 'filled' : 'outlined'}
                  color={isActive ? 'primary' : 'default'}
                  onClick={() => onChange('followUpDate', getVal())}
                  sx={{ cursor: 'pointer', fontWeight: 600, fontSize: 12 }}
                />
              );
            })}
          </Stack>
          <TextField
            type="datetime-local"
            size="small"
            value={data.followUpDate
              ? new Date(data.followUpDate).toISOString().slice(0, 16)
              : ''}
            onChange={e => onChange('followUpDate', e.target.value || null)}
            InputLabelProps={{ shrink: true }}
            sx={{ width: 240 }}
          />
        </Box>
      )}

      <Divider sx={{ my: 2 }} />

      {/* Additional toggles */}
      <Stack gap={1.5}>
        <QRow label="Needs Setup Help? (insurance, factoring, ELD)">
          <ToggleChip label="YES" selected={outcome.needsSetup === true}  onClick={() => setOutcome('needsSetup', true)}  color="warning" />
          <ToggleChip label="NO"  selected={outcome.needsSetup === false} onClick={() => setOutcome('needsSetup', false)} color="default" />
        </QRow>
        <QRow label="Market rates shared?">
          <ToggleChip label="YES" selected={outcome.marketRateShared === true}  onClick={() => setOutcome('marketRateShared', true)}  color="success" />
          <ToggleChip label="NO"  selected={outcome.marketRateShared === false} onClick={() => setOutcome('marketRateShared', false)} color="default" />
        </QRow>
      </Stack>

      <Divider sx={{ my: 2 }} />

      {/* Notes */}
      <Box>
        <Typography variant="body2" fontWeight={600} mb={1}>Notes (optional):</Typography>
        <TextField
          multiline rows={3} fullWidth size="small"
          placeholder="Any additional notes about this call..."
          value={data.notes || ''}
          onChange={e => onChange('notes', e.target.value)}
        />
      </Box>

      {/* Script reminder */}
      <Paper variant="outlined" sx={{ mt: 2, p: 2, bgcolor: '#f8fafc', borderRadius: 2 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={700} display="block" mb={0.5}>
          📋 SCRIPT REMINDER
        </Typography>
        <Typography variant="body2" color="text.secondary" fontStyle="italic">
          "Hey, this is Jackson. How are you doing? I saw your MC just got set up — congratulations! Have you started hauling yet? What sort of truck do you have?"
        </Typography>
      </Paper>
    </Box>
  );
}


// ── Status Chip ───────────────────────────────────────────────────────────────
export function CallStatusChip({ status, size = 'small' }) {
  const cfg = STATUS_COLORS[status] || STATUS_COLORS.pending;
  if (cfg.color === 'default') {
    return <Chip label={cfg.label} size={size} variant="outlined" sx={{ fontWeight: 600, fontSize: 11 }} />;
  }
  return (
    <Chip
      label={cfg.label}
      size={size}
      sx={{
        fontWeight: 700,
        fontSize: 11,
        bgcolor: cfg.color + '18',
        color: cfg.color,
        border: `1px solid ${cfg.color}40`,
      }}
    />
  );
}

// ── Main Modal ────────────────────────────────────────────────────────────────
export default function CarrierCallModal({ open, onClose, certificate, existingCall, onSaved }) {
  const [activeStep, setActiveStep] = useState(0);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState('');
  const [copied, setCopied]         = useState(false);

  // Form state — mirrors CarrierCall schema
  const [formData, setFormData] = useState({
    status:      'pending',
    truckType:   null,
    equipment:   {},
    operations:  { preferredRegions: [] },
    outcome:     { marketRateShared: false },
    notes:       '',
    callBackDate: null,
    followUpDate: null,
  });

  // Populate from existingCall when modal opens
  useEffect(() => {
    if (open) {
      if (existingCall) {
        setFormData({
          status:       existingCall.status       || 'pending',
          truckType:    existingCall.truckType     || null,
          equipment:    existingCall.equipment     || {},
          operations:   existingCall.operations    || { preferredRegions: [] },
          outcome:      existingCall.outcome       || { marketRateShared: false },
          notes:        existingCall.notes         || '',
          callBackDate: existingCall.callBackDate  || null,
          followUpDate: existingCall.followUpDate  || null,
        });
        // Jump to step 4 if already has a terminal status
        if (['qualified', 'not_interested', 'disqualified', 'no_answer'].includes(existingCall.status)) {
          setActiveStep(3);
        } else if (existingCall.truckType) {
          setActiveStep(existingCall.operations?.driveType ? 3 : existingCall.equipment ? 2 : 1);
        } else {
          setActiveStep(0);
        }
      } else {
        setFormData({
          status:      'pending',
          truckType:   null,
          equipment:   {},
          operations:  { preferredRegions: [] },
          outcome:     { marketRateShared: false },
          notes:       '',
          callBackDate: null,
          followUpDate: null,
        });
        setActiveStep(0);
      }
      setError('');
    }
  }, [open, existingCall]);

  function handleChange(field, value) {
    setFormData(prev => ({ ...prev, [field]: value }));
  }

  // Disqualification check
  const isDisqualified =
    (formData.truckType === 'cargo_van' || formData.truckType === 'sprinter_van') ||
    (formData.truckType === 'hotshot' &&
      formData.equipment?.hasCDL === false &&
      ['30ft'].includes(formData.equipment?.truckLength));

  async function handleSave(closeAfter = true) {
    if (!certificate) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        certificateId: certificate._id,
        mcNumber:      certificate.number || certificate.mcNumber || '',
        companyName:   certificate.legalName || certificate.companyName || certificate.title || '',
        phone:         certificate.phone || '',
        ...formData,
        calledAt:      existingCall?.calledAt || new Date().toISOString(),
      };

      let result;
      if (existingCall?._id) {
        result = await updateCarrierCall(existingCall._id, payload);
      } else {
        result = await createCarrierCall(payload);
      }

      onSaved?.(result.data.data);
      if (closeAfter) onClose();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const canGoNext = () => {
    if (activeStep === 0) return !!formData.truckType;
    return true;
  };

  const stepCompleted = (step) => {
    if (step === 0) return !!formData.truckType;
    if (step === 1) return !!formData.truckType;
    if (step === 2) return !!(formData.operations?.driveType);
    if (step === 3) return !!(formData.status && formData.status !== 'pending');
    return false;
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth
      PaperProps={{ sx: { borderRadius: 3, maxHeight: '92vh' } }}>

      {/* Header */}
      <DialogTitle sx={{ pb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1}>
          <Stack direction="row" alignItems="flex-start" gap={1.5}>
            <Phone color="primary" sx={{ mt: 0.3 }} />
            <Box>
              <Typography variant="h6" fontWeight={800} lineHeight={1.2}>
                {existingCall ? 'Edit Call Record' : 'New Carrier Call'}
              </Typography>

              {certificate && (
                <Stack gap={0.4} mt={0.5}>
                  {/* Company name + MC */}
                  <Typography variant="body2" fontWeight={600} color="text.primary">
                    {certificate.legalName || certificate.title || certificate.number}
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      MC {certificate.number}
                    </Typography>
                  </Typography>

                  {/* Officer name */}
                  {certificate.officer1 && (
                    <Stack direction="row" alignItems="center" gap={0.5}>
                      <Person sx={{ fontSize: 13, color: 'text.disabled' }} />
                      <Typography variant="caption" color="text.secondary">
                        {certificate.officer1}
                      </Typography>
                    </Stack>
                  )}

                  {/* Phone with copy button */}
                  {(certificate.phone || certificate.cellPhone) && (
                    <Stack direction="row" alignItems="center" gap={0.5}>
                      <Phone sx={{ fontSize: 13, color: 'success.main' }} />
                      <Typography variant="caption" fontFamily="monospace" fontWeight={700} color="success.dark">
                        {certificate.phone || certificate.cellPhone}
                      </Typography>
                      <Tooltip title={copied ? 'Copied!' : 'Copy phone'} placement="right">
                        <IconButton
                          size="small"
                          sx={{ p: 0.3 }}
                          onClick={() => {
                            navigator.clipboard.writeText(certificate.phone || certificate.cellPhone);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2000);
                          }}
                        >
                          {copied
                            ? <Check sx={{ fontSize: 14, color: 'success.main' }} />
                            : <ContentCopy sx={{ fontSize: 14, color: 'text.disabled' }} />}
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  )}
                </Stack>
              )}
            </Box>
          </Stack>

          <Stack direction="row" alignItems="center" gap={1} flexShrink={0}>
            {formData.status && formData.status !== 'pending' && (
              <CallStatusChip status={formData.status} />
            )}
            <IconButton onClick={onClose} size="small"><Close /></IconButton>
          </Stack>
        </Stack>

        {/* Stepper */}
        <Stepper activeStep={activeStep} sx={{ mt: 2 }} alternativeLabel>
          {STEPS.map((label, i) => (
            <Step key={label} completed={stepCompleted(i)}>
              <StepLabel
                onClick={() => i < activeStep && setActiveStep(i)}
                sx={{ cursor: i < activeStep ? 'pointer' : 'default' }}
              >
                <Typography variant="caption" fontWeight={activeStep === i ? 700 : 500}>
                  {label}
                </Typography>
              </StepLabel>
            </Step>
          ))}
        </Stepper>
      </DialogTitle>

      {/* Content */}
      <DialogContent sx={{ py: 3, overflowY: 'auto' }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {isDisqualified && activeStep > 0 && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
            ❌ This carrier is <strong>disqualified</strong> — {formData.truckType === 'cargo_van' || formData.truckType === 'sprinter_van' ? 'Cargo Van / Sprinter Van not accepted' : 'HotShot without CDL under 35ft has no available work'}.
          </Alert>
        )}

        {activeStep === 0 && <Step1TruckType data={formData} onChange={handleChange} />}
        {activeStep === 1 && <Step2Equipment data={formData} onChange={handleChange} />}
        {activeStep === 2 && <Step3Operations data={formData} onChange={handleChange} />}
        {activeStep === 3 && <Step4Outcome data={formData} onChange={handleChange} />}
      </DialogContent>

      {/* Actions */}
      <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid', borderColor: 'divider', gap: 1 }}>
        <Button
          variant="outlined" color="inherit"
          startIcon={<Save />}
          onClick={() => handleSave(true)}
          disabled={saving}
          sx={{ mr: 'auto' }}
        >
          {saving ? <CircularProgress size={16} sx={{ mr: 1 }} /> : null}
          Save & Close
        </Button>

        {activeStep > 0 && (
          <Button variant="outlined" startIcon={<ArrowBack />} onClick={() => setActiveStep(s => s - 1)}>
            Back
          </Button>
        )}

        {activeStep < STEPS.length - 1 ? (
          <Button
            variant="contained"
            endIcon={<ArrowForward />}
            onClick={() => {
              if (isDisqualified && activeStep === 0) {
                handleChange('status', 'disqualified');
                setActiveStep(3);
              } else {
                setActiveStep(s => s + 1);
              }
            }}
            disabled={!canGoNext()}
          >
            Next
          </Button>
        ) : (
          <Button
            variant="contained"
            color="success"
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <CheckCircle />}
            onClick={() => handleSave(true)}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save Call'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
