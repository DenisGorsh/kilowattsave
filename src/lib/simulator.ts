/**
 * KilowattSave — In-memory simulator for Vercel deployment.
 * Generates realistic restaurant power consumption data on every API call.
 * No database needed — all state is computed from the current time.
 */

const TARIFF_TIERS = [
  { from: 0, to: 2000, rate: 0.08 },
  { from: 2000, to: 4000, rate: 0.09 },
  { from: 4000, to: 6000, rate: 0.10 },
  { from: 6000, to: Infinity, rate: 0.12 },
];

interface Device {
  id: number;
  name: string;
  breaker: number;
  type: string;
  ratedW: number;
  critical: boolean;
  zone: string;
  zoneColor: string;
  state: string;
}

const DEVICES: Device[] = [
  { id: 1, name: "Main Oven", breaker: 1, type: "oven", ratedW: 8000, critical: false, zone: "Kitchen", zoneColor: "#EF4444", state: "on" },
  { id: 2, name: "Deep Fryer", breaker: 2, type: "fryer", ratedW: 5000, critical: false, zone: "Kitchen", zoneColor: "#EF4444", state: "on" },
  { id: 3, name: "Exhaust Hood", breaker: 3, type: "exhaust", ratedW: 1500, critical: false, zone: "Kitchen", zoneColor: "#EF4444", state: "on" },
  { id: 4, name: "Prep Station Lights", breaker: 4, type: "lighting", ratedW: 400, critical: false, zone: "Kitchen", zoneColor: "#EF4444", state: "on" },
  { id: 5, name: "Walk-in Fridge", breaker: 5, type: "fridge", ratedW: 1200, critical: true, zone: "Cold Storage", zoneColor: "#3B82F6", state: "on" },
  { id: 6, name: "Walk-in Freezer", breaker: 6, type: "freezer", ratedW: 2000, critical: true, zone: "Cold Storage", zoneColor: "#3B82F6", state: "on" },
  { id: 7, name: "Display Cooler", breaker: 7, type: "fridge", ratedW: 600, critical: true, zone: "Cold Storage", zoneColor: "#3B82F6", state: "on" },
  { id: 8, name: "Hall AC Unit 1", breaker: 8, type: "ac", ratedW: 3500, critical: false, zone: "Dining Hall", zoneColor: "#10B981", state: "on" },
  { id: 9, name: "Hall AC Unit 2", breaker: 9, type: "ac", ratedW: 3500, critical: false, zone: "Dining Hall", zoneColor: "#10B981", state: "on" },
  { id: 10, name: "Hall Lighting", breaker: 10, type: "lighting", ratedW: 800, critical: false, zone: "Dining Hall", zoneColor: "#10B981", state: "on" },
  { id: 11, name: "Background Music", breaker: 11, type: "other", ratedW: 200, critical: false, zone: "Dining Hall", zoneColor: "#10B981", state: "on" },
  { id: 12, name: "Office AC", breaker: 12, type: "ac", ratedW: 2000, critical: false, zone: "Back Office", zoneColor: "#F59E0B", state: "on" },
  { id: 13, name: "POS + Router", breaker: 13, type: "it", ratedW: 300, critical: true, zone: "Back Office", zoneColor: "#F59E0B", state: "on" },
  { id: 14, name: "Sign Lighting", breaker: 14, type: "lighting", ratedW: 500, critical: false, zone: "Exterior", zoneColor: "#8B5CF6", state: "on" },
  { id: 15, name: "Terrace AC", breaker: 15, type: "ac", ratedW: 4000, critical: false, zone: "Exterior", zoneColor: "#8B5CF6", state: "on" },
];

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 49297;
  return x - Math.floor(x);
}

function occupancy(h: number): number {
  if (h < 7) return 0;
  if (h < 10) return 0.1;
  if (h < 11) return 0.3;
  if (h < 14) return 0.6 + 0.3 * Math.sin(((h - 11) / 3) * Math.PI);
  if (h < 17) return 0.2;
  if (h < 18) return 0.4;
  if (h < 22) return 0.7 + 0.25 * Math.sin(((h - 18) / 4) * Math.PI);
  if (h < 23) return 0.3;
  return 0;
}

function outdoorTemp(h: number): number {
  return 32 + 8 * Math.sin(((h - 9) / 24) * 2 * Math.PI);
}

function simulatePower(device: Device, h: number, seed: number): number {
  const occ = occupancy(h);
  const temp = outdoorTemp(h);
  const noise = seededRandom(seed) * 0.2 - 0.1;
  let base = 0;

  switch (device.type) {
    case "oven":
      base = (9 <= h && h < 14) || (17 <= h && h < 22) ? device.ratedW * (0.4 + 0.5 * occ) : h >= 8 && h < 9 ? device.ratedW * 0.3 : 0;
      break;
    case "fryer":
      base = (10 <= h && h < 14) || (17 <= h && h < 22) ? device.ratedW * (0.3 + 0.6 * occ) : 0;
      break;
    case "exhaust":
      base = 9 <= h && h < 23 ? device.ratedW * (0.3 + 0.5 * occ) : 0;
      break;
    case "fridge":
    case "freezer":
      base = seededRandom(seed + device.id) < 0.6 + 0.2 * occ ? device.ratedW * 0.85 : device.ratedW * 0.05;
      break;
    case "ac":
      if (7 <= h && h < 23.5) {
        const tf = Math.max(0, (temp - 24) / 20);
        base = device.ratedW * (0.3 + 0.5 * tf + 0.2 * occ);
      } else {
        base = device.ratedW * 0.1;
      }
      break;
    case "lighting":
      base = 7 <= h && h < 23.5 ? device.ratedW * (0.5 + 0.4 * occ) : device.ratedW * 0.05;
      break;
    case "it":
      base = device.ratedW * 0.9;
      break;
    default:
      base = 8 <= h && h < 23 ? device.ratedW * (0.2 + 0.5 * occ) : 0;
  }

  return Math.max(0, base * (1 + noise));
}

function getTariffRate(kwh: number): number {
  for (const tier of TARIFF_TIERS) {
    if (kwh >= tier.from && kwh < tier.to) return tier.rate;
  }
  return TARIFF_TIERS[TARIFF_TIERS.length - 1].rate;
}

function getTariffTier(kwh: number): number {
  for (let i = 0; i < TARIFF_TIERS.length; i++) {
    if (kwh >= TARIFF_TIERS[i].from && kwh < TARIFF_TIERS[i].to) return i + 1;
  }
  return TARIFF_TIERS.length;
}

export function getDashboard() {
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  const seed = Math.floor(now.getTime() / 5000); // changes every 5s

  const zones: Record<string, { name: string; color: string; power_w: number; cost_usd: number; devices: any[] }> = {};

  let totalPower = 0;
  // Estimate cumulative kWh for today
  const hoursElapsed = h;
  const avgPowerKw = 18; // rough daily average for this restaurant
  const estimatedKwh = avgPowerKw * hoursElapsed;

  for (const d of DEVICES) {
    const power = Math.round(simulatePower(d, h, seed + d.id) * 10) / 10;
    totalPower += power;

    if (!zones[d.zone]) {
      zones[d.zone] = { name: d.zone, color: d.zoneColor, power_w: 0, cost_usd: 0, devices: [] };
    }
    zones[d.zone].power_w += power;
    zones[d.zone].devices.push({
      id: d.id, name: d.name, type: d.type, power_w: power, state: d.state, is_critical: d.critical,
    });
  }

  const rate = getTariffRate(estimatedKwh);
  const totalCost = estimatedKwh * rate;

  const zoneList = Object.values(zones)
    .sort((a, b) => b.power_w - a.power_w)
    .map(z => ({ ...z, power_w: Math.round(z.power_w * 10) / 10, cost_usd: Math.round(z.power_w / totalPower * totalCost * 100) / 100 }));

  return {
    client: "Al Dente Ristorante",
    total_power_w: Math.round(totalPower * 10) / 10,
    total_kwh_today: Math.round(estimatedKwh * 100) / 100,
    total_cost_usd: Math.round(totalCost * 100) / 100,
    tariff_rate_usd: rate,
    tariff_tier: getTariffTier(estimatedKwh),
    zones: zoneList,
    timestamp: now.toISOString(),
  };
}

export function getHourlyConsumption() {
  const now = new Date();
  const currentHour = now.getHours();
  const points = [];

  for (let hr = 0; hr <= currentHour; hr++) {
    let totalW = 0;
    const seed = hr * 1000 + now.getDate() * 100;
    for (const d of DEVICES) {
      totalW += simulatePower(d, hr + 0.5, seed + d.id);
    }
    const dateStr = now.toISOString().split("T")[0];
    points.push({
      hour: `${dateStr} ${String(hr).padStart(2, "0")}:00`,
      avg_power_w: Math.round(totalW),
      cost_usd: Math.round(totalW / 1000 * getTariffRate(hr * 18) * 100) / 100,
    });
  }
  return points;
}

export function getTariff() {
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  const estimatedKwh = 18 * h;
  const tierIdx = getTariffTier(estimatedKwh) - 1;
  const tier = TARIFF_TIERS[tierIdx];
  const nextTier = tierIdx + 1 < TARIFF_TIERS.length ? TARIFF_TIERS[tierIdx + 1] : null;

  return {
    total_kwh: Math.round(estimatedKwh * 100) / 100,
    current_tier: { tier: tierIdx + 1, rate_usd: tier.rate, from_kwh: tier.from, to_kwh: tier.to === Infinity ? null : tier.to },
    next_tier: nextTier ? { tier: tierIdx + 2, rate_usd: nextTier.rate, threshold_kwh: nextTier.from, remaining_kwh: Math.round((nextTier.from - estimatedKwh) * 10) / 10 } : null,
    tiers: TARIFF_TIERS.map(t => ({ ...t, to_kwh: t.to === Infinity ? "inf" : t.to })),
  };
}

export function getAlerts() {
  const now = new Date();
  const alerts = [];
  const seed = now.getDate() * 100;

  if (seededRandom(seed + 1) > 0.5) {
    alerts.push({ id: 1, type: "spike", severity: "warning", message: "Walk-in Fridge drawing 2,650W - 120% above baseline (1,200W)", is_read: false, created_at: new Date(now.getTime() - 3600000).toISOString() });
  }
  if (seededRandom(seed + 2) > 0.4) {
    alerts.push({ id: 2, type: "idle_waste", severity: "warning", message: "Exhaust Hood running at 1,050W after closing hours (23:00-08:00)", is_read: false, created_at: new Date(now.getTime() - 7200000).toISOString() });
  }
  if (seededRandom(seed + 3) > 0.6) {
    alerts.push({ id: 3, type: "tier_warning", severity: "critical", message: "Approaching Tier 3 threshold — 180 kWh remaining at current rate", is_read: false, created_at: new Date(now.getTime() - 1800000).toISOString() });
  }
  if (seededRandom(seed + 4) > 0.3) {
    alerts.push({ id: 4, type: "anomaly", severity: "info", message: "Hall AC Unit 2 drawing 15% more than Unit 1 — possible filter issue", is_read: true, created_at: new Date(now.getTime() - 86400000).toISOString() });
  }
  if (seededRandom(seed + 5) > 0.5) {
    alerts.push({ id: 5, type: "spike", severity: "warning", message: "POS System + Router drawing 668W - spike detected", is_read: false, created_at: new Date(now.getTime() - 5400000).toISOString() });
  }
  return alerts;
}

export function getRecommendations() {
  return [
    { id: 1, category: "schedule", title: "Turn off Outdoor AC after 23:00", description: "Terrace AC (Breaker 15) runs at 2,800W until midnight but terrace closes at 22:30. Auto-off at 23:00 saves ~1.5h of cooling per night.", potential_saving_usd: 47, status: "pending", created_at: new Date().toISOString() },
    { id: 2, category: "schedule", title: "Delay kitchen preheat to 09:30", description: "Main oven preheats at 08:00 but first orders at 10:30. Moving preheat saves 90min of 8kW draw daily.", potential_saving_usd: 34, status: "pending", created_at: new Date().toISOString() },
    { id: 3, category: "behavior", title: "Exhaust hood left running overnight (3x this month)", description: "Mar 5, 12, 19 the exhaust ran 23:00-08:00. Each incident costs ~$1.60. Add auto-off rule at 23:30.", potential_saving_usd: 5, status: "pending", created_at: new Date().toISOString() },
    { id: 4, category: "behavior", title: "Hall lights at full brightness during low occupancy", description: "14:00-17:00 hall occupancy 15% but lights at 100%. Dim to 50% during afternoon lull.", potential_saving_usd: 12, status: "pending", created_at: new Date().toISOString() },
    { id: 5, category: "tariff", title: "Approaching Tier 3 early this month", description: "On pace to cross 4,000 kWh by day 22 instead of 28. Reduce 8% for 6 days to stay in Tier 2.", potential_saving_usd: 18, status: "pending", created_at: new Date().toISOString() },
    { id: 6, category: "tariff", title: "Shift dishwasher to off-peak hours", description: "Running during lunch rush adds 3kW to peak. Move heavy cycles to 15:00-17:00.", potential_saving_usd: 8, status: "pending", created_at: new Date().toISOString() },
    { id: 7, category: "equipment", title: "Walk-in Fridge compressor cycling abnormally", description: "Cycling ON/OFF every 8min instead of 15min. Likely worn door seal or dirty coils. Cleaning costs ~$50, saves ~$22/mo.", potential_saving_usd: 22, status: "pending", created_at: new Date().toISOString() },
    { id: 8, category: "equipment", title: "Hall AC Unit 2 drawing 15% more than Unit 1", description: "Unit 2 averages 4,025W vs Unit 1 at 3,500W. Needs filter cleaning or refrigerant check. Service: ~$80.", potential_saving_usd: 15, status: "pending", created_at: new Date().toISOString() },
    { id: 9, category: "equipment", title: "Replace sign lighting with LED", description: "Facade sign draws 500W for 12h/day. LED equivalent: 120W. Cost: ~$300, payback: 27 days.", potential_saving_usd: 11, status: "pending", created_at: new Date().toISOString() },
    { id: 10, category: "schedule", title: "Office AC running on weekends", description: "Back office AC (2kW) runs Sat/Sun when empty. Weekend off-schedule saves 32h/mo.", potential_saving_usd: 19, status: "pending", created_at: new Date().toISOString() },
  ];
}
