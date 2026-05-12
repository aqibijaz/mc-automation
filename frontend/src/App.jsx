import { useState } from 'react';
import { ThemeProvider, createTheme, CssBaseline, Box } from '@mui/material';
import Sidebar from './components/Sidebar';
import UploadPage from './components/UploadPage';
import LeadsPage from './components/LeadsPage';
import SalesRepsPage from './components/SalesRepsPage';
import AssignedLeadsPage from './components/AssignedLeadsPage';
import CarrierCallsPage from './components/CarrierCallsPage';

// ── MUI Theme ─────────────────────────────────────────────────────────────────
const theme = createTheme({
  palette: {
    mode: 'light',
    primary:    { main: '#3b82f6' },
    secondary:  { main: '#8b5cf6' },
    success:    { main: '#16a34a' },
    warning:    { main: '#d97706' },
    error:      { main: '#dc2626' },
    background: { default: '#f1f5f9', paper: '#ffffff' },
    text:       { primary: '#0f172a', secondary: '#64748b' },
  },
  typography: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    h5: { fontWeight: 800 },
    h6: { fontWeight: 700 },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiButton: {
      styleOverrides: { root: { textTransform: 'none', fontWeight: 600, borderRadius: 8 } },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: 6 } },
    },
    MuiTableCell: {
      styleOverrides: { root: { borderColor: '#f1f5f9' } },
    },
    MuiPaper: {
      styleOverrides: { outlined: { borderColor: '#e2e8f0' } },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: 16 } },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 500, fontSize: 13, borderRadius: '6px !important' },
      },
    },
  },
});

export default function App() {
  const [page, setPage] = useState('upload');

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/*
        ── Layout ──────────────────────────────────────────────────────────────
        Sidebar: fixed height 100vh, never scrolls
        Main:    fills remaining width, scrolls independently
      */}
      <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden', bgcolor: 'background.default' }}>

        {/* Sidebar — fixed, never scrolls */}
        <Box sx={{ flexShrink: 0, height: '100vh', overflowY: 'auto' }}>
          <Sidebar active={page} onSelect={setPage} />
        </Box>

        {/* Main content — scrolls independently */}
        <Box
          component="main"
          sx={{
            flex: 1,
            height: '100vh',
            overflowY: 'auto',
            overflowX: 'hidden',
            minWidth: 0,
          }}
        >
          {page === 'upload'   && <UploadPage onGoToLeads={() => setPage('leads')} />}
          {page === 'leads'    && <LeadsPage />}
          {page === 'assigned' && <AssignedLeadsPage />}
          {page === 'calls'    && <CarrierCallsPage />}
          {page === 'sales'    && <SalesRepsPage />}
        </Box>

      </Box>
    </ThemeProvider>
  );
}
