import { useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Snackbar, Stack, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../api/client';
import { useApi } from '../api/useApi';
import { useAuth } from '../auth';

function AddPersonDialog({ onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', initials: '', email: '', role: 'tester' });
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  async function save() {
    const body = { name: form.name.trim(), role: form.role };
    if (form.initials.trim()) body.initials = form.initials.trim().toUpperCase();
    if (form.email.trim()) body.email = form.email.trim();
    try {
      await api('/users', { method: 'POST', body });
      onSaved();
    } catch (err) {
      setError(err);
    }
  }
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Add person</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error.message}</Alert>}
          <TextField label="Full name" value={form.name} onChange={set('name')} autoFocus />
          <TextField label="Initials" value={form.initials} onChange={set('initials')} helperText="As used in the VRS sheets, e.g. TE"
            slotProps={{ htmlInput: { maxLength: 4 } }} />
          <TextField label="Email (optional)" value={form.email} onChange={set('email')} />
          <TextField select label="Role" value={form.role} onChange={set('role')}>
            <MenuItem value="tester">Tester</MenuItem>
            <MenuItem value="admin">Admin</MenuItem>
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!form.name.trim()} onClick={save}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}

export function PeoplePage() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const { data, error, reload } = useApi('/users');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState(null);

  async function update(person, body) {
    try {
      await api(`/users/${person.id}`, { method: 'PATCH', body });
      reload();
    } catch (err) {
      setNotice(err.message);
    }
  }

  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">People</Typography>
        {isAdmin && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Add person</Button>}
      </Stack>
      {error && <Alert severity="error">Couldn't load people: {error.message}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Initials</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Active</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(data || []).map((p) => (
              <TableRow key={p.id} sx={{ opacity: p.active ? 1 : 0.5 }}>
                <TableCell>{p.name}</TableCell>
                <TableCell>{p.initials}</TableCell>
                <TableCell>{p.email}</TableCell>
                <TableCell>
                  {isAdmin && p.id !== user.id ? (
                    <TextField select size="small" variant="standard" value={p.role} onChange={(e) => update(p, { role: e.target.value })}>
                      <MenuItem value="tester">Tester</MenuItem>
                      <MenuItem value="admin">Admin</MenuItem>
                    </TextField>
                  ) : p.role}
                </TableCell>
                <TableCell>
                  {isAdmin && p.id !== user.id
                    ? <Checkbox size="small" checked={p.active} slotProps={{ input: { 'aria-label': 'Active' } }} onChange={(e) => update(p, { active: e.target.checked })} />
                    : (p.active ? 'Yes' : 'No')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {adding && <AddPersonDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
      <Snackbar open={!!notice} autoHideDuration={4000} onClose={() => setNotice(null)}>
        {notice ? <Alert severity="error" onClose={() => setNotice(null)}>{notice}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}
