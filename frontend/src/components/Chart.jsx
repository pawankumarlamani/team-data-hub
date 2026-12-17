import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'

const PROVIDER_COLORS = {
  github: '#6e5494',
  pypi: '#3775a9',
  hackernews: '#ff6600',
}

export function MetricsBarChart({ data }) {
  if (!data?.teams?.length) {
    return (
      <div className="card h-64 flex items-center justify-center">
        <p className="text-fg-muted">No data available. Click "Sync Now" to fetch metrics.</p>
      </div>
    )
  }

  const chartData = data.teams.flatMap(team =>
    team.providers.map(provider => ({
      team: team.team_name,
      provider: provider.provider,
      count: provider.item_count,
      ...provider.latest_metrics,
    }))
  )

  const metricKeys = [...new Set(chartData.flatMap(d => Object.keys(d).filter(k => typeof d[k] === 'number' && k !== 'count')))]
  const primaryMetric = metricKeys[0] || 'count'

  return (
    <div className="card">
      <h3 className="text-lg font-semibold mb-4">Metrics Comparison</h3>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 10, right: 30, left: 10, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
            <XAxis
              type="number"
              tick={{ fill: '#71717a', fontSize: 12 }}
              axisLine={{ stroke: '#27272a' }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="team"
              tick={{ fill: '#d4d4d8', fontSize: 12, fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              width={100}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#131314',
                border: '1px solid #27272a',
                borderRadius: '8px',
                boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.4)',
              }}
              labelStyle={{ color: '#fafafa' }}
              formatter={(value, name) => {
                if (name === primaryMetric) return [value, name.replace(/_/g, ' ')]
                if (name === 'count') return [value, 'Items']
                return [value, name.replace(/_/g, ' ')]
              }}
            />
            <Bar
              dataKey={primaryMetric}
              name={primaryMetric.replace(/_/g, ' ')}
              radius={[0, 4, 4, 0]}
            >
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={PROVIDER_COLORS[entry.provider] || '#71717a'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-4 mt-4">
        {Object.entries(PROVIDER_COLORS).map(([provider, color]) => (
          <span key={provider} className="flex items-center gap-2 text-sm text-fg-secondary">
            <span className="w-3 h-3 rounded" style={{ backgroundColor: color }} />
            {provider.charAt(0).toUpperCase() + provider.slice(1)}
          </span>
        ))}
      </div>
    </div>
  )
}

export function KPIGrid({ data, loading }) {
  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="card animate-pulse">
            <div className="h-4 bg-border-primary rounded w-3/4 mb-2" />
            <div className="h-8 bg-border-primary rounded w-1/2" />
          </div>
        ))}
      </div>
    )
  }

  if (!data?.teams?.length) {
    const kpis = [
      { label: 'Total Items', value: '0', icon: '📊' },
      { label: 'GitHub Stars (avg)', value: '0', icon: '⭐' },
      { label: 'PyPI Downloads (week)', value: '0', icon: '📦' },
      { label: 'HN Points (avg)', value: '0', icon: '🔥' },
    ]

    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi, i) => (
          <div key={i} className="card group">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-fg-muted text-sm mb-1">{kpi.label}</p>
                <p className="text-2xl font-bold text-fg-primary">{kpi.value}</p>
              </div>
              <span className="text-3xl opacity-50 group-hover:opacity-100 transition-opacity">{kpi.icon}</span>
            </div>
          </div>
        ))}
      </div>
    )
  }

  const allProviders = data.teams.flatMap(t => t.providers)
  const totalItems = allProviders.reduce((sum, p) => sum + p.item_count, 0)
  const providerCounts = allProviders.reduce((acc, p) => {
    acc[p.provider] = (acc[p.provider] || 0) + p.item_count
    return acc
  }, {})

  const latestMetrics = allProviders.flatMap(p => Object.entries(p.latest_metrics || {}))
  const avgStars = latestMetrics
    .filter(([k]) => k === 'stars')
    .reduce((sum, [, v]) => sum + (v || 0), 0)
  const starCount = latestMetrics.filter(([k]) => k === 'stars').length
  const avgStarsDisplay = starCount ? Math.round(avgStars / starCount) : 0

  const latestDownloads = latestMetrics
    .filter(([k]) => k === 'downloads_last_week')
    .reduce((sum, [, v]) => sum + (v || 0), 0)

  const latestHNPoints = latestMetrics
    .filter(([k]) => k === 'hn_points')
    .reduce((sum, [, v]) => sum + (v || 0), 0)
  const hnCount = latestMetrics.filter(([k]) => k === 'hn_points').length
  const avgHNPoints = hnCount ? Math.round(latestHNPoints / hnCount) : 0

  const kpis = [
    { label: 'Total Items', value: totalItems.toLocaleString(), icon: '📊' },
    { label: 'GitHub Stars (avg)', value: avgStarsDisplay.toLocaleString(), icon: '⭐' },
    { label: 'PyPI Downloads (week)', value: latestDownloads.toLocaleString(), icon: '📦' },
    { label: 'HN Points (avg)', value: avgHNPoints.toLocaleString(), icon: '🔥' },
  ]

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {kpis.map((kpi, i) => (
        <div key={i} className="card group">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-fg-muted text-sm mb-1">{kpi.label}</p>
              <p className="text-2xl font-bold text-fg-primary">{kpi.value}</p>
            </div>
            <span className="text-3xl opacity-50 group-hover:opacity-100 transition-opacity">{kpi.icon}</span>
          </div>
        </div>
      ))}
    </div>
  )
}