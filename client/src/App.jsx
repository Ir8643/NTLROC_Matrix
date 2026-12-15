import { Navigate, Route, Routes } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from './auth';
import { Layout } from './components/Layout';
import { SignInPage } from './pages/SignInPage';
import { CyclesPage } from './pages/CyclesPage';
import { CycleDetailPage } from './pages/CycleDetailPage';
import { ActivityPage } from './pages/ActivityPage';
import { PeoplePage } from './pages/PeoplePage';
import { AuditPage } from './pages/AuditPage';

export function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <Box sx={{ display: 'grid', placeItems: 'center', height: '100vh' }}><CircularProgress /></Box>;
  if (!user) return <SignInPage />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/cycles" replace />} />
        <Route path="cycles" element={<CyclesPage />} />
        <Route path="cycles/:id" element={<CycleDetailPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="people" element={<PeoplePage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="*" element={<Navigate to="/cycles" replace />} />
      </Route>
    </Routes>
  );
}
