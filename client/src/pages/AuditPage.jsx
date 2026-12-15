import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { api } from '../api/client';

const TABLES = {
  vrs_results: 'Results',
  vrs_scenarios: 'Scenarios',
  endpoint_versions: 'Versions',
  test_cycles: 'Cycles',
  endpoints: 'Endpoints',
  users: 'People',
  ipcts_test_calls: 'IP CTS calls',
  ipcts_services: 'IP CTS services',
};

const fmt = (v) => (v === null || v === undefined || v === '' ? '—' : String(v));

function describe(entry) {
  if (entry.count > 1) {
    const verb = { INSERT: 'Added', UPDATE: 'Changed', DELETE: 'Removed' }[entry.action];
    return [`${verb} ${entry.count.toLocaleString()} ${(TABLES[entry.table] || entry.table).toLowerCase()} in one go`];
  }
  if (entry.action === 'UPDATE') return entry.changes.map((c) => `${c.field}: ${fmt(c.from)} → ${fmt(c.to)}`);
  const d = entry.data || {};
  const verb = entry.action === 'INSERT' ? 'Added' : 'Removed';
  if (entry.table === 'endpoint_versions') return [`${verb} version ${d.version}`];
  if (entry.table === 'vrs_results') return [`${verb} result ${fmt(d.call_results)} (${fmt(d.final_disposition)})`];
  if (d.name || d.label) return [`${verb} ${d.name || d.label}`];
  return [`${verb} #${entry.recordId}`];
}

// Everything that changed, newest first. Written by a database trigger, so it covers
// changes from the app and from imports alike.
export function AuditPage() {
  const [table, setTable] = useState('');
  const [entries, setEntries] = useState([]);
  const [nextBefore, setNextBefore] = useState(null);
  const [error, setError] = useState(null);

  async function load(before = null) {
    const query = new URLSearchParams();
    if (table) query.set('table', table);
    if (before) query.set('before', String(before));
    const qs = query.toString();
    try {
      const page = await api(`/audit${qs ? `?${qs}` : ''}`);
      setEntries((prev) => (before ? [...prev, ...page.entries] : page.entries));
      setNextBefore(page.nextBefore);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [table]);

  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Audit log</Typography>
        <TextField select size="small" label="What changed" value={table} onChange={(e) => setTable(e.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="">Everything</MenuItem>
          {Object.entries(TABLES).map(([k, label]) => <MenuItem key={k} value={k}>{label}</MenuItem>)}
        </TextField>
      </Stack>
      {error && <Alert severity="error">Couldn't load the audit log: {error.message}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>When</TableCell>
              <TableCell>Who</TableCell>
              <TableCell>What</TableCell>
              <TableCell>Change</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {entries.map((e) => (
              <TableRow key={e.id}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{new Date(e.changedAt).toLocaleString()}</TableCell>
                <TableCell>{e.actor || <Typography variant="body2" color="text.secondary">import</Typography>}</TableCell>
                <TableCell><Chip size="small" variant="outlined" label={e.count > 1 ? TABLES[e.table] || e.table : `${TABLES[e.table] || e.table} #${e.recordId}`} /></TableCell>
                <TableCell>{describe(e).map((line) => <div key={line}>{line}</div>)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {nextBefore && <Button sx={{ mt: 2 }} onClick={() => load(nextBefore)}>Load older</Button>}
    </Box>
  );
}
