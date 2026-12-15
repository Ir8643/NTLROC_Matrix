import { NavLink, Outlet } from 'react-router-dom';
import { AppBar, Box, Button, Container, Toolbar, Typography } from '@mui/material';
import { useAuth } from '../auth';

const links = [
  { to: '/cycles', label: 'Cycles' },
  { to: '/activity', label: 'Activity' },
  { to: '/people', label: 'People' },
  { to: '/audit', label: 'Audit log' },
];

export function Layout() {
  const { user, signOut } = useAuth();
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="static" color="secondary">
        <Toolbar sx={{ gap: 1 }}>
          <Typography variant="h6" component="span" sx={{ mr: 3 }}>NTLROC Test Tracker</Typography>
          {links.map((l) => (
            <Button key={l.to} component={NavLink} to={l.to} color="inherit"
              sx={{ '&.active': { borderBottom: 2, borderColor: 'primary.main', borderRadius: 0 } }}>
              {l.label}
            </Button>
          ))}
          <Box sx={{ flexGrow: 1 }} />
          <Typography variant="body2">{user.name}</Typography>
          <Button color="inherit" size="small" onClick={signOut}>Sign out</Button>
        </Toolbar>
      </AppBar>
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Outlet />
      </Container>
    </Box>
  );
}
