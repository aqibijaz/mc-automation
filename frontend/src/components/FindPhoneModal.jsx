/**
 * FindPhoneModal
 *
 * Opens when user clicks "Find Phone" on a certificate record.
 * Shows pre-filled details from the record and lets user confirm
 * before creating the lead and queuing the phone lookup.
 */

export default function FindPhoneModal({ cert, onConfirm, onClose, loading }) {
  if (!cert) return null;

  const createdAt  = cert.createdAt
    ? new Date(cert.createdAt).toLocaleString()
    : new Date().toLocaleString();

  const publishedDate = cert.published || '—';

  return (
    <>
      {/* Backdrop */}
      <div style={s.backdrop} onClick={onClose} />

      {/* Modal */}
      <div style={s.modal}>
        {/* Header */}
        <div style={s.header}>
          <div style={s.headerLeft}>
            <span style={s.headerIcon}>🔍</span>
            <div>
              <div style={s.headerTitle}>Find Phone Number</div>
              <div style={s.headerSub}>Confirm details before starting FMCSA lookup</div>
            </div>
          </div>
          <button style={s.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* Body */}
        <div style={s.body}>
          {/* Info card */}
          <div style={s.infoCard}>
            <div style={s.infoRow}>
              <span style={s.infoLabel}>🏢 Company Name</span>
              <span style={s.infoValue}>{cert.title || '—'}</span>
            </div>
            <div style={s.divider} />
            <div style={s.infoRow}>
              <span style={s.infoLabel}>🔢 MC Number</span>
              <span style={{ ...s.infoValue, fontFamily: 'monospace', color: '#2563eb' }}>
                {cert.number}
              </span>
            </div>
            <div style={s.divider} />
            <div style={s.infoRow}>
              <span style={s.infoLabel}>📅 Published Date</span>
              <span style={s.infoValue}>{publishedDate}</span>
            </div>
            <div style={s.divider} />
            <div style={s.infoRow}>
              <span style={s.infoLabel}>🕐 Record Created</span>
              <span style={s.infoValue}>{createdAt}</span>
            </div>
            <div style={s.divider} />
            <div style={s.infoRow}>
              <span style={s.infoLabel}>📁 Source File</span>
              <span style={{ ...s.infoValue, fontSize: 12, color: '#64748b' }}>
                {cert.sourceFile || '—'}
              </span>
            </div>
          </div>

          {/* How it works */}
          <div style={s.howItWorks}>
            <div style={s.howTitle}>How it works</div>
            <div style={s.steps}>
              <div style={s.step}>
                <span style={s.stepNum}>1</span>
                <span>Lead is created from this record</span>
              </div>
              <div style={s.step}>
                <span style={s.stepNum}>2</span>
                <span>Phone lookup runs in the background via FMCSA</span>
              </div>
              <div style={s.step}>
                <span style={s.stepNum}>3</span>
                <span>You are taken to the Leads page to track progress</span>
              </div>
              <div style={s.step}>
                <span style={s.stepNum}>4</span>
                <span>When phone is found, the lead shows as "Ready to Call"</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={s.footer}>
          <button style={s.cancelBtn} onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button style={{ ...s.confirmBtn, opacity: loading ? 0.7 : 1 }}
            onClick={onConfirm} disabled={loading}>
            {loading
              ? <><span style={s.btnSpinner}>⏳</span> Starting…</>
              : <><span>🔍</span> Start Phone Lookup</>
            }
          </button>
        </div>
      </div>
    </>
  );
}

const s = {
  backdrop: {
    position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)',
    zIndex: 1000, backdropFilter: 'blur(2px)',
  },
  modal: {
    position: 'fixed', top: '50%', left: '50%',
    transform: 'translate(-50%, -50%)',
    background: '#fff', borderRadius: 16, width: 480, maxWidth: '95vw',
    boxShadow: '0 20px 60px rgba(0,0,0,0.2)', zIndex: 1001,
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '20px 24px', borderBottom: '1px solid #f1f5f9',
    background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)',
  },
  headerLeft:  { display: 'flex', alignItems: 'center', gap: 12 },
  headerIcon:  { fontSize: 28 },
  headerTitle: { fontWeight: 700, fontSize: 16, color: '#1e293b' },
  headerSub:   { fontSize: 12, color: '#64748b', marginTop: 2 },
  closeBtn: {
    width: 32, height: 32, border: 'none', background: '#f1f5f9',
    borderRadius: 8, cursor: 'pointer', fontSize: 14, color: '#64748b',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  body:     { padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 },
  infoCard: {
    background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0',
    overflow: 'hidden',
  },
  infoRow:   { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 16px', gap: 12 },
  infoLabel: { fontSize: 13, color: '#64748b', fontWeight: 500, whiteSpace: 'nowrap' },
  infoValue: { fontSize: 13, color: '#1e293b', fontWeight: 600, textAlign: 'right', wordBreak: 'break-word' },
  divider:   { height: 1, background: '#e2e8f0', margin: '0 16px' },
  howItWorks:{ background: '#f0fdf4', borderRadius: 10, border: '1px solid #bbf7d0', padding: '14px 16px' },
  howTitle:  { fontSize: 12, fontWeight: 700, color: '#16a34a', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  steps:     { display: 'flex', flexDirection: 'column', gap: 8 },
  step:      { display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13, color: '#374151' },
  stepNum:   {
    minWidth: 22, height: 22, background: '#16a34a', color: '#fff',
    borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 11, fontWeight: 700, flexShrink: 0,
  },
  footer: {
    display: 'flex', justifyContent: 'flex-end', gap: 10,
    padding: '16px 24px', borderTop: '1px solid #f1f5f9', background: '#fafafa',
  },
  cancelBtn: {
    padding: '10px 20px', background: '#fff', border: '1px solid #cbd5e1',
    borderRadius: 8, cursor: 'pointer', fontSize: 14, color: '#475569', fontWeight: 500,
  },
  confirmBtn: {
    padding: '10px 22px', background: '#2563eb', color: '#fff', border: 'none',
    borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600,
    display: 'flex', alignItems: 'center', gap: 8,
  },
  btnSpinner: { fontSize: 14 },
};
