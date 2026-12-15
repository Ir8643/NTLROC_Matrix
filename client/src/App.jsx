import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { CyclesPage } from './pages/CyclesPage';
import { Placeholder } from './pages/Placeholder';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/cycles" replace />} />
        <Route path="cycles" element={<CyclesPage />} />
        <Route path="activity" element={<Placeholder title="Who's testing what" />} />
        <Route path="people" element={<Placeholder title="People" />} />
        <Route path="audit" element={<Placeholder title="Audit log" />} />
      </Route>
    </Routes>
  );
}
