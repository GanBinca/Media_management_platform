import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { RequireAuth } from './components/RequireAuth';
import { AppDataProvider } from './context/AppDataContext';
import { useAuth } from './context/AuthContext';
import { AccountDetailPage } from './pages/AccountDetailPage';
import { AccountsPage } from './pages/AccountsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AuthPage } from './pages/AuthPage';
import { CalendarPage } from './pages/CalendarPage';
import { ContentDetailPage } from './pages/ContentDetailPage';
import { ContentsPage } from './pages/ContentsPage';
import { DashboardPage } from './pages/DashboardPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { SettingsPage } from './pages/UserSettingsPage';
import { TopicsPage } from './pages/TopicsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route element={<RequireAuth />}>
        <Route element={<AuthenticatedLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/accounts/:accountId" element={<AccountDetailPage />} />
          <Route path="/topics" element={<TopicsPage />} />
          <Route path="/contents" element={<ContentsPage />} />
          <Route path="/contents/:contentId" element={<ContentDetailPage />} />
          <Route path="/pipeline" element={<Navigate to="/dashboard#content-flow" replace />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/materials" element={<MaterialsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/import-export" element={<Navigate to="/settings?tab=data" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

function AuthenticatedLayout() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <AppDataProvider key={user.id}>
      <AppLayout />
    </AppDataProvider>
  );
}
