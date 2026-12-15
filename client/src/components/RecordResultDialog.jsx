import { useState } from 'react';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { api } from '../api/client';

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// One letter per call: P for pass, F for fail. FPP = failed once, then passed twice.
function summarise(value) {
  const calls = value.toUpperCase().replace(/[\s,]/g, '');
  if (!calls) return { calls, valid: false, text: 'One letter per call, e.g. FPP' };
  if (!/^[PF]+$/.test(calls)) return { calls, valid: false, error: true, text: 'Use only P and F, one letter per call' };
  const passed = calls.split('').filter((c) => c === 'P').length;
  return { calls, valid: true, text: `${passed} passed, ${calls.length - passed} failed` };
}

export function RecordResultDialog({ scenario, onClose, onSaved }) {
  const [raw, setRaw] = useState('');
  const [disposition, setDisposition] = useState(null);
  const [notes, setNotes] = useState('');
  const [testDate, setTestDate] = useState(today());
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const summary = summarise(raw);
  const finalDisposition = disposition || (summary.valid ? summary.calls.slice(-1) : null);

  async function save() {
    setSaving(true);
    try {
      const body = { callResults: summary.calls, finalDisposition, testDate };
      if (notes.trim()) body.notes = notes.trim();
      await api(`/scenarios/${scenario.id}/results`, { method: 'POST', body });
      onSaved();
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Record result</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {`${scenario.kind}: ${scenario.caller.label} → ${scenario.callee.label}`}
        </Typography>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error.message}</Alert>}
          <TextField label="Call results" value={raw} autoFocus onChange={(e) => setRaw(e.target.value)}
            error={!!summary.error} helperText={summary.text} slotProps={{ htmlInput: { style: { fontFamily: 'monospace', textTransform: 'uppercase' } } }} />
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Typography variant="body2">Final disposition</Typography>
            <ToggleButtonGroup exclusive size="small" value={finalDisposition} onChange={(e, v) => v && setDisposition(v)}>
              <ToggleButton value="P" color="success">Pass</ToggleButton>
              <ToggleButton value="F" color="error">Fail</ToggleButton>
            </ToggleButtonGroup>
          </Stack>
          <TextField label="Notes / observations" multiline minRows={2} value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. minor pixelation on the first call, fine on follow-ups" />
          <TextField label="Test date" type="date" value={testDate} onChange={(e) => setTestDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!summary.valid || !finalDisposition || saving} onClick={save}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
