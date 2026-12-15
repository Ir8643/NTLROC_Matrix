import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Autocomplete, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControl,
  FormControlLabel, FormGroup, FormLabel, InputLabel, MenuItem, Select, Stack, TextField, ToggleButton,
  ToggleButtonGroup, Typography,
} from '@mui/material';
import { api } from '../api/client';
import { useApi } from '../api/useApi';

// Creates a new test cycle. For VRS, picking endpoints generates every caller/callee pair;
// copying from an earlier cycle keeps its out-of-scope pairs and app versions.
export function NewCycleDialog({ cycles, onClose }) {
  const navigate = useNavigate();
  const { data: endpoints } = useApi('/endpoints');
  const vrsCycles = cycles.filter((c) => c.program === 'VRS');
  const [form, setForm] = useState({
    name: '', program: 'VRS', kinds: ['P2P'], endpointIds: [], startDate: '', endDate: '',
    copyScopeFrom: vrsCycles.length ? vrsCycles[vrsCycles.length - 1].id : '',
  });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const selected = useMemo(() => (endpoints || []).filter((e) => form.endpointIds.includes(e.id)), [endpoints, form.endpointIds]);
  const isVrs = form.program === 'VRS';
  const ready = form.name.trim() && (!isVrs || (form.kinds.length && form.endpointIds.length));

  function toggleKind(kind) {
    set('kinds')(form.kinds.includes(kind) ? form.kinds.filter((k) => k !== kind) : [...form.kinds, kind]);
  }

  async function submit() {
    const body = { name: form.name.trim(), program: form.program };
    if (form.startDate) body.startDate = form.startDate;
    if (form.endDate) body.endDate = form.endDate;
    if (isVrs) {
      body.kinds = form.kinds;
      body.endpointIds = form.endpointIds;
      if (form.copyScopeFrom) body.copyScopeFrom = form.copyScopeFrom;
    }
    setSaving(true);
    try {
      const created = await api('/cycles', { method: 'POST', body });
      navigate(`/cycles/${created.id}`);
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  const n = form.endpointIds.length;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>New test cycle</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error.message}</Alert>}
          <ToggleButtonGroup exclusive size="small" value={form.program} onChange={(e, v) => v && set('program')(v)}>
            <ToggleButton value="VRS">VRS</ToggleButton>
            <ToggleButton value="IPCTS">IP CTS</ToggleButton>
          </ToggleButtonGroup>
          <TextField label="Name" helperText="e.g. JanApr2027" value={form.name} onChange={(e) => set('name')(e.target.value)} autoFocus />
          <Stack direction="row" spacing={2}>
            <TextField label="Start date" type="date" value={form.startDate} onChange={(e) => set('startDate')(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField label="End date" type="date" value={form.endDate} onChange={(e) => set('endDate')(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          </Stack>
          {isVrs && (
            <>
              <FormControl>
                <FormLabel>Call types</FormLabel>
                <FormGroup row>
                  {['P2P', 'VM'].map((k) => (
                    <FormControlLabel key={k} label={k} control={<Checkbox checked={form.kinds.includes(k)} onChange={() => toggleKind(k)} />} />
                  ))}
                </FormGroup>
              </FormControl>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>Endpoints</Typography>
                <Button size="small" disabled={!endpoints} onClick={() => set('endpointIds')((endpoints || []).filter((e) => e.active !== false).map((e) => e.id))}>
                  Select all endpoints
                </Button>
                <Button size="small" onClick={() => set('endpointIds')([])}>Clear</Button>
              </Stack>
              <Autocomplete
                multiple disableCloseOnSelect
                options={endpoints || []}
                groupBy={(e) => e.provider}
                getOptionLabel={(e) => e.label}
                value={selected}
                onChange={(e, value) => set('endpointIds')(value.map((v) => v.id))}
                renderInput={(params) => <TextField {...params} label="Pick endpoints" slotProps={{ ...params.slotProps, inputLabel: { ...params.slotProps?.inputLabel, shrink: true } }} />}
                limitTags={6}
              />
              <Typography variant="body2" color="text.secondary">
                {`${n} endpoints · ${n * n} pairs per kind`}
              </Typography>
              <FormControl>
                <InputLabel id="copy-from">Copy scope and versions from</InputLabel>
                <Select labelId="copy-from" label="Copy scope and versions from" value={form.copyScopeFrom}
                  onChange={(e) => set('copyScopeFrom')(e.target.value)}>
                  <MenuItem value="">Nothing: every pair starts in scope</MenuItem>
                  {vrsCycles.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
                </Select>
              </FormControl>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!ready || saving} onClick={submit}>Create</Button>
      </DialogActions>
    </Dialog>
  );
}
