import type { Category, CategorizedTx } from './types';
import type { IconName } from './icons';

export interface Ranked {
  name: string;
  total: number;
  count: number;
}

export interface Personality {
  title: string;
  icon: IconName;
  description: string;
}

export interface Stats {
  firstName: string;
  bank: string;
  start: string;
  end: string;
  days: number;
  months: number;
  txCount: number;
  outCount: number;
  taxCount: number;
  totalOut: number;
  totalIn: number;
  net: number;
  ownMoved: number;
  saved: number;
  byCategory: { cat: Category; total: number; count: number; share: number }[];
  topMerchants: Ranked[];
  topPeople: Ranked[];
  topSenders: Ranked[];
  weekday: number[];
  hours: number[];
  peakHour: number;
  peakWeekday: number;
  byMonth: { key: string; label: string; total: number }[];
  biggest: { who: string; amount: number; iso: string } | null;
  minBalance: { amount: number; iso: string };
  maxBalance: { amount: number; iso: string };
  endBalance: number;
  micro: { count: number; total: number };
  taxes: number;
  fees: number;
  subs: { total: number; count: number; services: string[] };
  atm: { total: number; count: number };
  streak: number;
  dailyAvg: number;
  personality: Personality;
}

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const round = (n: number) => Math.round(n * 100) / 100;

function rank(txs: CategorizedTx[], limit = 5): Ranked[] {
  const m = new Map<string, Ranked>();
  for (const t of txs) {
    const r = m.get(t.who) ?? { name: t.who, total: 0, count: 0 };
    r.total += Math.abs(t.amount);
    r.count++;
    m.set(t.who, r);
  }
  return [...m.values()]
    .map((r) => ({ ...r, total: round(r.total) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

function dayKey(iso: string) {
  return iso.slice(0, 10);
}

export function firstNameFrom(holder: string): string {
  const parts = holder.trim().split(/\s+/);
  const name = parts[2] ?? parts[0] ?? '';
  return name ? name[0].toUpperCase() + name.slice(1).toLowerCase() : 'Tú';
}

function pickPersonality(s: Omit<Stats, 'personality'>): Personality {
  const share = (c: Category) => s.byCategory.find((b) => b.cat === c)?.share ?? 0;
  const microShare = s.micro.count / Math.max(1, s.txCount);
  if (s.net > 0 && s.totalOut > 0 && s.net / s.totalIn > 0.2)
    return { title: 'Ahorrador Ninja', icon: 'sword', description: 'Entró más de lo que salió. Nadie sabe cómo lo hiciste, ni tu banco.' };
  if (share('transferencias') > 0.3)
    return { title: 'El Banco Humano', icon: 'bank', description: 'Tus panas no necesitan préstamos: te tienen a ti. Cobras 0% de interés y 100% de cariño.' };
  if (share('suscripciones') + share('impuestos') > 0.18)
    return { title: 'Suscriptor Serial', icon: 'device-mobile', description: 'Si existe una app con prueba gratis, tú ya la estás pagando.' };
  if (share('super') > 0.25)
    return { title: 'Realeza del Súper', icon: 'crown', description: 'Conoces los pasillos mejor que los empleados. El carrito ya sabe tu nombre.' };
  if (share('comida') > 0.2)
    return { title: 'Gourmet de Bolsillo', icon: 'fork-knife', description: 'Tu plata tiene sabor a fritada, café y "solo un antojito".' };
  if (share('retiros') > 0.25)
    return { title: 'Efectivo Old School', icon: 'money', description: 'Cajero automático: tu mejor amigo. Las tarjetas son para los débiles.' };
  if (microShare > 0.45)
    return { title: 'Hormiga Profesional', icon: 'bug', description: 'De $1 en $1 armaste un imperio... de gastos.' };
  return { title: 'Equilibrista Financiero', icon: 'scales', description: 'Un poquito de todo, mucho de nada. Vives al filo, pero con estilo.' };
}

export function computeStats(txs: CategorizedTx[], holder: string, bank: string): Stats {
  const sorted = txs.slice().sort((a, b) => a.date.getTime() - b.date.getTime());
  const real = sorted.filter((t) => t.category !== 'propias' && t.category !== 'ahorro');
  const out = real.filter((t) => t.amount < 0);
  const income = real.filter((t) => t.category === 'ingresos');

  const totalOutRaw = out.reduce((s, t) => s - t.amount, 0);
  // Tax refunds & reversals reduce outflow.
  const refunds = real.filter((t) => t.amount > 0 && t.category !== 'ingresos').reduce((s, t) => s + t.amount, 0);
  const totalOut = round(totalOutRaw - refunds);
  const totalIn = round(income.reduce((s, t) => s + t.amount, 0));

  const catMap = new Map<Category, { total: number; count: number }>();
  for (const t of real) {
    if (t.category === 'ingresos') continue;
    const c = catMap.get(t.category) ?? { total: 0, count: 0 };
    c.total -= t.amount;
    if (t.amount < 0) c.count++;
    catMap.set(t.category, c);
  }
  const byCategory = [...catMap.entries()]
    .map(([cat, v]) => ({ cat, total: round(v.total), count: v.count, share: totalOut ? v.total / totalOut : 0 }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);

  const merchantCats: Category[] = ['super', 'comida', 'ocio', 'transporte', 'suscripciones', 'otros'];
  const topMerchants = rank(out.filter((t) => merchantCats.includes(t.category) && t.who !== 'Comercio sin nombre'));
  const topPeople = rank(out.filter((t) => t.category === 'transferencias'));
  const topSenders = rank(income.filter((t) => /transf|transferencia|deuna/i.test(t.concept) && t.who !== 'Transferencia por internet'));

  const weekday = Array(7).fill(0);
  const hours = Array(24).fill(0);
  for (const t of out) {
    weekday[t.date.getDay()] += -t.amount;
    hours[t.date.getHours()]++;
  }
  const peakHour = hours.indexOf(Math.max(...hours));
  const peakWeekday = weekday.indexOf(Math.max(...weekday));

  const monthMap = new Map<string, number>();
  for (const t of out) {
    const k = t.iso.slice(0, 7);
    monthMap.set(k, (monthMap.get(k) ?? 0) - t.amount);
  }
  const byMonth = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, total]) => ({ key, label: MONTHS[Number(key.slice(5, 7)) - 1], total: round(total) }));

  const biggestTx = out.reduce<CategorizedTx | null>((m, t) => (!m || t.amount < m.amount ? t : m), null);

  let minB = { amount: Infinity, iso: '' };
  let maxB = { amount: -Infinity, iso: '' };
  for (const t of sorted) {
    if (t.balance < minB.amount) minB = { amount: t.balance, iso: t.iso };
    if (t.balance > maxB.amount) maxB = { amount: t.balance, iso: t.iso };
  }

  const microTx = out.filter((t) => -t.amount < 5 && !['impuestos', 'comisiones'].includes(t.category));
  const sumCat = (c: Category) => round(-real.filter((t) => t.category === c).reduce((s, t) => s + t.amount, 0));
  const subsTx = out.filter((t) => t.category === 'suscripciones');
  const atmTx = out.filter((t) => t.category === 'retiros');

  // Longest run of consecutive days with at least one expense.
  const days = [...new Set(out.map((t) => dayKey(t.iso)))].sort();
  let streak = days.length ? 1 : 0;
  let cur = 1;
  for (let i = 1; i < days.length; i++) {
    const diff = (new Date(days[i]).getTime() - new Date(days[i - 1]).getTime()) / 86400000;
    cur = Math.round(diff) === 1 ? cur + 1 : 1;
    streak = Math.max(streak, cur);
  }

  const start = sorted[0]?.iso ?? '';
  const end = sorted.at(-1)?.iso ?? '';
  const spanDays = start && end ? Math.max(1, Math.round((new Date(dayKey(end)).getTime() - new Date(dayKey(start)).getTime()) / 86400000) + 1) : 0;

  const base: Omit<Stats, 'personality'> = {
    firstName: firstNameFrom(holder),
    bank,
    start,
    end,
    days: spanDays,
    months: Math.max(1, Math.round(spanDays / 30.4)),
    txCount: sorted.length,
    outCount: out.length,
    taxCount: real.filter((t) => t.amount < 0 && (t.category === 'impuestos' || t.category === 'comisiones')).length,
    totalOut,
    totalIn,
    net: round(totalIn - totalOut),
    ownMoved: round(sorted.filter((t) => t.category === 'propias' && t.amount > 0).reduce((s, t) => s + t.amount, 0)),
    saved: round(-sorted.filter((t) => t.category === 'ahorro').reduce((s, t) => s + t.amount, 0)),
    byCategory,
    topMerchants,
    topPeople,
    topSenders,
    weekday,
    hours,
    peakHour,
    peakWeekday,
    byMonth,
    biggest: biggestTx ? { who: biggestTx.who, amount: round(-biggestTx.amount), iso: biggestTx.iso } : null,
    minBalance: minB,
    maxBalance: maxB,
    endBalance: sorted.at(-1)?.balance ?? 0,
    micro: { count: microTx.length, total: round(microTx.reduce((s, t) => s - t.amount, 0)) },
    taxes: sumCat('impuestos'),
    fees: sumCat('comisiones'),
    subs: {
      total: round(subsTx.reduce((s, t) => s - t.amount, 0)),
      count: subsTx.length,
      services: [...new Set(subsTx.map((t) => t.who))].slice(0, 5),
    },
    atm: { total: round(atmTx.reduce((s, t) => s - t.amount, 0)), count: atmTx.length },
    streak,
    dailyAvg: spanDays ? round(totalOut / spanDays) : 0,
  };
  return { ...base, personality: pickPersonality(base) };
}
