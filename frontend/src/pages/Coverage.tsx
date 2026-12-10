import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CalendarCheck, Layers, Home, Sun, Sunrise, Sunset, MoonStar, Gauge, BadgeCheck, ListChecks, UserCheck } from 'lucide-react'
import { useCoverage } from '../hooks/backend/metrics'
import type { CoverageResult, OperatorScorecard, ScoreArea } from './data/types'
import { MetricCard, ProgressBar } from './ui/MetricCard'
import { Section, PageGrid, Loading, ErrorBox } from './ui/Section'
import { SimpleTable } from './ui/SimpleTable'
import { DonutChart } from './ui/DonutChart'
import { useDaysRange } from './ui/range'
import { pct, num, prettify } from './ui/format'
import { colorAt, tickStyle, tooltipStyle, tooltipItemStyle } from './ui/chartTheme'

export default function Coverage() {
  const { data, loading, error, trigger } = useCoverage({ cachePolicy: 'stale-while-revalidate' })
  const days = useDaysRange(trigger)

  if (error) return <ErrorBox message={`Failed to load coverage metrics: ${error}`} />
  if (loading && !data) return <Loading />
  const d = (data ?? null) as CoverageResult | null
  if (!d) return <Loading />

  const distChart = (rows: { label: string; accepted: number }[]) => (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
          <XAxis dataKey="label" tick={tickStyle} tickLine={false} />
          <YAxis tick={tickStyle} tickLine={false} width={36} />
          <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} />
          <Bar dataKey="accepted" name="Accepted" radius={[4, 4, 0, 0]}>
            {rows.map((_, i) => (
              <Cell key={i} fill={colorAt(i)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard
          label="Shift fill rate"
          value={pct(d.fillRate)}
          sub={`${num(d.filledShifts)} filled ÷ ${num(d.plannedShifts)} planned`}
          icon={CalendarCheck}
          tone={d.fillRate >= 0.9 ? 'good' : 'warn'}
        />
        <MetricCard
          label="Homes covered"
          value={num(d.diversity.homes)}
          sub={`Across ${num(d.diversity.accepted)} accepted episodes`}
          icon={Home}
        />
        <MetricCard label="Object categories" value={num(d.diversity.objects)} sub="Distinct objects collected" icon={Layers} />
        <MetricCard label="Lighting conditions" value={num(d.diversity.lighting)} sub="Distinct lighting setups" icon={Sun} />
      </div>

      <ScorecardSection sc={d.scorecard} />

      <Section
        title="Shift coverage"
        description="Filled vs planned operators across the three shifts — Morning, Evening and Overnight."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(d.byShift ?? []).map((s) => {
            const Icon = s.shift === 'morning' ? Sunrise : s.shift === 'evening' ? Sunset : MoonStar
            return (
              <div key={s.shift} className="rounded-md border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                    {prettify(s.shift)}
                  </span>
                  <span className="text-sm tabular-nums">{pct(s.fillRate, 0)}</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(s.fillRate, 1) * 100}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {num(s.filled)} filled of {num(s.planned)} planned
                </p>
              </div>
            )
          })}
        </div>
      </Section>

      <Section title="Task coverage vs. target" description="Usable episodes vs. prorated target by task — rebalance priorities where attainment lags.">
        <SimpleTable
          rows={d.taskCoverage}
          rowKey={(r) => r.task}
          columns={[
            { key: 'task', header: 'Task', render: (r) => prettify(r.task) },
            { key: 'accepted', header: 'Accepted', align: 'right', render: (r) => num(r.accepted) },
            { key: 'target', header: `Target (${days}d)`, align: 'right', render: (r) => num(r.target) },
            {
              key: 'attainment',
              header: 'Attainment',
              align: 'right',
              render: (r) => (
                <div className="flex items-center justify-end gap-2">
                  <ProgressBar value={r.attainment} className="w-20" />
                  <span className="w-12 text-right">{pct(r.attainment, 0)}</span>
                </div>
              ),
            },
          ]}
        />
      </Section>

      <PageGrid>
        <Section title="Episodes by home" description="Environment diversity across homes — narrow coverage means brittle models.">
          {distChart(d.byHome)}
        </Section>
        <Section title="Episodes by lighting" description="Distribution across lighting conditions.">
          {distChart(d.byLighting)}
        </Section>
      </PageGrid>

      <Section title="Episodes by object category" description="Distribution across object types, with the share of each category.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {distChart(d.byObject)}
          <DonutChart data={d.byObject.map((o) => ({ label: prettify(o.label), value: o.accepted }))} />
        </div>
      </Section>
    </div>
  )
}

const AREA_LABEL: Record<ScoreArea, string> = {
  productivity: 'Productivity',
  quality: 'Quality',
  adherence: 'Task adherence',
  attendance: 'Attendance',
}

const FLAG_STYLE = 'bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200'
const OK_STYLE = 'bg-emerald-100 text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-200'

function Score({ value, flagged, text }: { value: number | null; flagged: boolean; text?: string }) {
  if (value == null) return <span className="text-muted-foreground">—</span>
  return (
    <span className={flagged ? 'font-medium text-amber-600 dark:text-amber-400' : undefined}>{text ?? pct(value, 0)}</span>
  )
}

function ScorecardSection({ sc }: { sc: OperatorScorecard | undefined }) {
  if (!sc) return null
  const t = sc.team
  const f = sc.floors
  return (
    <Section
      title="Operator scorecard"
      description="Productivity, quality, task adherence and attendance per active operator. Highlighted values are below the coaching threshold."
    >
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard
          label="Productivity"
          value={`${num(t.productivity, 2)}/h`}
          sub="Accepted episodes per paid hour"
          icon={Gauge}
        />
        <MetricCard
          label="Quality"
          value={pct(t.quality)}
          sub="QA pass rate (accepted ÷ reviewed)"
          icon={BadgeCheck}
          tone={t.quality >= f.quality ? 'good' : 'warn'}
        />
        <MetricCard
          label="Task adherence"
          value={pct(t.adherence)}
          sub="SOP audits passed ÷ audited"
          icon={ListChecks}
          tone={t.adherence >= f.adherence ? 'good' : 'warn'}
        />
        <MetricCard
          label="Attendance"
          value={pct(t.attendance)}
          sub="Present ÷ scheduled shifts"
          icon={UserCheck}
          tone={t.attendance >= f.attendance ? 'good' : 'warn'}
        />
      </div>

      <p className="mt-4 mb-2 text-xs text-muted-foreground">
        {num(t.flagged)} of {num(t.operators)} operators need coaching in at least one area. Thresholds: productivity under{' '}
        {pct(f.productivity, 0)} of team average, quality under {pct(f.quality, 0)}, task adherence under {pct(f.adherence, 0)},
        attendance under {pct(f.attendance, 0)}.
      </p>

      <SimpleTable
        rows={sc.operators}
        rowKey={(r) => r.name}
        columns={[
          { key: 'name', header: 'Operator', render: (r) => r.name },
          {
            key: 'productivity',
            header: 'Productivity',
            align: 'right',
            render: (r) => (
              <Score
                value={r.productivity}
                flagged={r.flags.includes('productivity')}
                text={`${num(r.productivity, 2)}/h (${pct(r.productivityVsTeam, 0)})`}
              />
            ),
          },
          { key: 'quality', header: 'Quality', align: 'right', render: (r) => <Score value={r.quality} flagged={r.flags.includes('quality')} /> },
          {
            key: 'adherence',
            header: 'Task adherence',
            align: 'right',
            render: (r) => <Score value={r.adherence} flagged={r.flags.includes('adherence')} />,
          },
          {
            key: 'attendance',
            header: 'Attendance',
            align: 'right',
            render: (r) => <Score value={r.attendance} flagged={r.flags.includes('attendance')} />,
          },
          {
            key: 'focus',
            header: 'Coaching focus',
            render: (r) =>
              r.flags.length === 0 ? (
                <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${OK_STYLE}`}>On track</span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {r.flags.map((a) => (
                    <span key={a} className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${FLAG_STYLE}`}>
                      {AREA_LABEL[a]}
                    </span>
                  ))}
                </div>
              ),
          },
        ]}
      />
    </Section>
  )
}
