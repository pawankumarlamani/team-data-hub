import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { api } from '../api/client'
import { KPIGrid, MetricsBarChart } from '../components/Chart'
import { StatusBadge } from '../components/RoleBadge'
import { useToast } from '../components/Toast'

const PROVIDER_LABELS = {
  github: 'GitHub',
  pypi: 'PyPI',
  hackernews: 'Hacker News',
}

const METRIC_LABELS = {
  stars: 'Stars',
  open_issues: 'Open Issues',
  downloads_last_week: 'Downloads (Last Week)',
  hn_points: 'HN Points',
}

export function Dashboard() {
  const { user, isAdmin, isManager, teams, selectedTeamId, setSelectedTeamId, canManageTeam } = useAuth()
  const { toast } = useToast()
  const [summary, setSummary] = useState(null)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [providerFilter, setProviderFilter] = useState('')
  const [metricFilter, setMetricFilter] = useState('')
  const [page, setPage] = useState(0)
  const pageSize = 20
  const [total, setTotal] = useState(0)

  // Determine the active team ID:
  // - Admin: uses selectedTeamId (or user.team_id if no team selected)
  // - Manager/Member: uses user.team_id
  const activeTeamId = isAdmin ? (selectedTeamId || user?.team_id) : user?.team_id
  const showTeamSelector = isAdmin && teams.length > 0

  const fetchData = async () => {
    try {
      setLoading(true)
      const [summaryRes, itemsRes] = await Promise.all([
        api.dashboard.getSummary(),
        api.dashboard.getItems({
          team_id: activeTeamId || undefined,
          provider: providerFilter || undefined,
          metric_type: metricFilter || undefined,
          limit: pageSize,
          offset: page * pageSize,
        }),
      ])
      setSummary(summaryRes)
      setItems(itemsRes.items)
      setTotal(itemsRes.total)
    } catch (err) {
      toast.error(err.data?.detail || 'Failed to fetch dashboard data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [activeTeamId, providerFilter, metricFilter, page])

  const handleSync = async () => {
    if (!activeTeamId) return
    try {
      toast.info('Syncing data...', 0)
      await api.sync.syncTeam(activeTeamId)
      toast.success('Sync completed')
      fetchData()
    } catch (err) {
      toast.error(err.data?.detail || 'Sync failed')
    }
  }

  const handleForbiddenTest = async () => {
    try {
      await api.admin.getRawLogs()
    } catch (err) {
      if (err.status === 403) {
        toast.error('403 Forbidden: Members cannot access raw logs (expected)')
      } else {
        toast.error(err.data?.detail || 'Unexpected error')
      }
    }
  }

  if (loading && !summary) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-3 border-border-primary border-t-accent-primary" />
      </div>
    )
  }

  const providers = [...new Set(items.map(i => i.provider))]
  const metrics = [...new Set(items.map(i => i.metric_type))]

  return (
    <div className="flex-1 overflow-auto">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-fg-primary">Dashboard</h1>
            <p className="text-fg-muted mt-1">Real-time metrics from GitHub, PyPI, and Hacker News</p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {showTeamSelector && (
              <select
                value={selectedTeamId || ''}
                onChange={(e) => setSelectedTeamId(e.target.value || null)}
                className="input w-auto min-w-[200px] text-sm py-1.5"
                aria-label="Select team"
              >
                <option value="">All Teams (Org View)</option>
                {teams.map(team => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                    {team.tracked_repo && <span> (GitHub: {team.tracked_repo})</span>}
                    {team.tracked_package && <span> (PyPI: {team.tracked_package})</span>}
                    {team.tracked_keyword && <span> (HN: {team.tracked_keyword})</span>}
                  </option>
                ))}
              </select>
            )}
            {canManageTeam && activeTeamId && (
              <button onClick={handleSync} className="btn-primary" disabled={loading}>
                <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Sync Now
              </button>
            )}
            {!isAdmin && user?.role === 'Member' && (
              <button onClick={handleForbiddenTest} className="btn-ghost text-xs">
                Test Forbidden Action
              </button>
            )}
          </div>
        </div>

        <KPIGrid data={summary} loading={loading} />

        <MetricsBarChart data={summary} />

        <div className="card">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <h2 className="text-lg font-semibold">Processed Items</h2>
            <div className="flex flex-wrap gap-3">
              <select
                value={providerFilter}
                onChange={(e) => { setProviderFilter(e.target.value); setPage(0); }}
                className="input w-auto min-w-[150px]"
              >
                <option value="">All Providers</option>
                {providers.map(p => (
                  <option key={p} value={p}>{PROVIDER_LABELS[p] || p}</option>
                ))}
              </select>
              <select
                value={metricFilter}
                onChange={(e) => { setMetricFilter(e.target.value); setPage(0); }}
                className="input w-auto min-w-[180px]"
              >
                <option value="">All Metrics</option>
                {metrics.map(m => (
                  <option key={m} value={m}>{METRIC_LABELS[m] || m}</option>
                ))}
              </select>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="text-center py-12 text-fg-muted">
              <svg className="w-12 h-12 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p>No items found. Try syncing or adjusting filters.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-sm text-fg-muted border-b border-border-primary">
                      <th className="pb-3 font-medium">Provider</th>
                      <th className="pb-3 font-medium">Metric</th>
                      <th className="pb-3 font-medium">Title</th>
                      <th className="pb-3 font-medium text-right">Value</th>
                      <th className="pb-3 font-medium">Recorded</th>
                      <th className="pb-3 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(item => (
                      <tr key={item.id} className="border-b border-border-primary/50 hover:bg-bg-tertiary/50 transition-colors">
                        <td className="py-3">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium"
                                style={{ backgroundColor: `${{ github: '#6e5494', pypi: '#3775a9', hackernews: '#ff6600' }[item.provider]}20`,
                                       color: `${{ github: '#6e5494', pypi: '#3775a9', hackernews: '#ff6600' }[item.provider]}`,
                                       border: `1px solid ${{ github: '#6e5494', pypi: '#3775a9', hackernews: '#ff6600' }[item.provider]}40` }}>
                            {PROVIDER_LABELS[item.provider] || item.provider}
                          </span>
                        </td>
                        <td className="py-3 text-sm text-fg-secondary">{METRIC_LABELS[item.metric_type] || item.metric_type}</td>
                        <td className="py-3">
                          <p className="text-sm text-fg-primary truncate max-w-xs" title={item.title}>{item.title}</p>
                        </td>
                        <td className="py-3 text-right font-mono text-lg text-fg-primary">{item.numeric_value?.toLocaleString() || '—'}</td>
                        <td className="py-3 text-sm text-fg-muted whitespace-nowrap">
                          {new Date(item.recorded_at).toLocaleString()}
                        </td>
                        <td className="py-3">
                          {item.source_url && (
                            <a href={item.source_url} target="_blank" rel="noopener noreferrer"
                               className="text-accent-primary hover:text-accent-primary-hover text-sm font-medium">
                              View Source
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {total > pageSize && (
                <div className="flex items-center justify-between mt-6 pt-4 border-t border-border-primary">
                  <p className="text-sm text-fg-muted">
                    Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} of {total} items
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setPage(p => p - 1)}
                      disabled={page === 0}
                      className="btn-secondary text-sm"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => setPage(p => p + 1)}
                      disabled={(page + 1) * pageSize >= total}
                      className="btn-secondary text-sm"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  )
}