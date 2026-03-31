"use client";

import { useEffect, useState, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area, CartesianGrid,
} from "recharts";

// ── Types ────────────────────────────────────────────────────

interface ZoneData {
  name: string;
  color: string;
  power_w: number;
  cost_usd: number;
  devices: { id: number; name: string; type: string; power_w: number; state: string; is_critical: boolean }[];
}

interface Dashboard {
  client: string;
  total_power_w: number;
  total_kwh_today: number;
  total_cost_usd: number;
  tariff_rate_usd: number;
  tariff_tier: number;
  zones: ZoneData[];
  timestamp: string | null;
}

interface AlertItem {
  id: number;
  type: string;
  severity: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface HourlyPoint {
  hour: string;
  avg_power_w: number;
  cost_usd: number;
}

interface RecommendationItem {
  id: number;
  category: string;
  title: string;
  description: string;
  potential_saving_usd: number;
  status: string;
  created_at: string;
}

interface TariffInfo {
  total_kwh: number;
  current_tier: { tier: number; rate_usd: number; from_kwh: number; to_kwh: number | null } | null;
  next_tier: { tier: number; rate_usd: number; threshold_kwh: number; remaining_kwh: number } | null;
}

// ── Helpers ──────────────────────────────────────────────────

function fmt(n: number): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function fmtUsd(n: number): string {
  return "$" + n.toFixed(2);
}

const SEVERITY_COLORS: Record<string, string> = {
  info: "bg-blue-500/20 text-blue-400",
  warning: "bg-amber-500/20 text-amber-400",
  critical: "bg-red-500/20 text-red-400",
};

// ── Component ────────────────────────────────────────────────

export default function DashboardPage() {
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [hourly, setHourly] = useState<HourlyPoint[]>([]);
  const [tariff, setTariff] = useState<TariffInfo | null>(null);
  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [dRes, aRes, hRes, tRes, rRes] = await Promise.all([
        fetch("/api/dashboard"),
        fetch("/api/alerts?limit=20"),
        fetch("/api/consumption/hourly?hours=24"),
        fetch("/api/tariff"),
        fetch("/api/recommendations"),
      ]);
      if (!dRes.ok) throw new Error(`Dashboard: ${dRes.status}`);
      setDash(await dRes.json());
      setAlerts(await aRes.json());
      setHourly(await hRes.json());
      setTariff(await tRes.json());
      setRecs(await rRes.json());
      setError(null);
    } catch (e: any) {
      setError(e.message || "Failed to fetch data");
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 5000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  if (error && !dash) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="text-4xl mb-4">&#9889;</div>
          <p className="text-xl text-gray-400 mb-2">KilowattSave</p>
          <p className="text-red-400 text-sm">{error}</p>
          <p className="text-gray-500 text-xs mt-2">Start the backend: cd backend && python main.py</p>
        </div>
      </div>
    );
  }

  if (!dash) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500 animate-pulse text-lg">Loading...</div>
      </div>
    );
  }

  const activeZone = selectedZone ? dash.zones.find(z => z.name === selectedZone) : null;

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="bg-gray-900 border-b border-gray-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">&#9889;</span>
            <div>
              <h1 className="text-xl font-bold text-white">KilowattSave</h1>
              <p className="text-xs text-gray-500">{dash.client}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {dash.timestamp && (
              <span className="text-xs text-gray-500">
                {new Date(dash.timestamp).toLocaleTimeString()}
              </span>
            )}
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" title="Live" />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* ── KPI Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Total Power"
            value={`${fmt(dash.total_power_w)} W`}
            sub={`${fmt(dash.total_power_w / 1000)} kW`}
            color="text-yellow-400"
          />
          <KpiCard
            label="Today's Cost"
            value={fmtUsd(dash.total_cost_usd)}
            sub={`${fmt(dash.total_kwh_today)} kWh`}
            color="text-green-400"
          />
          <KpiCard
            label="Tariff Rate"
            value={`${fmtUsd(dash.tariff_rate_usd)}/kWh`}
            sub={`Tier ${dash.tariff_tier}`}
            color="text-blue-400"
          />
          <KpiCard
            label="Next Tier In"
            value={tariff?.next_tier ? `${fmt(tariff.next_tier.remaining_kwh)} kWh` : "Top tier"}
            sub={tariff?.next_tier ? `${fmtUsd(tariff.next_tier.rate_usd)}/kWh` : ""}
            color={tariff?.next_tier && tariff.next_tier.remaining_kwh < 200 ? "text-red-400" : "text-gray-400"}
          />
        </div>

        {/* ── Charts Row ── */}
        <div className="grid lg:grid-cols-3 gap-4">
          {/* Hourly consumption chart */}
          <div className="lg:col-span-2 bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h2 className="text-sm font-medium text-gray-400 mb-3">Power Consumption (24h)</h2>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={hourly}>
                <defs>
                  <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FBBF24" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#FBBF24" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis
                  dataKey="hour"
                  tickFormatter={(v: string) => v.split(" ")[1] || v}
                  tick={{ fill: "#9CA3AF", fontSize: 10 }}
                />
                <YAxis tick={{ fill: "#9CA3AF", fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ background: "#1F2937", border: "1px solid #374151", borderRadius: 8 }}
                  labelStyle={{ color: "#9CA3AF" }}
                  formatter={(v) => [`${fmt(Number(v))} W`, "Avg Power"]}
                />
                <Area type="monotone" dataKey="avg_power_w" stroke="#FBBF24" fill="url(#powerGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Zone pie chart */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h2 className="text-sm font-medium text-gray-400 mb-3">By Zone</h2>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={dash.zones}
                  dataKey="power_w"
                  nameKey="name"
                  cx="50%" cy="50%"
                  innerRadius={50} outerRadius={80}
                  paddingAngle={2}
                  onClick={(d: any) => setSelectedZone(d.name === selectedZone ? null : d.name)}
                  className="cursor-pointer"
                >
                  {dash.zones.map((z) => (
                    <Cell
                      key={z.name}
                      fill={z.color}
                      stroke={z.name === selectedZone ? "#fff" : "transparent"}
                      strokeWidth={2}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: "#1F2937", border: "1px solid #374151", borderRadius: 8 }}
                  formatter={(v) => [`${fmt(Number(v))} W`, ""]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap gap-2 mt-2 justify-center">
              {dash.zones.map(z => (
                <button
                  key={z.name}
                  onClick={() => setSelectedZone(z.name === selectedZone ? null : z.name)}
                  className={`text-[10px] px-2 py-0.5 rounded-full border transition-all ${
                    z.name === selectedZone
                      ? "border-white text-white"
                      : "border-gray-700 text-gray-500 hover:text-gray-300"
                  }`}
                >
                  <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: z.color }} />
                  {z.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ── Zone / Device Detail ── */}
        <div className="grid lg:grid-cols-2 gap-4">
          {/* Device list */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h2 className="text-sm font-medium text-gray-400 mb-3">
              {activeZone ? `${activeZone.name} Devices` : "All Devices"}
            </h2>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {(activeZone ? activeZone.devices : dash.zones.flatMap(z => z.devices)).map(d => (
                <div
                  key={d.id}
                  className="flex items-center justify-between bg-gray-800/50 rounded px-3 py-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <DeviceIcon type={d.type} />
                    <div className="min-w-0">
                      <p className="text-sm text-gray-200 truncate">{d.name}</p>
                      <p className="text-[10px] text-gray-500">{d.type}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-mono text-yellow-400">{fmt(d.power_w)}W</span>
                    {d.is_critical ? (
                      <span className="text-[9px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded">CRITICAL</span>
                    ) : (
                      <button
                        onClick={async () => {
                          const action = d.state === "on" ? "off" : "on";
                          await fetch(`/api/devices/${d.id}/control?action=${action}`, { method: "POST" });
                          fetchAll();
                        }}
                        className={`text-[10px] px-2 py-1 rounded border transition-colors ${
                          d.state === "on"
                            ? "border-green-600 text-green-400 hover:bg-green-600/20"
                            : "border-gray-600 text-gray-500 hover:bg-gray-600/20"
                        }`}
                      >
                        {d.state.toUpperCase()}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Alerts */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h2 className="text-sm font-medium text-gray-400 mb-3">
              Alerts
              {alerts.length > 0 && (
                <span className="ml-2 bg-amber-500/20 text-amber-400 text-[10px] px-1.5 py-0.5 rounded-full">
                  {alerts.length}
                </span>
              )}
            </h2>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {alerts.length === 0 ? (
                <p className="text-gray-600 text-sm text-center py-8">No alerts yet</p>
              ) : (
                alerts.map(a => (
                  <div
                    key={a.id}
                    className={`rounded px-3 py-2 ${SEVERITY_COLORS[a.severity] || "bg-gray-800"}`}
                  >
                    <p className="text-sm">{a.message}</p>
                    <p className="text-[10px] opacity-60 mt-0.5">
                      {new Date(a.created_at).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ── Tariff Tracker ── */}
        {tariff?.current_tier && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h2 className="text-sm font-medium text-gray-400 mb-3">Tariff Tracker</h2>
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <div className="flex justify-between text-xs text-gray-500 mb-1">
                  <span>{fmt(tariff.total_kwh)} kWh used</span>
                  {tariff.next_tier && <span>{fmt(tariff.next_tier.threshold_kwh)} kWh threshold</span>}
                </div>
                <div className="h-3 bg-gray-800 rounded-full overflow-hidden">
                  {tariff.current_tier.to_kwh ? (
                    <div
                      className={`h-full rounded-full transition-all ${
                        tariff.next_tier && tariff.next_tier.remaining_kwh < 200
                          ? "bg-red-500"
                          : tariff.next_tier && tariff.next_tier.remaining_kwh < 500
                            ? "bg-amber-500"
                            : "bg-green-500"
                      }`}
                      style={{
                        width: `${Math.min(100, (tariff.total_kwh / tariff.current_tier.to_kwh) * 100)}%`,
                      }}
                    />
                  ) : (
                    <div className="h-full w-full bg-red-500 rounded-full" />
                  )}
                </div>
              </div>
              {tariff.next_tier && (
                <div className="text-right">
                  <p className={`text-lg font-bold ${
                    tariff.next_tier.remaining_kwh < 200 ? "text-red-400" : "text-gray-300"
                  }`}>
                    {fmt(tariff.next_tier.remaining_kwh)} kWh
                  </p>
                  <p className="text-[10px] text-gray-500">until {fmtUsd(tariff.next_tier.rate_usd)}/kWh</p>
                </div>
              )}
            </div>
          </div>
        )}
        {/* ── Optimization Recommendations ── */}
        {recs.length > 0 && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-medium text-gray-400">
                Optimization Recommendations
                <span className="ml-2 bg-emerald-500/20 text-emerald-400 text-[10px] px-1.5 py-0.5 rounded-full">
                  {recs.length}
                </span>
              </h2>
              <span className="text-sm text-emerald-400 font-bold">
                {fmtUsd(recs.reduce((s, r) => s + r.potential_saving_usd, 0))}/mo potential savings
              </span>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {recs.map(r => (
                <div
                  key={r.id}
                  className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50 hover:border-gray-600 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{CAT_ICONS[r.category] || "\uD83D\uDCA1"}</span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full uppercase tracking-wider font-medium ${CAT_COLORS[r.category] || "bg-gray-700 text-gray-400"}`}>
                        {r.category}
                      </span>
                    </div>
                    <span className="text-sm font-bold text-emerald-400 whitespace-nowrap">
                      {fmtUsd(r.potential_saving_usd)}/mo
                    </span>
                  </div>
                  <h3 className="text-sm font-medium text-gray-200 mb-1">{r.title}</h3>
                  <p className="text-xs text-gray-500 leading-relaxed">{r.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

const CAT_ICONS: Record<string, string> = {
  schedule: "\u23F0",     // alarm clock
  behavior: "\uD83D\uDC64", // person
  tariff: "\uD83D\uDCB0",   // money bag
  equipment: "\uD83D\uDD27", // wrench
};

const CAT_COLORS: Record<string, string> = {
  schedule: "bg-blue-500/20 text-blue-400",
  behavior: "bg-purple-500/20 text-purple-400",
  tariff: "bg-amber-500/20 text-amber-400",
  equipment: "bg-orange-500/20 text-orange-400",
};

// ── Sub-components ───────────────────────────────────────────

function KpiCard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
      <p className="text-xs text-gray-600 mt-0.5">{sub}</p>
    </div>
  );
}

const DEVICE_ICONS: Record<string, string> = {
  ac: "\u2744\uFE0F",      // snowflake
  fridge: "\u2744\uFE0F",
  freezer: "\u2744\uFE0F",
  oven: "\uD83D\uDD25",    // fire
  fryer: "\uD83D\uDD25",
  exhaust: "\uD83C\uDF2C\uFE0F", // wind
  lighting: "\uD83D\uDCA1", // bulb
  it: "\uD83D\uDCBB",      // laptop
  other: "\uD83D\uDD0C",   // plug
};

function DeviceIcon({ type }: { type: string }) {
  return <span className="text-lg">{DEVICE_ICONS[type] || "\uD83D\uDD0C"}</span>;
}
