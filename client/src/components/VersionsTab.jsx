import { useState } from 'react';
import {
  Alert, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { api } from '../api/client';
import { useApi } from '../api/useApi';

// App and firmware versions for each endpoint in the cycle. Anyone can update one;
// the old value stays in the history and the audit log.
export function VersionsTab({ cycleId }) {
  const { data, error, reload } = useApi(`/cycles/${cycleId}/versions`);
  const [editing, setEditing] = useState(null);
  const [value, setValue] = useState('');
  const [saveError, setSaveError] = useState(null);

  async function save(endpointId) {
    try {
      await api(`/cycles/${cycleId}/versions`, { method: 'POST', body: { endpointId, version: value.trim() } });
      setEditing(null);
      setSaveError(null);
      reload();
    } catch (err) {
      setSaveError(err);
    }
  }

  return (
    <>
      {(error || saveError) && <Alert severity="error" sx={{ mb: 2 }}>{(error || saveError).message}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Endpoint</TableCell>
              <TableCell>Version</TableCell>
              <TableCell>Previous</TableCell>
              <TableCell>Updated</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {(data || []).map((v) => (
              <TableRow key={v.endpoint.id}>
                <TableCell>{v.endpoint.label}</TableCell>
                <TableCell sx={{ fontFamily: 'monospace' }}>
                  {editing === v.endpoint.id ? (
                    <TextField size="small" label="New version" value={value} autoFocus
                      onChange={(e) => setValue(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && value.trim()) save(v.endpoint.id); if (e.key === 'Escape') setEditing(null); }} />
                  ) : (v.version || <Typography variant="body2" color="warning.main">Not recorded</Typography>)}
                </TableCell>
                <TableCell sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>{v.previousVersion}</TableCell>
                <TableCell>
                  {v.recordedAt && (
                    <Typography variant="caption" color="text.secondary">
                      {`${v.recordedBy || ''} · ${new Date(v.recordedAt).toLocaleDateString()}`}
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right">
                  <Tooltip title="Update version">
                    <IconButton size="small" aria-label={`Update version for ${v.endpoint.label}`}
                      onClick={() => { setEditing(v.endpoint.id); setValue(v.version || ''); }}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}
