import { useEffect } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Avatar, Box, Button, Card, CardContent, Chip, Grid, List, ListItem, ListItemAvatar, ListItemText, Paper, Stack, Typography,
} from '@mui/material';
import { api } from '../api/client';
import { useApi } from '../api/useApi';
import { useAuth } from '../auth';

function since(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

// Live view of who is testing what. The server pushes a message over server-sent events
// (backed by a Redis channel) whenever someone starts, stops or records a result.
export function ActivityPage() {
  const { user } = useAuth();
  const { data, error, reload } = useApi('/activity');

  useEffect(() => {
    const source = new EventSource('/api/activity/stream');
    source.addEventListener('activity', () => reload());
    return () => source.close();
  }, [reload]);

  const stop = async () => { await api('/activity', { method: 'DELETE' }); reload(); };

  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 3 }}>Who's testing what</Typography>
      {error && <Alert severity="error">Couldn't load activity: {error.message}</Alert>}
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 8 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>Testing now</Typography>
          {data && data.current.length === 0 && (
            <Typography color="text.secondary">Nobody has marked a scenario as in progress. Use the ▶ button on a scenario to show up here.</Typography>
          )}
          <Stack spacing={1}>
            {(data?.current || []).map((c) => (
              <Card key={c.user.id} variant="outlined">
                <CardContent sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                  <Avatar sx={{ bgcolor: 'primary.main' }}>{c.user.initials || c.user.name[0]}</Avatar>
                  <Box sx={{ flexGrow: 1 }}>
                    <Typography sx={{ fontWeight: 600 }}>{c.user.name}</Typography>
                    <Typography variant="body2">{`${c.scenario.caller} → ${c.scenario.callee}`}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      <RouterLink to={`/cycles/${c.scenario.cycleId}`}>{c.scenario.cycle}</RouterLink>{` · ${c.scenario.kind} · ${since(c.startedAt)}`}
                    </Typography>
                  </Box>
                  {c.user.id === user.id && <Button size="small" onClick={stop}>Stop</Button>}
                </CardContent>
              </Card>
            ))}
          </Stack>
          <Typography variant="h6" sx={{ mt: 4, mb: 1 }}>Recent results</Typography>
          <Paper variant="outlined">
            <List dense>
              {(data?.recent || []).map((r) => (
                <ListItem key={r.id} secondaryAction={<Typography variant="caption" color="text.secondary">{new Date(r.at).toLocaleString()}</Typography>}>
                  <ListItemAvatar>
                    <Chip size="small" label={r.finalDisposition === 'F' ? 'Fail' : 'Pass'} color={r.finalDisposition === 'F' ? 'error' : 'success'} />
                  </ListItemAvatar>
                  <ListItemText
                    primary={`${r.caller} → ${r.callee}`}
                    secondary={<><span style={{ fontFamily: 'monospace' }}>{r.callResults}</span>{` · ${r.tester || 'unknown'} · ${r.cycle} ${r.kind}`}</>}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>Today</Typography>
          <Paper variant="outlined">
            <List dense>
              {(data?.today || []).map((t) => (
                <ListItem key={t.name}>
                  <ListItemAvatar><Avatar sx={{ width: 32, height: 32, fontSize: 14 }}>{t.initials || t.name[0]}</Avatar></ListItemAvatar>
                  <ListItemText primary={t.name} secondary={`${t.results} result${t.results === 1 ? '' : 's'}`} />
                </ListItem>
              ))}
              {data && data.today.length === 0 && <ListItem><ListItemText secondary="No results yet today" /></ListItem>}
            </List>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}
