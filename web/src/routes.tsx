import { Outlet, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { HomePage } from './pages/HomePage'
import {
  ExperimentPage,
  ExperimentsPage,
  NewExperimentPage,
  NotFoundPage,
  ReplayPage,
  SettingsPage,
} from './pages/RoutePages'
import { StyleguidePage } from './pages/StyleguidePage'

function Shell() {
  return (
    <Layout>
      <Outlet />
    </Layout>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<HomePage />} />
        <Route path="new" element={<NewExperimentPage />} />
        <Route path="experiments" element={<ExperimentsPage />} />
        <Route path="experiments/:id" element={<ExperimentPage />} />
        <Route path="experiments/:id/runs/:runId" element={<ReplayPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="styleguide" element={<StyleguidePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
