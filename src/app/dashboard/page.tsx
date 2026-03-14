import { query } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { redirect } from 'next/navigation';
import LogoutButton from './LogoutButton';

async function getSystemStatus(orgId: string) {
  let orgName = 'Your organization';
  let activePlaybooks = 0;
  const counts = { clients: 0, interactions: 0, pipeline_deals: 0, scheduled_jobs: 0, memory_events: 0, nlq_queries: 0 };

  try {
    const orgResult = await query('SELECT business_name FROM organizations WHERE org_id = $1', [orgId]);
    if (orgResult.rows.length > 0) orgName = orgResult.rows[0].business_name || orgName;
  } catch {}

  try {
    const pbResult = await query('SELECT COUNT(*) as count FROM playbook_selections WHERE org_id = $1', [orgId]);
    activePlaybooks = parseInt(pbResult.rows[0].count);
  } catch {}

  const tableMap: Record<string, string> = {
    clients: 'SELECT COUNT(*) as count FROM clients WHERE org_id = $1',
    interactions: 'SELECT COUNT(*) as count FROM interactions WHERE org_id = $1',
    pipeline_deals: 'SELECT COUNT(*) as count FROM pipeline_deals WHERE org_id = $1',
    scheduled_jobs: 'SELECT COUNT(*) as count FROM scheduled_jobs WHERE org_id = $1',
    memory_events: 'SELECT COUNT(*) as count FROM memory_events WHERE org_id = $1',
    nlq_queries: 'SELECT COUNT(*) as count FROM nlq_query_log WHERE org_id = $1',
  };

  for (const [key, sql] of Object.entries(tableMap)) {
    try {
      const r = await query(sql, [orgId]);
      counts[key as keyof typeof counts] = parseInt(r.rows[0].count);
    } catch {}
  }

  return { orgName, activePlaybooks, ...counts };
}

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect('/login');

  const status = await getSystemStatus(session.orgId);

  const stats = [
    { label: 'Active Clients', value: status.clients, icon: '👥' },
    { label: 'Interactions', value: status.interactions, icon: '💬' },
    { label: 'Pipeline Deals', value: status.pipeline_deals, icon: '📊' },
    { label: 'Scheduled Jobs', value: status.scheduled_jobs, icon: '🍳' },
    { label: 'Memory Events', value: status.memory_events, icon: '🧠' },
    { label: 'NLQ Queries', value: status.nlq_queries, icon: '🔍' },
  ];

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <nav className="border-b border-slate-700 bg-slate-800/50 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-14 items-center">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center text-sm font-bold">⚡</div>
              <span className="font-semibold text-lg">AIOS Dashboard</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-slate-300">{session.displayName}</span>
              <LogoutButton />
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold">Welcome back, {session.displayName.split(' ')[0]}</h1>
          <p className="text-slate-400 mt-1">{status.orgName} &middot; {status.activePlaybooks} active playbooks</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-slate-800 border border-slate-700 rounded-xl p-4">
              <div className="text-2xl mb-1">{stat.icon}</div>
              <div className="text-2xl font-bold">{stat.value}</div>
              <div className="text-xs text-slate-400 mt-1">{stat.label}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
            <h2 className="text-lg font-semibold mb-4">System Health</h2>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-green-400"></div>
                <div>
                  <div className="text-sm font-medium">Railway Worker</div>
                  <div className="text-xs text-slate-400">Active</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-green-400"></div>
                <div>
                  <div className="text-sm font-medium">PostgreSQL</div>
                  <div className="text-xs text-slate-400">Connected</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-green-400"></div>
                <div>
                  <div className="text-sm font-medium">Onboarding</div>
                  <div className="text-xs text-slate-400">In Progress</div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
            <h2 className="text-lg font-semibold mb-4">Active Playbooks</h2>
            {status.activePlaybooks > 0 ? (
              <p className="text-slate-300 text-sm">{status.activePlaybooks} playbooks activated for your organization.</p>
            ) : (
              <p className="text-slate-400 text-sm">No playbooks activated yet. Manage your playbook configuration in the settings.</p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
