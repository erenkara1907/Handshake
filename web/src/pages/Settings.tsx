import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { ApiStatus } from '../api/types'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { buttonClass } from '../components/buttonClass'
import { Card } from '../components/Card'
import { CodeText } from '../components/CodeText'
import { ErrorState } from '../components/ErrorState'
import { Notice } from '../components/Notice'
import { isDemo, REPO_URL } from '../demo/mode'
import { Spinner } from '../components/Spinner'
import { useResource } from '../lib/useResource'
import { usePageTitle } from './usePageTitle'
import './pages.css'

const loadStatus = () => api.status()

interface RequirementProps {
  title: string
  isReady: boolean
  problemLabel: string
  readyText: string
  fixText: string
}

function Requirement({ title, isReady, problemLabel, readyText, fixText }: RequirementProps) {
  return (
    <Card title={title}>
      <div>
        <Badge variant={isReady ? 'good' : 'warn'}>{isReady ? 'Ready' : problemLabel}</Badge>
      </div>
      <p>
        <CodeText text={isReady ? readyText : fixText} />
      </p>
    </Card>
  )
}

function Requirements({ status, onCheckAgain }: { status: ApiStatus; onCheckAgain: () => void }) {
  const isAnyReady = status.groq_key_configured || status.ollama_reachable
  return (
    <>
      <div className="page__grid">
        <Requirement
          title="Ollama on this computer"
          isReady={status.ollama_reachable}
          problemLabel="Not reachable"
          readyText="Ollama is running, so AIs on this computer can take part."
          fixText="Start Ollama (open the app, or run `ollama serve`), then check again."
        />
        <Requirement
          title="Groq API key"
          isReady={status.groq_key_configured}
          problemLabel="Not set up"
          readyText="The key is in the `.env` file, so online AIs from Groq can take part."
          fixText="Add `GROQ_API_KEY` to `.env`, restart Handshake, then check again. A free key comes from console.groq.com."
        />
      </div>
      {!isAnyReady && (
        <Notice tone="warn">Nothing is ready yet, so no experiment can start. Fix one of the two above.</Notice>
      )}
      <div className="page__actions">
        {isAnyReady && <Link to="/new" className={buttonClass('primary')}>Start an experiment</Link>}
        <Button variant="secondary" onClick={onCheckAgain}>Check again</Button>
      </div>
      <p className="page__meta">Handshake version {status.version}</p>
    </>
  )
}

function SettingsBody() {
  const { resource, reload } = useResource(loadStatus)
  if (resource.status === 'loading') return <Spinner label="Checking what Handshake can reach" />
  if (resource.status === 'error') {
    return <ErrorState title="The checks did not run" message={resource.message} onRetry={reload} />
  }
  return <Requirements status={resource.data} onCheckAgain={reload} />
}

function DemoSettings() {
  return (
    <Card title="This is a demo">
      <p>
        Everything here is sample data, made up to show the pages. Nothing here talks to Ollama or Groq, needs an
        API key or spends anything.
      </p>
      <p>
        To run real experiments, install Handshake on your computer and follow the setup in the{' '}
        <a href={REPO_URL} rel="noreferrer">README</a>.
      </p>
    </Card>
  )
}

export function Settings() {
  usePageTitle('Settings')
  if (isDemo()) {
    return (
      <div className="page">
        <header className="page__header">
          <h1>Settings</h1>
        </header>
        <DemoSettings />
      </div>
    )
  }
  return (
    <div className="page">
      <header className="page__header">
        <h1>Settings</h1>
        <p className="page__lead">
          Handshake needs at least one of these: Ollama runs AIs on this computer for free, Groq runs them online
          with a free API key.
        </p>
      </header>
      <SettingsBody />
    </div>
  )
}
