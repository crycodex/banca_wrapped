import { CATEGORY_META } from './categorize';
import { dateLong, dateShort, escapeHtml as e, hour12, int, money, moneyRound, pct, WEEKDAYS } from './format';
import type { Stats } from './stats';

export interface Theme {
  bg: string;
  fg: string;
  accent: string;
  /** Color for decorative shapes */
  deco: string;
}

export interface Story {
  id: string;
  theme: Theme;
  html: string;
}

const T = {
  night: { bg: '#0D0D12', fg: '#FFFFFF', accent: '#C6F432', deco: '#7B5CFF' },
  lime: { bg: '#C6F432', fg: '#0D0D12', accent: '#7B5CFF', deco: '#0D0D12' },
  blue: { bg: '#2F4BFF', fg: '#FFFFFF', accent: '#FFE14D', deco: '#FF4FA3' },
  pink: { bg: '#FF4FA3', fg: '#0D0D12', accent: '#FFFFFF', deco: '#FFE14D' },
  orange: { bg: '#FF6B1A', fg: '#0D0D12', accent: '#FFFFFF', deco: '#2F4BFF' },
  purple: { bg: '#7B5CFF', fg: '#FFFFFF', accent: '#C6F432', deco: '#FF4FA3' },
  cream: { bg: '#FFF4DE', fg: '#0D0D12', accent: '#FF4FA3', deco: '#FF6B1A' },
  red: { bg: '#FF3B3B', fg: '#FFFFFF', accent: '#FFE14D', deco: '#0D0D12' },
  yellow: { bg: '#FFE14D', fg: '#0D0D12', accent: '#2F4BFF', deco: '#FF4FA3' },
  mint: { bg: '#2EE6A8', fg: '#0D0D12', accent: '#0D0D12', deco: '#7B5CFF' },
} satisfies Record<string, Theme>;

/** Counter that animates from 0 to `to`. */
const count = (to: number, fmt: 'money' | 'int' | 'pct' = 'money', cls = '') =>
  `<span class="a-count ${cls}" data-to="${to}" data-fmt="${fmt}">${fmt === 'money' ? money(to) : fmt === 'pct' ? pct(to) : int(to)}</span>`;

const decos = (kind: 'circles' | 'stars' | 'blobs' | 'coins' = 'circles') => {
  switch (kind) {
    case 'stars':
      return `<svg class="deco deco-tr" viewBox="0 0 100 100"><path d="M50 0 L61 39 L100 50 L61 61 L50 100 L39 61 L0 50 L39 39Z"/></svg>
              <svg class="deco deco-bl deco-sm" viewBox="0 0 100 100"><path d="M50 0 L61 39 L100 50 L61 61 L50 100 L39 61 L0 50 L39 39Z"/></svg>`;
    case 'blobs':
      return `<svg class="deco deco-tr deco-lg" viewBox="0 0 200 200"><path d="M44.7,-58.3C57.2,-47.6,66.2,-32.9,70.4,-16.4C74.6,0.1,74,18.5,65.6,32.4C57.2,46.3,41,55.8,23.9,62.3C6.8,68.8,-11.2,72.4,-27.4,67.2C-43.6,62,-58.1,48,-66.3,31C-74.5,14,-76.4,-6,-69.7,-22.2C-63,-38.4,-47.7,-50.8,-32.1,-60.7C-16.5,-70.6,-0.6,-78,14.3,-76.2C29.2,-74.4,32.2,-69,44.7,-58.3Z" transform="translate(100 100)"/></svg>`;
    case 'coins':
      return `<div class="deco deco-coin deco-tr">$</div><div class="deco deco-coin deco-bl deco-sm">$</div>`;
    default:
      return `<svg class="deco deco-tr" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50"/></svg>
              <svg class="deco deco-bl deco-ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="none" stroke-width="12"/></svg>`;
  }
};

const frame = (inner: string, kind?: Parameters<typeof decos>[0]) => `
  ${decos(kind)}
  <div class="s-brand">wrapped mi bolsillo</div>
  <div class="s-content">${inner}</div>
  <div class="s-mark">created by <b>cry.code</b></div>`;

/** Fun comparisons in Ecuadorian street prices. */
function conversion(total: number): string {
  const options = [
    { price: 3.5, label: 'encebollados con doble chifle', emoji: '🍲' },
    { price: 0.45, label: 'pasajes de bus en Quito', emoji: '🚌' },
    { price: 2.5, label: 'salchipapas de la esquina', emoji: '🍟' },
    { price: 1.25, label: 'colas con pan', emoji: '🥤' },
  ];
  const o = options[Math.floor(total) % options.length];
  return `${o.emoji} Eso son <b>${int(total / o.price)}</b> ${o.label}.`;
}

function shortName(name: string, max = 2): string {
  return name.split(' ').slice(0, max).join(' ');
}

export function buildStories(s: Stats): Story[] {
  const stories: Story[] = [];
  const add = (id: string, theme: Theme, inner: string, deco?: Parameters<typeof decos>[0]) =>
    stories.push({ id, theme, html: frame(inner, deco) });

  // 1. Intro
  add(
    'intro',
    T.night,
    `<p class="s-kicker a-up">${e(s.bank)} · ${dateShort(s.start)} → ${dateShort(s.end)}</p>
     <h1 class="s-huge a-split">Hola, ${e(s.firstName)}</h1>
     <p class="s-body a-up">Revisamos <b class="hl">${int(s.txCount)} movimientos</b> de tu cuenta.</p>
     <p class="s-body a-up">Tu bolsillo tiene cosas que contarte… y no todas son bonitas.</p>
     <div class="s-emoji a-pop">👀</div>`,
    'stars',
  );

  // 2. Total spent
  add(
    'gastaste',
    T.lime,
    `<p class="s-title a-up">En ${s.months} ${s.months === 1 ? 'mes' : 'meses'} salieron de tu cuenta</p>
     <div class="s-number a-pop">${count(s.totalOut)}</div>
     <p class="s-body a-up">Unos <b>${money(s.dailyAvg)}</b> por día. Tu billetera hizo cardio.</p>
     <p class="s-pill a-up">${conversion(s.totalOut)}</p>`,
    'coins',
  );

  // 3. In vs out
  const maxIO = Math.max(s.totalIn, s.totalOut, 1);
  const netMsg =
    s.net < 0
      ? `Chuta… saliste en rojo por <b>${money(-s.net)}</b>. El bolsillo pide auxilio. 🚨`
      : `Te sobraron <b>${money(s.net)}</b>. ¿Quién eres y qué hiciste con el verdadero tú? 🤨`;
  add(
    'balance',
    T.blue,
    `<p class="s-title a-up">Lo que entró vs. lo que salió</p>
     <div class="s-io">
       <div class="s-io-row a-up"><span>Entró 💰</span><b>${count(s.totalIn)}</b></div>
       <div class="s-track"><div class="s-fill a-bar" style="width:${(s.totalIn / maxIO) * 100}%;background:#2EE6A8"></div></div>
       <div class="s-io-row a-up"><span>Salió 💸</span><b>${count(s.totalOut)}</b></div>
       <div class="s-track"><div class="s-fill a-bar" style="width:${(s.totalOut / maxIO) * 100}%;background:#FF4FA3"></div></div>
     </div>
     <p class="s-body a-up">${netMsg}</p>
     ${s.ownMoved > 0 ? `<p class="s-small a-up">*Sin contar ${money(s.ownMoved)} que moviste entre tus propias cuentas. Eso no es ingreso, es malabarismo.</p>` : ''}`,
    'circles',
  );

  // 4. Top category
  const top = s.byCategory[0];
  if (top) {
    const meta = CATEGORY_META[top.cat];
    const max = top.total;
    add(
      'categoria',
      T.pink,
      `<p class="s-title a-up">Tu plata se fue más a…</p>
       <div class="s-emoji s-emoji-xl a-pop">${meta.emoji}</div>
       <h2 class="s-big a-split">${e(meta.label)}</h2>
       <p class="s-body a-up"><b>${money(top.total)}</b> · ${pct(top.share)} de todo lo que gastaste</p>
       <div class="s-cats">
         ${s.byCategory
           .slice(0, 5)
           .map(
             (c) => `<div class="s-cat a-up"><span>${CATEGORY_META[c.cat].emoji} ${e(CATEGORY_META[c.cat].label)}</span><b>${moneyRound(c.total)}</b>
               <div class="s-track s-track-thin"><div class="s-fill a-bar" style="width:${(c.total / max) * 100}%"></div></div></div>`,
           )
           .join('')}
       </div>`,
      'blobs',
    );
  }

  // 5. Favorite person
  const fav = s.topPeople[0];
  if (fav) {
    const joke =
      fav.count >= 15
        ? 'Eso ya no es amistad, es una relación seria con débito automático. 💘'
        : fav.count >= 6
          ? 'Ya mismo le pides factura. 🧾'
          : 'Generosidad nivel: "yo invito, ñaño". 🫶';
    add(
      'persona',
      T.orange,
      `<p class="s-title a-up">Tu persona favorita del año<br><span class="s-small">(según tus transferencias)</span></p>
       <div class="s-emoji a-pop">🫵</div>
       <h2 class="s-big a-split">${e(shortName(fav.name, 3))}</h2>
       <div class="s-stats2">
         <div class="a-up"><b>${count(fav.count, 'int')}</b><span>transferencias</span></div>
         <div class="a-up"><b>${count(fav.total)}</b><span>en total</span></div>
       </div>
       <p class="s-body a-up">${joke}</p>
       ${
         s.topPeople.length > 1
           ? `<p class="s-small a-up">Le siguen: ${s.topPeople
               .slice(1, 4)
               .map((p) => e(shortName(p.name)))
               .join(', ')}</p>`
           : ''
       }`,
      'stars',
    );
  }

  // 6. Top merchants
  if (s.topMerchants.length >= 2) {
    add(
      'comercios',
      T.night,
      `<p class="s-title a-up">Tus lugares de culto 🛐</p>
       <p class="s-small a-up">Donde más dejaste la plata (con tarjeta)</p>
       <ol class="s-rank">
         ${s.topMerchants
           .map(
             (m, i) => `<li class="a-up"><span class="s-rank-n">${i + 1}</span><span class="s-rank-name">${e(m.name)}<small>${m.count} ${m.count === 1 ? 'vez' : 'veces'}</small></span><b>${moneyRound(m.total)}</b></li>`,
           )
           .join('')}
       </ol>
       <p class="s-body a-up">${e(s.topMerchants[0].name)} ya debería darte acciones. 📈</p>`,
      'circles',
    );
  }

  // 7. Dangerous hour
  const maxH = Math.max(...s.hours, 1);
  add(
    'hora',
    T.purple,
    `<p class="s-title a-up">Tu hora más peligrosa</p>
     <div class="s-number a-pop">${hour12(s.peakHour)}</div>
     <p class="s-body a-up">A esa hora tu dedo aprieta <b>"Transferir"</b> sin pensarlo dos veces. ⏰</p>
     <div class="s-hist">
       ${s.hours.map((h, i) => `<div class="s-hbar a-barv ${i === s.peakHour ? 'is-peak' : ''}" style="height:${Math.max(3, (h / maxH) * 100)}%"></div>`).join('')}
     </div>
     <div class="s-hist-labels"><span>12 AM</span><span>12 PM</span><span>11 PM</span></div>
     <p class="s-pill a-up">📅 Los <b>${WEEKDAYS[s.peakWeekday]}</b> son tu día más caro.</p>`,
    'blobs',
  );

  // 8. Ant spending
  if (s.micro.count > 0) {
    add(
      'hormiga',
      T.cream,
      `<p class="s-title a-up">Gastos hormiga 🐜</p>
       <p class="s-body a-up">Hiciste</p>
       <div class="s-number a-pop">${count(s.micro.count, 'int')}</div>
       <p class="s-body a-up">pagos de menos de $5.</p>
       <p class="s-body a-up">"Es poquito", dijiste. Sumaron <b class="hl-dark">${money(s.micro.total)}</b>.</p>
       <div class="s-ants a-up">🐜🐜🐜🐜🐜🐜🐜</div>`,
      'circles',
    );
  }

  // 9. Taxes, fees & subscriptions
  const toll = s.taxes + s.fees;
  if (toll > 0 || s.subs.total > 0) {
    add(
      'impuestos',
      T.red,
      `<p class="s-title a-up">El impuesto a existir 🧾</p>
       ${toll > 0 ? `<p class="s-body a-up">Entre impuestos (ISD, IVA, SRI) y comisiones del banco se fueron</p><div class="s-number a-pop">${count(toll)}</div>` : ''}
       ${
         s.subs.total > 0
           ? `<p class="s-body a-up">Y las apps y suscripciones internacionales te cobraron <b>${money(s.subs.total)}</b>:</p>
              <div class="s-chips">${s.subs.services.map((x) => `<span class="a-pop">${e(x)}</span>`).join('')}</div>`
           : ''
       }
       <p class="s-small a-up">Pagas más por existir en internet que por el Netflix de tu ex. 😮‍💨</p>`,
      'coins',
    );
  }

  // 10. Rock bottom
  add(
    'quiebra',
    T.night,
    `<p class="s-title a-up">El día de la quiebra 💀</p>
     <p class="s-body a-up">El <b>${dateLong(s.minBalance.iso)}</b> tu saldo tocó fondo:</p>
     <div class="s-number s-number-accent a-pop">${count(s.minBalance.amount)}</div>
     <p class="s-body a-up">Respiraste profundo, cerraste la app y seguiste con tu vida. Respeto. 🫡</p>
     ${s.biggest ? `<p class="s-pill a-up">💥 Tu gasto más grande: <b>${money(s.biggest.amount)}</b> en ${e(s.biggest.who)} (${dateShort(s.biggest.iso)})</p>` : ''}`,
    'stars',
  );

  // 11. Most expensive month
  if (s.byMonth.length > 1) {
    const maxM = Math.max(...s.byMonth.map((m) => m.total), 1);
    const worst = s.byMonth.reduce((a, b) => (b.total > a.total ? b : a));
    add(
      'meses',
      T.yellow,
      `<p class="s-title a-up">Tu mes más intenso</p>
       <h2 class="s-big a-split">${e(worst.label)}</h2>
       <p class="s-body a-up">Gastaste <b>${money(worst.total)}</b>. Ese mes la billetera pidió vacaciones. 🏖️</p>
       <div class="s-months">
         ${s.byMonth
           .slice(-6)
           .map(
             (m) => `<div class="s-month"><div class="s-mbar-wrap"><div class="s-mbar a-barv ${m.key === worst.key ? 'is-peak' : ''}" style="height:${(m.total / maxM) * 100}%"></div></div><span>${m.label.slice(0, 3)}</span></div>`,
           )
           .join('')}
       </div>`,
      'circles',
    );
  }

  // 12. Sponsor
  const sponsor = s.topSenders[0];
  if (sponsor) {
    add(
      'sponsor',
      T.mint,
      `<p class="s-title a-up">Tu sponsor oficial 🏆</p>
       <p class="s-body a-up">Quien más plata te mandó:</p>
       <h2 class="s-big a-split">${e(shortName(sponsor.name, 3))}</h2>
       <div class="s-stats2">
         <div class="a-up"><b>${count(sponsor.total)}</b><span>recibidos</span></div>
         <div class="a-up"><b>${count(sponsor.count, 'int')}</b><span>${sponsor.count === 1 ? 'vez' : 'veces'}</span></div>
       </div>
       <p class="s-body a-up">Mándale un "gracias" o al menos un sticker. 🙏</p>
       ${s.saved > 0 ? `<p class="s-pill a-up">🐷 Y guardaste <b>${money(s.saved)}</b> en ahorro. ¡Bien ahí!</p>` : ''}`,
      'blobs',
    );
  }

  // 13. Personality
  add(
    'personalidad',
    T.purple,
    `<p class="s-title a-up">Tu personalidad financiera es…</p>
     <div class="s-emoji s-emoji-xl a-pop">${s.personality.emoji}</div>
     <h2 class="s-huge s-huge-tight a-split">${e(s.personality.title)}</h2>
     <p class="s-body a-up">${e(s.personality.description)}</p>`,
    'stars',
  );

  // 14. Summary card
  add(
    'resumen',
    T.lime,
    `<p class="s-kicker a-up">Mi bolsillo ${new Date(s.end || Date.now()).getFullYear()} · ${e(s.bank)}</p>
     <h2 class="s-big a-split">${e(s.firstName)}: ${e(s.personality.title)} ${s.personality.emoji}</h2>
     <div class="s-grid">
       <div class="a-up"><span>Gasté</span><b>${moneyRound(s.totalOut)}</b></div>
       <div class="a-up"><span>Entró</span><b>${moneyRound(s.totalIn)}</b></div>
       <div class="a-up"><span>Movimientos</span><b>${int(s.txCount)}</b></div>
       <div class="a-up"><span>Hora peligrosa</span><b>${hour12(s.peakHour)}</b></div>
       ${top ? `<div class="a-up"><span>Top categoría</span><b class="s-grid-text">${CATEGORY_META[top.cat].emoji} ${e(CATEGORY_META[top.cat].label)}</b></div>` : ''}
       ${fav ? `<div class="a-up"><span>Persona favorita</span><b>${e(shortName(fav.name))}</b></div>` : ''}
     </div>
     <p class="s-small a-up">Haz el tuyo en <b>wrapped mi bolsillo</b> · 100% en tu navegador</p>`,
    'coins',
  );

  return stories;
}
