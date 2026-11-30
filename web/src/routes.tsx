import { Outlet, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Home } from './pages/Home'
import { NewExperiment } from './pages/NewExperiment'
import { ExperimentPage, ExperimentsPage, NotFoundPage, ReplayPage } from './pages/RoutePages'
import { Settings } from './pages/Settings'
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
        <Route index element={<Home />} />
        <Route path="new" element={<NewExperiment />} />
        <Route path="experiments" element={<ExperimentsPage />} />
        <Route path="experiments/:id" element={<ExperimentPage />} />
        <Route path="experiments/:id/runs/:runId" element={<ReplayPage />} />
        <Route path="settings" element={<Settings />} />
        <Route path="styleguide" element={<StyleguidePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
