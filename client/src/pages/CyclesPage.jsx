import { Alert, Box, Card, CardContent, Chip, Grid, LinearProgress, Skeleton, Stack, Typography } from '@mui/material';
import { useApi } from '../api/useApi';

function CycleCard({ cycle }) {
  const { total, done, failed, remaining } = cycle.progress;
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography variant="h6">{cycle.name}</Typography>
          <Chip size="small" label={cycle.program === 'IPCTS' ? 'IP CTS' : 'VRS'} color={cycle.program === 'VRS' ? 'primary' : 'default'} />
        </Stack>
        <LinearProgress variant="determinate" value={percent} sx={{ height: 8, borderRadius: 4, mb: 1 }} />
        <Typography variant="body2" color="text.secondary">
          {`${done} of ${total} done · ${failed} failed · ${remaining} left`}
        </Typography>
      </CardContent>
    </Card>
  );
}

export function CyclesPage() {
  const { data, error, loading } = useApi('/cycles');
  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 3 }}>Test cycles</Typography>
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
        <Typography color="text.secondary">No cycles yet. Import a sheet or create a new matrix to get started.</Typography>
      )}
    </Box>
  );
}
