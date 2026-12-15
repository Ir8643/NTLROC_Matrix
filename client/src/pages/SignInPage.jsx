import { Alert, Avatar, Box, Card, CardContent, List, ListItemAvatar, ListItemButton, ListItemText, Typography } from '@mui/material';
import { useState } from 'react';
import { useApi } from '../api/useApi';
import { useAuth } from '../auth';

export function SignInPage() {
  const { data: people, error } = useApi('/session/people');
  const { signIn } = useAuth();
  const [failure, setFailure] = useState(null);

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: 'background.default' }}>
      <Card sx={{ width: 360 }}>
        <CardContent>
          <Typography variant="h5" sx={{ mb: 0.5 }}>NTLROC Test Tracker</Typography>
          <Typography color="text.secondary" sx={{ mb: 2 }}>Who's testing?</Typography>
          {(error || failure) && <Alert severity="error">{(error || failure).message}</Alert>}
          <List>
            {(people || []).map((p) => (
              <ListItemButton key={p.id} onClick={() => signIn(p.id).catch(setFailure)}>
                <ListItemAvatar><Avatar sx={{ bgcolor: 'primary.main' }}>{p.initials || p.name[0]}</Avatar></ListItemAvatar>
                <ListItemText primary={p.name} />
              </ListItemButton>
            ))}
          </List>
          {people && people.length === 0 && (
            <Typography color="text.secondary">No people yet. Run the importer or the seed script first.</Typography>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
