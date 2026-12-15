import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Card, CardActionArea, CardContent, Chip, Grid, LinearProgress, Skeleton, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useApi } from '../api/useApi';
import { useAuth } from '../auth';
import { NewCycleDialog } from '../components/NewCycleDialog';

function CycleCard({ cycle }) {
  const { total, done, failed, remaining } = cycle.progress;
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <Card variant="outlined">
      <CardActionArea component={RouterLink} to={`/cycles/${cycle.id}`}>
        <CardContent>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="h6">{cycle.name}</Typography>
            <Stack direction="row" spacing={1}>
              {cycle.status !== 'active' && <Chip size="small" variant="outlined" label={cycle.status} />}
              <Chip size="small" label={cycle.program === 'IPCTS' ? 'IP CTS' : 'VRS'} color={cycle.program === 'VRS' ? 'primary' : 'default'} />
            </Stack>
          </Stack>
          <LinearProgress variant="determinate" value={percent} sx={{ height: 8, borderRadius: 4, mb: 1 }} />
          <Typography variant="body2" color="text.secondary">
            {`${done} of ${total} done · ${failed} failed · ${remaining} left`}
          </Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

export function CyclesPage() {
  const { data, error, loading } = useApi('/cycles');
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Test cycles</Typography>
        {user.role === 'admin' && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)}>New cycle</Button>
        )}
      </Stack>
      {error && <Alert severity="error">Couldn't load cycles: {error.message}</Alert>}
      <Grid container spacing={2}>
        {loading && [0, 1].map((i) => (
          <Grid key={i} size={{ xs: 12, md: 6 }}><Skeleton variant="rounded" height={110} /></Grid>
        ))}
        {data && data.map((cycle) => (
          <Grid key={cycle.id} size={{ xs: 12, md: 6 }}><CycleCard cycle={cycle} /></Grid>
        ))}
      </Grid>
      {data && data.length === 0 && (
        <Typography color="text.secondary">No cycles yet. Import a sheet or create a new cycle to get started.</Typography>
      )}
      {creating && <NewCycleDialog cycles={data || []} onClose={() => setCreating(false)} />}
    </Box>
  );
}
