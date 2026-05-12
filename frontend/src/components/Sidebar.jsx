import {
  Box, List, ListItemButton, ListItemIcon, ListItemText,
  Typography, Divider, Avatar, Tooltip,
} from '@mui/material';
import {
  UploadFile, PhoneInTalk, People, LocalShipping, AssignmentInd, Assignment,
} from '@mui/icons-material';

const NAV_ITEMS = [
  { id: 'upload',   label: 'Upload PDF',      icon: <UploadFile /> },
  { id: 'leads',    label: 'Leads',           icon: <PhoneInTalk /> },
  { id: 'assigned', label: 'Assigned Leads',  icon: <AssignmentInd /> },
  { id: 'calls',    label: 'Carrier Calls',   icon: <Assignment /> },
  { id: 'sales',    label: 'Sales Reps',      icon: <People /> },
];

const SIDEBAR_W = 240;

export default function Sidebar({ active, onSelect }) {
  return (
    <Box
      component="nav"
      sx={{
        width: SIDEBAR_W,
        minHeight: '100vh',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
        borderRight: '1px solid rgba(255,255,255,0.06)',
        boxShadow: '4px 0 24px rgba(0,0,0,0.25)',
      }}
    >
      {/* ── Logo ── */}
      <Box
        sx={{
          px: 2.5, py: 3,
          display: 'flex', alignItems: 'center', gap: 1.5,
          borderBottom: '1px solid rgba(255,255,255,0.07)',
        }}
      >
        <Avatar
          sx={{
            width: 36, height: 36,
            background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
            fontSize: 18,
          }}
        >
          <LocalShipping sx={{ fontSize: 20 }} />
        </Avatar>
        <Box>
          <Typography
            variant="subtitle1"
            fontWeight={800}
            color="#f1f5f9"
            lineHeight={1.2}
            letterSpacing={0.3}
          >
            MC Dashboard
          </Typography>
          <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.35)', fontSize: 10 }}>
            FMCSA Automation
          </Typography>
        </Box>
      </Box>

      {/* ── Navigation ── */}
      <Box sx={{ flex: 1, pt: 1.5, px: 1.5 }}>
        <Typography
          variant="overline"
          sx={{
            color: 'rgba(255,255,255,0.25)',
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: 1.5,
            px: 1.5,
            display: 'block',
            mb: 0.5,
          }}
        >
          Navigation
        </Typography>

        <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {NAV_ITEMS.map(item => {
            const isActive = active === item.id;
            return (
              <Tooltip key={item.id} title="" placement="right">
                <ListItemButton
                  onClick={() => onSelect(item.id)}
                  sx={{
                    borderRadius: 2,
                    px: 1.5,
                    py: 1,
                    minHeight: 44,
                    position: 'relative',
                    overflow: 'hidden',
                    transition: 'all 0.2s ease',
                    background: isActive
                      ? 'linear-gradient(135deg, rgba(59,130,246,0.25), rgba(139,92,246,0.15))'
                      : 'transparent',
                    border: isActive
                      ? '1px solid rgba(59,130,246,0.3)'
                      : '1px solid transparent',
                    '&:hover': {
                      background: isActive
                        ? 'linear-gradient(135deg, rgba(59,130,246,0.3), rgba(139,92,246,0.2))'
                        : 'rgba(255,255,255,0.05)',
                    },
                    // Active left accent bar
                    '&::before': isActive ? {
                      content: '""',
                      position: 'absolute',
                      left: 0, top: '20%', bottom: '20%',
                      width: 3,
                      borderRadius: '0 3px 3px 0',
                      background: 'linear-gradient(180deg, #3b82f6, #8b5cf6)',
                    } : {},
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 36,
                      color: isActive ? '#93c5fd' : 'rgba(255,255,255,0.4)',
                      transition: 'color 0.2s',
                      '& svg': { fontSize: 20 },
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    primaryTypographyProps={{
                      fontSize: 14,
                      fontWeight: isActive ? 600 : 400,
                      color: isActive ? '#e2e8f0' : 'rgba(255,255,255,0.5)',
                      transition: 'all 0.2s',
                    }}
                  />
                </ListItemButton>
              </Tooltip>
            );
          })}
        </List>
      </Box>

      {/* ── Footer ── */}
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.07)' }} />
      <Box sx={{ px: 2.5, py: 2 }}>
        <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.2)', fontSize: 10 }}>
          v1.0.0 · MC Automation
        </Typography>
      </Box>
    </Box>
  );
}
