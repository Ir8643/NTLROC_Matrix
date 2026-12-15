import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Box, Chip, LinearProgress, Stack, Tab, Tabs, Typography } from '@mui/material';
import { useApi } from '../api/useApi';
import { ScenariosTab } from '../components/ScenariosTab';
import { VersionsTab } from '../components/VersionsTab';

export function CycleDetailPage() {
  const { id } = useParams();
  const { data: cycle, error, reload } = useApi(`/cycles/${id}`);
  const [tab, setTab] = useState('scenarios');

  if (error) return <Alert severity="error">Couldn't load this cycle: {error.message}</Alert>;
  if (!cycle) return <LinearProgress />;
  const { total, done, passed, failed, remaining } = cycle.progress;

  return (
    <Box>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 1 }}>
        <Typography variant="h4" component="h1">{cycle.name}</Typography>
        <Chip label={cycle.program === 'IPCTS' ? 'IP CTS' : 'VRS'} color="primary" size="small" />
        {cycle.status !== 'active' && <Chip label={cycle.status} variant="outlined" size="small" />}
      </Stack>
      <Typography color="text.secondary" sx={{ mb: 1 }}>
        {`${done} of ${total} done · ${passed} passed · ${failed} failed · ${remaining} left`}
      </Typography>
      <LinearProgress variant="determinate" value={total ? (done / total) * 100 : 0} sx={{ height: 8, borderRadius: 4, mb: 2 }} />
      {cycle.program === 'VRS' ? (
        <>
          <Tabs value={tab} onChange={(e, v) => setTab(v)} sx={{ mb: 2 }}>
            <Tab value="scenarios" label="Scenarios" />
            <Tab value="versions" label="Versions" />
          </Tabs>
          {tab === 'scenarios' && <ScenariosTab cycleId={cycle.id} onChange={reload} />}
          {tab === 'versions' && <VersionsTab cycleId={cycle.id} />}
        </>
      ) : (
        <Alert severity="info">IP CTS test calls are imported from the clip sheets for now. Entering them here is a next step.</Alert>
      )}
    </Box>
  );
}
