import type { Category, CategorizedTx, Transaction } from './types';
import type { IconName } from './icons';

interface Rule {
  cat: Category;
  re: RegExp;
}

// Order matters: first match wins.
const RULES: Rule[] = [
  { cat: 'ahorro', re: /Ahorro Flexible|Ahorro Programado|hacia cuenta (de )?ahorro|Inversi[oó]n|Plazo fijo/i },
  { cat: 'impuestos', re: /IMPUESTO ISD|RETENCION IVASD|IVA COBRADO|Cobro de IVA|Salida (de )?Divisa|TARIFA USO POS|para Sri|\bSRI\b/i },
  { cat: 'comisiones', re: /comisi[oó]n|COM IMP|renovaci[oó]n anual|COSTO DE LA TRANSACC|COSTO REFERENCIA/i },
  { cat: 'pagos', re: /Cobro Interbancario|Pago (por|de) servicio|Recarga|CNT|CLARO|MOVISTAR|EEQ|EMAAP|Luz|Agua potable|Planilla/i },
  { cat: 'retiros', re: /retiro|RETIRO|ATM|Cajero/i },
  { cat: 'suscripciones', re: /APPLE|GOOGLE|GOOG\b|SPOTIFY|NETFLIX|HIGGSFIEL|Field Inc|PLAYSTATI|DISNEY|HBO|MAX\.COM|OPENAI|CHATGPT|ANTHROPIC|CLAUDE|YOUTUBE|AMAZON|PRIME VIDEO|ADOBE|CANVA|NOTION|MICROSOFT|STEAM|PARAMOUNT|CRUNCHYROLL|ICLOUD|\.com\/bill|Hmtpe/i },
  { cat: 'transporte', re: /UBER|DIDI|CABIFY|TAXI|INDRIVE|GASOLIN|PRIMAX|PETROECUADOR|TERPEL|PEAJE|PARQUEADERO/i },
  { cat: 'super', re: /SUPER|SANTAMAR|MAXI\b|\bTIA\b|\bAKI\b|CORAL|COMISARIATO|GROCER|DIFARE|PHARMAC|FARMA|FYBECA|SANA SANA|MEGAMAXI|TUTI/i },
  { cat: 'comida', re: /KFC|FRITADA|CHAPETONA|STARBUCKS|FOOD|SANDUCHE|PIZZA|BURGER|MC ?DONALD|RESTAUR|CAFE|CAFÉ|VALDEZ|DOMINO|BARRA|POLLO|MENESTRA|HELAD|PANADER|SUSHI|CEVICH|ENCEBOLL|PICANTER|ASADERO|GO GREEN|RAPPI|PEDIDOSYA|BOCADO/i },
  { cat: 'ocio', re: /CINE|JUGUETON|AIRBNB|HOSTERIA|SHOPPI|MALL|BOOKING|DESPEGAR|FIESTA|DISCOTEC|KARAOKE|CONCIERTO|TICKET|CRUZ ROJA|PTP/i },
  { cat: 'transferencias', re: /Transf|TRANSFERENCIA|DeUna|Interbancari/i },
];

const PREFIXES = [
  /^Transf\.?\s*(Directa|DeUna|Interbancaria)?\s*(a|de)?\s+/i,
  /^TRANSFERENCIA\s*(DIRECTA|INTERBANCARIA|INTERNET)?\s*(A|DE|ENVIADA|RECIBIDA)?\s*/i,
  /^CONSUMO TD\s*(INT)?\s*/i,
  /^Consumo (Nacional|Internacional|en l[ií]nea) con tarjeta( de d[ée]bito)?( en)?\s*/i,
  /^(IMPUESTO ISD|RETENCION IVASD|TARIFA USO POS EXT)\s*/i,
  /^DLC\*\s*/i,
];

const BRANDS: [RegExp, string][] = [
  [/APPLE|\.com\/bill/i, 'Apple'],
  [/Hmtpe/i, 'Suscripción misteriosa'],
  [/OSYA/i, 'Osya'],
  [/Ahorro Flexible/i, 'Ahorro Flexible'],
  [/para Sri/i, 'SRI'],
  [/UBER/i, 'Uber'],
  [/google one/i, 'Google One'],
  [/GOOG/i, 'Google'],
  [/SANTAMAR/i, 'Supermercados Santa María'],
  [/SUPERMAXI|MEGAMAXI/i, 'Supermaxi'],
  [/HIGGSFIEL|Field Inc/i, 'Higgsfield AI'],
  [/PLAYSTATI|Tation (San Mateo|Network)/i, 'PlayStation'],
  [/STARBUCKS/i, 'Starbucks'],
  [/KFC/i, 'KFC'],
  [/STAR CINES/i, 'Star Cines'],
  [/AIRBNB/i, 'Airbnb'],
  [/SPOTIFY/i, 'Spotify'],
  [/NETFLIX/i, 'Netflix'],
  [/DIFARE|PHARMACY/i, 'Pharmacys'],
];

export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[\s\-/(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\b(De|Del|La|Las|Los|Y|En)\b/g, (w) => w.toLowerCase())
    .replace(/^./, (c) => c.toUpperCase());
}

function cleanWho(concept: string, cat: Category): string {
  for (const [re, name] of BRANDS) if (re.test(concept)) return name;
  let s = concept;
  for (const p of PREFIXES) s = s.replace(p, '');
  s = s
    .replace(/[+]?\d[\d\-\s]{4,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || /^\d*$/.test(s)) return /transf/i.test(concept) ? 'Transferencia por internet' : 'Comercio sin nombre';
  const words = titleCase(s).split(' ');
  return words.slice(0, cat === 'transferencias' ? 4 : 3).join(' ');
}

/**
 * Holder looks like "APELLIDO1 APELLIDO2 NOMBRE1 NOMBRE2".
 * A transfer is "own" if it names the first given name and either the
 * first surname or nothing else (the bank sometimes truncates).
 */
export function makeOwnDetector(holder: string) {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const parts = norm(holder).split(/\s+/).filter(Boolean);
  const surname = parts[0];
  const given = parts[2] ?? parts[1];
  return (concept: string): boolean => {
    if (!surname || !given) return false;
    if (!/transf|transferencia|deuna|interbancari/i.test(concept)) return false;
    const c = norm(concept);
    if (!c.includes(given)) return false;
    if (c.includes(surname)) return true;
    // "Transf. Directa de Cristhian" (truncated name)
    return new RegExp(`\\b(de|a)\\s+${given}\\s*$`).test(c);
  };
}

export function categorize(txs: Transaction[], holder: string): CategorizedTx[] {
  const isOwn = makeOwnDetector(holder);
  return txs.map((t) => {
    let cat: Category = 'otros';
    if (isOwn(t.concept)) cat = 'propias';
    else {
      const rule = RULES.find((r) => r.re.test(t.concept));
      cat = rule?.cat ?? 'otros';
      // Plain incoming money that isn't a tax refund or card reversal is income.
      const isReversal = /reverso|regulariz|devoluci|CONSUMO TD/i.test(t.concept);
      if (t.type === 'credit' && !isReversal && (cat === 'transferencias' || cat === 'otros' || cat === 'pagos')) cat = 'ingresos';
    }
    return { ...t, category: cat, who: cleanWho(t.concept, cat) };
  });
}

export const CATEGORY_META: Record<Category, { label: string; icon: IconName; color: string }> = {
  super: { label: 'Súper y farmacia', icon: 'shopping-cart', color: '#C6F432' },
  comida: { label: 'Comida y antojos', icon: 'hamburger', color: '#FF7A1A' },
  ocio: { label: 'Salidas y ocio', icon: 'popcorn', color: '#FF4FA3' },
  transporte: { label: 'Transporte', icon: 'taxi', color: '#FFD43B' },
  suscripciones: { label: 'Apps y suscripciones', icon: 'device-mobile', color: '#7B5CFF' },
  impuestos: { label: 'Impuestos (ISD/IVA)', icon: 'receipt', color: '#9AA0A6' },
  transferencias: { label: 'Transferencias a otros', icon: 'hand-heart', color: '#3B82F6' },
  propias: { label: 'Entre tus cuentas', icon: 'arrows-left-right', color: '#666' },
  ingresos: { label: 'Ingresos', icon: 'hand-coins', color: '#22C55E' },
  retiros: { label: 'Retiros en efectivo', icon: 'money', color: '#14B8A6' },
  comisiones: { label: 'Comisiones del banco', icon: 'bank', color: '#EF4444' },
  pagos: { label: 'Pagos y servicios', icon: 'lightning', color: '#F59E0B' },
  ahorro: { label: 'Ahorro', icon: 'piggy-bank', color: '#F9A8D4' },
  otros: { label: 'Otras compras', icon: 'storefront', color: '#A3A3A3' },
};
