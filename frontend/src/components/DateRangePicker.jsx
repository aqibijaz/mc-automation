/**
 * DateRangePicker
 *
 * A popover date range picker with:
 *  - Preset shortcuts on the left (Today, Yesterday, Last 7 days, etc.)
 *  - Two inline month calendars on the right
 *  - Single trigger button showing the selected range
 */

import { useState, useRef, useEffect } from 'react';
import {
  Box, Button, Paper, Typography, Stack, Divider, IconButton, Popper,
  ClickAwayListener, Fade,
} from '@mui/material';
import {
  CalendarMonth, ChevronLeft, ChevronRight, Close,
} from '@mui/icons-material';
import dayjs from 'dayjs';

// ── Preset shortcuts ──────────────────────────────────────────────────────────
const PRESETS = [
  { label: 'Today',        get: () => [dayjs(), dayjs()] },
  { label: 'Yesterday',    get: () => [dayjs().subtract(1,'day'), dayjs().subtract(1,'day')] },
  { label: 'Last 7 Days',  get: () => [dayjs().subtract(6,'day'), dayjs()] },
  { label: 'Last 14 Days', get: () => [dayjs().subtract(13,'day'), dayjs()] },
  { label: 'Last 30 Days', get: () => [dayjs().subtract(29,'day'), dayjs()] },
  { label: 'This Month',   get: () => [dayjs().startOf('month'), dayjs().endOf('month')] },
  { label: 'Last Month',   get: () => [dayjs().subtract(1,'month').startOf('month'), dayjs().subtract(1,'month').endOf('month')] },
  { label: 'This Year',    get: () => [dayjs().startOf('year'), dayjs()] },
];

const DAYS = ['Su','Mo','Tu','We','Th','Fr','Sa'];

// ── Mini calendar ─────────────────────────────────────────────────────────────
function MiniCalendar({ month, year, startDate, endDate, hoverDate, onDayClick, onDayHover }) {
  const firstDay = dayjs(new Date(year, month, 1));
  const daysInMonth = firstDay.daysInMonth();
  const startWeekday = firstDay.day(); // 0=Sun

  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(dayjs(new Date(year, month, d)));

  function getStyle(day) {
    if (!day) return {};
    const isStart   = startDate && day.isSame(startDate, 'day');
    const isEnd     = endDate   && day.isSame(endDate,   'day');
    const rangeEnd  = endDate || hoverDate;
    const inRange   = startDate && rangeEnd && day.isAfter(startDate, 'day') && day.isBefore(rangeEnd, 'day');
    const isToday   = day.isSame(dayjs(), 'day');

    if (isStart || isEnd) return { bgcolor: '#3b82f6', color: '#fff', borderRadius: isStart && !isEnd ? '50% 0 0 50%' : !isStart && isEnd ? '0 50% 50% 0' : '50%', fontWeight: 700 };
    if (inRange)          return { bgcolor: '#dbeafe', color: '#1d4ed8', borderRadius: 0 };
    if (isToday)          return { border: '1.5px solid #3b82f6', borderRadius: '50%', color: '#3b82f6', fontWeight: 700 };
    return {};
  }

  return (
    <Box sx={{ width: 224 }}>
      <Typography variant="caption" fontWeight={700} color="text.primary" sx={{ display: 'block', textAlign: 'center', mb: 1 }}>
        {firstDay.format('MMMM YYYY')}
      </Typography>
      {/* Day headers */}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', mb: 0.5 }}>
        {DAYS.map(d => (
          <Typography key={d} variant="caption" color="text.disabled" fontWeight={600}
            sx={{ textAlign: 'center', fontSize: 10 }}>{d}</Typography>
        ))}
      </Box>
      {/* Day cells */}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0 }}>
        {cells.map((day, idx) => {
          if (!day) return <Box key={`e${idx}`} />;
          const st = getStyle(day);
          return (
            <Box key={day.date()} onClick={() => onDayClick(day)}
              onMouseEnter={() => onDayHover(day)}
              sx={{
                height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', fontSize: 12, userSelect: 'none',
                transition: 'background 0.1s',
                '&:hover': !st.bgcolor ? { bgcolor: '#f1f5f9', borderRadius: '50%' } : {},
                ...st,
              }}>
              {day.date()}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function DateRangePicker({ value = [null, null], onChange, placeholder = 'Select date range' }) {
  const [open,      setOpen]      = useState(false);
  const [startDate, setStartDate] = useState(value[0] || null);
  const [endDate,   setEndDate]   = useState(value[1] || null);
  const [hoverDate, setHoverDate] = useState(null);
  const [selecting, setSelecting] = useState(false); // true = waiting for end date
  const [activePreset, setActivePreset] = useState(null);

  // Two calendar months
  const today = dayjs();
  const [leftMonth,  setLeftMonth]  = useState({ month: today.month(),     year: today.year() });
  const [rightMonth, setRightMonth] = useState({ month: today.add(1,'month').month(), year: today.add(1,'month').year() });

  const anchorRef = useRef(null);

  // Sync external value
  useEffect(() => {
    setStartDate(value[0] || null);
    setEndDate(value[1] || null);
  }, [value[0]?.toString(), value[1]?.toString()]); // eslint-disable-line

  function handleDayClick(day) {
    if (!selecting || !startDate) {
      // First click — set start
      setStartDate(day);
      setEndDate(null);
      setSelecting(true);
      setActivePreset(null);
    } else {
      // Second click — set end
      if (day.isBefore(startDate, 'day')) {
        setEndDate(startDate);
        setStartDate(day);
      } else {
        setEndDate(day);
      }
      setSelecting(false);
    }
  }

  function handlePreset(preset) {
    const [s, e] = preset.get();
    setStartDate(s);
    setEndDate(e);
    setSelecting(false);
    setActivePreset(preset.label);
  }

  function handleApply() {
    onChange([startDate, endDate]);
    setOpen(false);
  }

  function handleClear() {
    setStartDate(null);
    setEndDate(null);
    setSelecting(false);
    setActivePreset(null);
    onChange([null, null]);
    setOpen(false);
  }

  function navLeft(side, dir) {
    const setter = side === 'left' ? setLeftMonth : setRightMonth;
    setter(prev => {
      const d = dayjs(new Date(prev.year, prev.month, 1)).add(dir, 'month');
      return { month: d.month(), year: d.year() };
    });
  }

  // Format trigger label
  function formatRange() {
    if (!startDate && !endDate) return placeholder;
    if (startDate && !endDate)  return startDate.format('MMM D, YYYY') + ' → …';
    return `${startDate.format('MMM D, YYYY')} → ${endDate.format('MMM D, YYYY')}`;
  }

  const hasValue = !!(startDate || endDate);

  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Box sx={{ position: 'relative', display: 'inline-block' }}>
        {/* Trigger button */}
        <Button
          ref={anchorRef}
          variant="outlined"
          size="small"
          startIcon={<CalendarMonth fontSize="small" />}
          endIcon={hasValue ? (
            <Close fontSize="small" onClick={e => { e.stopPropagation(); handleClear(); }} sx={{ fontSize: 14, '&:hover': { color: 'error.main' } }} />
          ) : null}
          onClick={() => setOpen(o => !o)}
          sx={{
            height: 40, px: 1.5, minWidth: 220,
            justifyContent: 'flex-start',
            color: hasValue ? 'text.primary' : 'text.secondary',
            borderColor: open ? 'primary.main' : 'divider',
            bgcolor: open ? '#f0f7ff' : 'background.paper',
            fontWeight: hasValue ? 600 : 400,
            fontSize: 13,
            textTransform: 'none',
            '&:hover': { borderColor: 'primary.main', bgcolor: '#f0f7ff' },
          }}
        >
          {formatRange()}
        </Button>

        {/* Popover */}
        <Popper open={open} anchorEl={anchorRef.current} placement="bottom-start"
          transition modifiers={[{ name: 'offset', options: { offset: [0, 6] } }]}
          sx={{ zIndex: 1300 }}>
          {({ TransitionProps }) => (
            <Fade {...TransitionProps} timeout={150}>
              <Paper elevation={8} sx={{ display: 'flex', borderRadius: 2, overflow: 'hidden', border: '1px solid', borderColor: 'divider' }}>

                {/* ── Left: Presets ── */}
                <Box sx={{ width: 150, bgcolor: '#f8fafc', borderRight: '1px solid', borderColor: 'divider', py: 1.5 }}>
                  <Typography variant="overline" sx={{ px: 2, color: 'text.disabled', fontSize: 10, fontWeight: 700, letterSpacing: 1 }}>
                    Quick Select
                  </Typography>
                  <Stack mt={0.5}>
                    {PRESETS.map(preset => (
                      <Box key={preset.label}
                        onClick={() => handlePreset(preset)}
                        sx={{
                          px: 2, py: 0.75, cursor: 'pointer', fontSize: 13,
                          fontWeight: activePreset === preset.label ? 700 : 400,
                          color: activePreset === preset.label ? 'primary.main' : 'text.primary',
                          bgcolor: activePreset === preset.label ? '#eff6ff' : 'transparent',
                          borderLeft: activePreset === preset.label ? '3px solid' : '3px solid transparent',
                          borderColor: activePreset === preset.label ? 'primary.main' : 'transparent',
                          transition: 'all 0.15s',
                          '&:hover': { bgcolor: '#f1f5f9', color: 'primary.main' },
                        }}>
                        {preset.label}
                      </Box>
                    ))}
                  </Stack>
                </Box>

                {/* ── Right: Calendars ── */}
                <Box sx={{ p: 2 }}>
                  {/* Selected range display */}
                  <Stack direction="row" alignItems="center" gap={1} mb={2}
                    sx={{ bgcolor: '#f8fafc', borderRadius: 1.5, px: 2, py: 1, border: '1px solid', borderColor: 'divider' }}>
                    <Box sx={{ flex: 1, textAlign: 'center' }}>
                      <Typography variant="caption" color="text.disabled" display="block" sx={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>Start</Typography>
                      <Typography variant="body2" fontWeight={600} color={startDate ? 'primary.main' : 'text.disabled'}>
                        {startDate ? startDate.format('MMM D, YYYY') : '—'}
                      </Typography>
                    </Box>
                    <Typography color="text.disabled">→</Typography>
                    <Box sx={{ flex: 1, textAlign: 'center' }}>
                      <Typography variant="caption" color="text.disabled" display="block" sx={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>End</Typography>
                      <Typography variant="body2" fontWeight={600} color={endDate ? 'primary.main' : 'text.disabled'}>
                        {endDate ? endDate.format('MMM D, YYYY') : selecting ? '…' : '—'}
                      </Typography>
                    </Box>
                  </Stack>

                  {/* Two calendars side by side */}
                  <Stack direction="row" gap={3}>
                    {/* Left calendar */}
                    <Box>
                      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                        <IconButton size="small" onClick={() => navLeft('left', -1)}><ChevronLeft fontSize="small" /></IconButton>
                        <Box />
                        <IconButton size="small" onClick={() => navLeft('left', 1)}><ChevronRight fontSize="small" /></IconButton>
                      </Stack>
                      <MiniCalendar {...leftMonth} startDate={startDate} endDate={endDate}
                        hoverDate={selecting ? hoverDate : null}
                        onDayClick={handleDayClick} onDayHover={setHoverDate} />
                    </Box>

                    <Divider orientation="vertical" flexItem />

                    {/* Right calendar */}
                    <Box>
                      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                        <IconButton size="small" onClick={() => navLeft('right', -1)}><ChevronLeft fontSize="small" /></IconButton>
                        <Box />
                        <IconButton size="small" onClick={() => navLeft('right', 1)}><ChevronRight fontSize="small" /></IconButton>
                      </Stack>
                      <MiniCalendar {...rightMonth} startDate={startDate} endDate={endDate}
                        hoverDate={selecting ? hoverDate : null}
                        onDayClick={handleDayClick} onDayHover={setHoverDate} />
                    </Box>
                  </Stack>

                  {/* Footer actions */}
                  <Divider sx={{ mt: 2, mb: 1.5 }} />
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary">
                      {selecting ? 'Click to select end date' : startDate && endDate
                        ? `${endDate.diff(startDate, 'day') + 1} day${endDate.diff(startDate, 'day') !== 0 ? 's' : ''} selected`
                        : 'Click a date to start'}
                    </Typography>
                    <Stack direction="row" gap={1}>
                      <Button size="small" color="inherit" onClick={handleClear}>Clear</Button>
                      <Button size="small" variant="contained" disabled={!startDate || !endDate}
                        onClick={handleApply}
                        sx={{ background: 'linear-gradient(135deg,#3b82f6,#8b5cf6)', fontWeight: 700, '&:hover': { background: 'linear-gradient(135deg,#2563eb,#7c3aed)' } }}>
                        Apply
                      </Button>
                    </Stack>
                  </Stack>
                </Box>

              </Paper>
            </Fade>
          )}
        </Popper>
      </Box>
    </ClickAwayListener>
  );
}
