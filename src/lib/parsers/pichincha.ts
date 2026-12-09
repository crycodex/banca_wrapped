import type { PdfPage, PdfTextItem, ParseResult, Transaction } from '../types';

type Col = 'date' | 'concept' | 'doc' | 'type' | 'account' | 'amount' | 'balance';

/** Column left edges (PDF points). Overridden by header positions when found. */
const DEFAULT_EDGES: [Col, number][] = [
  ['date', 0],
  ['concept', 110],
  ['doc', 240],
  ['type', 298],
  ['account', 342],
  ['amount', 400],
  ['balance', 470],
];

const HEADER_LABELS: Partial<Record<Col, RegExp>> = {
  concept: /^Concepto$/,
  doc: /^Documento$/,
  type: /^Tipo$/,
  account: /^Beneficiaria$/,
  amount: /^Monto$/,
  balance: /^Saldo$/,
};

const TYPE_RE = /^(Débito|Crédito|Debito|Credito)$/i;
const NOISE_RE = /^(Página \d+ de \d+|Atentamente,?|FIRMA AUTORIZADA|Banco Pichincha C\.A\.|Líder Reclamos.*)$/i;

function edgesFor(page: PdfPage): [Col, number][] {
  const edges = DEFAULT_EDGES.map(([c, x]) => [c, x] as [Col, number]);
  const found: Partial<Record<Col, number>> = {};
  for (const it of page) {
    for (const [col, re] of Object.entries(HEADER_LABELS) as [Col, RegExp][]) {
      if (re.test(it.str.trim())) found[col] = it.x;
    }
  }
  if (Object.keys(found).length < 5) return edges;
  // Column boundary sits a bit to the left of each header label.
  const pad: Partial<Record<Col, number>> = { concept: 45, doc: 10, type: 10, account: 6, amount: 16, balance: 22 };
  return edges.map(([c, x]) => [c, found[c] !== undefined ? found[c]! - (pad[c] ?? 0) : x]);
}

function colOf(x: number, edges: [Col, number][]): Col {
  let col: Col = 'date';
  for (const [c, left] of edges) if (x >= left) col = c;
  return col;
}

/** "$1.234,56" | "-$19,4" -> number */
export function parseMoney(s: string): number {
  const neg = s.includes('-');
  const n = Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
  return neg ? -n : n;
}

function parseDate(s: string): { date: Date; iso: string } | null {
  const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2}),?\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  let h = Number(m[4]);
  const ap = m[6]?.toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h, Number(m[5]));
  const p = (n: number) => String(n).padStart(2, '0');
  const iso = `${m[1]}-${p(+m[2])}-${p(+m[3])}T${p(h)}:${m[5]}`;
  return { date, iso };
}

function joinCol(items: PdfTextItem[]): string {
  // Top-to-bottom (PDF y grows upward), then left-to-right.
  return items
    .slice()
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .map((i) => i.str.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isPichincha(pages: PdfPage[]): boolean {
  const text = pages.slice(0, 2).flat().map((i) => i.str).join(' ');
  return /Banco Pichincha/i.test(text) && /Concepto/i.test(text) && /Saldo/i.test(text);
}

export function parsePichincha(pages: PdfPage[]): ParseResult {
  const firstText = (pages[0] ?? []).map((i) => i.str.trim()).filter(Boolean);
  const holderIdx = firstText.findIndex((s) => /^Señor\(a\)/i.test(s));
  const holder = holderIdx >= 0 ? (firstText[holderIdx + 1] ?? '') : '';
  const accMatch = firstText.join(' ').match(/N°\s*(\d+)/);

  let lastEdges = DEFAULT_EDGES;
  const txs: Transaction[] = [];

  for (const page of pages) {
    const edges = edgesFor(page);
    if (edges !== DEFAULT_EDGES) lastEdges = edges;
    const cols = edges === DEFAULT_EDGES ? lastEdges : edges;

    const items = page.filter((i) => i.str.trim() && !NOISE_RE.test(i.str.trim()));
    const anchors = items
      .filter((i) => TYPE_RE.test(i.str.trim()) && colOf(i.x, cols) === 'type')
      .sort((a, b) => b.y - a.y);
    if (!anchors.length) continue;

    const rows: Record<Col, PdfTextItem[]>[] = anchors.map(() => ({
      date: [], concept: [], doc: [], type: [], account: [], amount: [], balance: [],
    }));

    for (const it of items) {
      let best = -1;
      let bestD = Infinity;
      anchors.forEach((a, idx) => {
        const d = Math.abs(a.y - it.y);
        if (d < bestD) { bestD = d; best = idx; }
      });
      if (best < 0 || bestD > 15) continue;
      rows[best][colOf(it.x, cols)].push(it);
    }

    for (const r of rows) {
      const d = parseDate(joinCol(r.date));
      const amountStr = joinCol(r.amount);
      const balanceStr = joinCol(r.balance);
      if (!d || !/\d/.test(amountStr)) continue;
      const typeStr = joinCol(r.type);
      txs.push({
        ...d,
        concept: joinCol(r.concept),
        doc: joinCol(r.doc),
        type: /cr[ée]dito/i.test(typeStr) ? 'credit' : 'debit',
        account: joinCol(r.account),
        amount: parseMoney(amountStr),
        balance: parseMoney(balanceStr),
      });
    }
  }

  // The statement lists newest first; check that balances chain.
  let warnings = 0;
  for (let i = 0; i < txs.length - 1; i++) {
    const newer = txs[i];
    const older = txs[i + 1];
    if (Math.abs(older.balance + newer.amount - newer.balance) > 0.011) warnings++;
  }

  txs.sort((a, b) => a.date.getTime() - b.date.getTime());

  return {
    bank: 'Banco Pichincha',
    holder,
    account: accMatch?.[1] ?? '',
    transactions: txs,
    warnings,
  };
}
