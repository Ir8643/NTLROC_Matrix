import { useMemo, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, IconButton, MenuItem, Paper, Snackbar, Stack, Switch,
  Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, ToggleButton,
  ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutlined';
import { api } from '../api/client';
import { useApi } from '../api/useApi';
import { useAuth } from '../auth';
import { RecordResultDialog } from './RecordResultDialog';

function ResultCell({ scenario }) {
  if (!scenario.inScope) return <Chip size="small" variant="outlined" label="Out of scope" />;
  const { latest } = scenario;
  if (!latest) return <Typography variant="body2" color="text.secondary">Not tested</Typography>;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Chip size="small" label={latest.finalDisposition === 'F' ? 'Fail' : 'Pass'} color={latest.finalDisposition === 'F' ? 'error' : 'success'} />
      <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>{latest.callResults}</Typography>
      <Tooltip title={latest.notes || ''}>
        <Typography variant="caption" color="text.secondary">{`${latest.tester || ''} · ${latest.testDate || ''}`}</Typography>
      </Tooltip>
    </Stack>
  );
}

export function ScenariosTab({ cycleId, onChange }) {
  const { user } = useAuth();
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [recording, setRecording] = useState(null);
  const [notice, setNotice] = useState(null);

  const query = new URLSearchParams();
  if (kind) query.set('kind', kind);
  if (status) query.set('status', status);
  if (mine) query.set('assignee', String(user.id));
  const qs = query.toString();
  const { data, error, reload } = useApi(`/cycles/${cycleId}/scenarios${qs ? `?${qs}` : ''}`);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!data || !term) return data || [];
    return data.filter((s) => s.caller.label.toLowerCase().includes(term) || s.callee.label.toLowerCase().includes(term));
  }, [data, search]);
  const perPage = 50;
  const visible = rows.slice(page * perPage, page * perPage + perPage);

  async function act(fn, message) {
    try {
      await fn();
      setNotice({ severity: 'success', message });
      reload();
      onChange?.();
    } catch (err) {
      setNotice({ severity: 'error', message: err.message });
    }
  }

  const patch = (s, body, message) => act(() => api(`/scenarios/${s.id}`, { method: 'PATCH', body }), message);
  const testingNow = (s) => act(() => api('/activity', { method: 'POST', body: { scenarioId: s.id } }), 'The team can see you are testing this');

  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2, alignItems: { md: 'center' } }}>
        <TextField size="small" label="Search endpoints" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} sx={{ minWidth: 260 }} />
        <TextField select size="small" label="Kind" value={kind} onChange={(e) => { setKind(e.target.value); setPage(0); }} sx={{ minWidth: 110 }}>
          <MenuItem value="">All</MenuItem>
          <MenuItem value="P2P">P2P</MenuItem>
          <MenuItem value="VM">VM</MenuItem>
        </TextField>
        <ToggleButtonGroup exclusive size="small" value={status} onChange={(e, v) => { setStatus(v ?? ''); setPage(0); }}>
          <ToggleButton value="">All</ToggleButton>
          <ToggleButton value="untested">Untested</ToggleButton>
          <ToggleButton value="passed">Passed</ToggleButton>
          <ToggleButton value="failed">Failed</ToggleButton>
          <ToggleButton value="out_of_scope">Out of scope</ToggleButton>
        </ToggleButtonGroup>
        <FormControlLabel control={<Switch checked={mine} onChange={(e) => setMine(e.target.checked)} />} label="Assigned to me" />
      </Stack>
      {error && <Alert severity="error">Couldn't load scenarios: {error.message}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              {user.role === 'admin' && <TableCell padding="checkbox">Scope</TableCell>}
              <TableCell>Kind</TableCell>
              <TableCell>Caller</TableCell>
              <TableCell>Callee</TableCell>
              <TableCell>Assigned</TableCell>
              <TableCell>Latest result</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((s) => (
              <TableRow key={s.id} hover sx={{ opacity: s.inScope ? 1 : 0.55 }}>
                {user.role === 'admin' && (
                  <TableCell padding="checkbox">
                    <Checkbox size="small" checked={s.inScope} slotProps={{ input: { 'aria-label': 'In scope' } }}
                      onChange={(e) => patch(s, { inScope: e.target.checked }, e.target.checked ? 'Back in scope' : 'Marked out of scope')} />
                  </TableCell>
                )}
                <TableCell>{s.kind}</TableCell>
                <TableCell>{s.caller.label}</TableCell>
                <TableCell>{s.callee.label}</TableCell>
                <TableCell>
                  {s.assignee
                    ? <Tooltip title={s.assignee.name}><Chip size="small" label={s.assignee.initials || s.assignee.name} /></Tooltip>
                    : s.inScope && <Button size="small" onClick={() => patch(s, { assignedTo: user.id }, 'Assigned to you')}>Claim</Button>}
                </TableCell>
                <TableCell><ResultCell scenario={s} /></TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  {s.inScope && (
                    <>
                      <Tooltip title="I'm testing this now">
                        <IconButton size="small" aria-label="Testing now" onClick={() => testingNow(s)}><PlayCircleOutlineIcon fontSize="small" /></IconButton>
                      </Tooltip>
                      <Button size="small" variant="outlined" onClick={() => setRecording(s)}>Record result</Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination component="div" count={rows.length} page={page} onPageChange={(e, p) => setPage(p)}
        rowsPerPage={perPage} rowsPerPageOptions={[perPage]} />
      {recording && (
        <RecordResultDialog scenario={recording} onClose={() => setRecording(null)}
          onSaved={() => { setRecording(null); setNotice({ severity: 'success', message: 'Result saved' }); reload(); onChange?.(); }} />
      )}
      <Snackbar open={!!notice} autoHideDuration={3000} onClose={() => setNotice(null)}>
        {notice ? <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.message}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}
