// INSERTOS das esquetes: a história vira COISA na tela (notificação, checklist ✗/✓, contador,
// terminal digitando, carimbo). Cada um recebe "k" = segundos desde que entrou e "dur" = quanto fica.
import React from 'react';

const FONTE = '"Inter", "Segoe UI", system-ui, sans-serif';
const MONO = '"JetBrains Mono", "Cascadia Code", Consolas, monospace';
const mola = (k, vel = 9) => (k <= 0 ? 0 : 1 - Math.exp(-k * vel) * Math.cos(k * vel * 1.4));
const entra = (k) => Math.min(1, Math.max(0, k / 0.18));

const CORES_APP = { gmail: '#ea4335', 'e-mail': '#3b82f6', email: '#3b82f6', whatsapp: '#25d366', slack: '#7c3aed', github: '#24292f', banco: '#8b2be2', nubank: '#8a05be', teams: '#5b5fc7', mensagens: '#30d158', jira: '#2684ff', discord: '#5865f2' };
const corApp = (app) => CORES_APP[String(app ?? '').toLowerCase()] ?? '#ff7a3c';

function Notificacao({ x, k }) {
  const y = -260 + mola(k) * 260;
  return (
    <div style={{ position: 'absolute', top: 300 + y, left: 60, width: 960, opacity: entra(k), filter: 'drop-shadow(0 18px 30px rgba(0,0,0,.45))' }}>
      <div style={{ background: 'rgba(245,245,248,.97)', borderRadius: 44, padding: '30px 36px', display: 'flex', gap: 28, alignItems: 'center', fontFamily: FONTE }}>
        <div style={{ width: 104, height: 104, borderRadius: 26, background: corApp(x.app), display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 56, fontWeight: 800, flexShrink: 0 }}>
          {String(x.app ?? '?').slice(0, 1).toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 30, color: '#6b6b75', fontWeight: 600 }}>
            <span>{String(x.app ?? '').toUpperCase()}</span><span>agora</span>
          </div>
          {x.de ? <div style={{ fontSize: 42, fontWeight: 800, color: '#111', marginTop: 4 }}>{x.de}</div> : null}
          <div style={{ fontSize: 40, color: '#222', lineHeight: 1.2, marginTop: 4 }}>{x.texto}</div>
        </div>
      </div>
    </div>
  );
}

function Checklist({ x, k }) {
  const itens = x.itens ?? [];
  return (
    <div style={{ position: 'absolute', top: 310, left: 70, width: 940, transform: `scale(${0.9 + 0.1 * mola(k)})`, opacity: entra(k), fontFamily: FONTE }}>
      <div style={{ background: 'rgba(16,16,28,.92)', borderRadius: 30, padding: '30px 34px', border: '3px solid rgba(255,255,255,.12)', boxShadow: '0 24px 50px rgba(0,0,0,.5)' }}>
        {x.titulo ? <div style={{ color: '#9aa0b4', fontSize: 34, fontWeight: 700, marginBottom: 18 }}>{x.titulo}</div> : null}
        {itens.map(([texto, ok], i) => {
          const ki = k - 0.25 - i * 0.38;
          if (ki < 0) return null;
          const cor = ok ? '#1f9d55' : '#c0283a';
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 22, background: `linear-gradient(90deg, ${cor}, ${cor}cc)`, borderRadius: 14, padding: '16px 22px', marginBottom: 14,
              transform: `translateX(${(1 - mola(ki, 12)) * -120}px)`, opacity: entra(ki) }}>
              <span style={{ fontSize: 46, fontWeight: 900, color: 'white', width: 46, textAlign: 'center' }}>{ok ? '✓' : '✗'}</span>
              <span style={{ fontSize: 44, fontWeight: 800, color: 'white' }}>{texto}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Contador({ x, k, dur }) {
  const p = Math.min(1, Math.max(0, (k - 0.15) / Math.max(0.6, Math.min(1.4, dur * 0.6))));
  const ease = 1 - Math.pow(1 - p, 3);
  const n = Math.round((x.ate ?? 0) * ease);
  const fmt = n.toLocaleString('pt-BR');
  return (
    <div style={{ position: 'absolute', top: 330, width: '100%', display: 'flex', justifyContent: 'center', opacity: entra(k), transform: `scale(${0.7 + 0.3 * mola(k)})` }}>
      <div style={{ background: '#fff6db', borderRadius: 30, border: '7px solid #111', boxShadow: '0 12px 0 #111', padding: '18px 40px 22px', textAlign: 'center', fontFamily: FONTE }}>
        <div style={{ fontSize: 38, fontWeight: 900, letterSpacing: 3, color: '#55504a' }}>{x.rotulo}</div>
        <div style={{ fontSize: 150, fontWeight: 900, color: p >= 1 ? '#d92d2d' : '#111', lineHeight: 1, fontVariantNumeric: 'tabular-nums', transform: p >= 1 ? `scale(${1 + 0.08 * Math.max(0, 1 - (k - 1.5) * 4)})` : undefined }}>
          {x.prefixo}{fmt}{x.sufixo}
        </div>
      </div>
    </div>
  );
}

function Terminal({ x, k }) {
  const linhas = x.linhas ?? [];
  let resto = Math.max(0, (k - 0.2) * 38); // caracteres por segundo
  return (
    <div style={{ position: 'absolute', top: 320, left: 70, width: 940, opacity: entra(k), transform: `translateY(${(1 - mola(k)) * 60}px)` }}>
      <div style={{ background: '#0d1117', borderRadius: 24, overflow: 'hidden', boxShadow: '0 24px 50px rgba(0,0,0,.55)', border: '2px solid #30363d' }}>
        <div style={{ background: '#161b22', padding: '16px 22px', display: 'flex', gap: 12 }}>
          {['#ff5f57', '#febc2e', '#28c840'].map((c) => <div key={c} style={{ width: 22, height: 22, borderRadius: 11, background: c }} />)}
        </div>
        <div style={{ padding: '24px 30px 30px', fontFamily: MONO, fontSize: 40, lineHeight: 1.45 }}>
          {linhas.map((l, i) => {
            if (resto <= 0) return null;
            const vis = l.slice(0, Math.floor(resto));
            resto -= l.length + 6;
            const cor = /✗|erro|error|fail|vazou|exposed/i.test(l) ? '#ff6b6b' : /✓|✔|ok|done|pronto/i.test(l) ? '#3fb950' : l.startsWith('$') ? '#e6edf3' : '#8b949e';
            return <div key={i} style={{ color: cor, whiteSpace: 'pre' }}>{vis}{vis.length < l.length && Math.floor(k * 4) % 2 ? '▌' : ''}</div>;
          })}
        </div>
      </div>
    </div>
  );
}

function Carimbo({ x, k }) {
  const s = k < 0.12 ? 2.6 - (k / 0.12) * 1.6 : 1 + Math.max(0, 0.06 - (k - 0.12) * 0.2);
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', paddingBottom: 380 }}>
      <div style={{ transform: `rotate(-12deg) scale(${s})`, opacity: Math.min(1, k / 0.08), border: '14px solid #e02424', borderRadius: 26, padding: '10px 46px',
        color: '#e02424', fontFamily: '"Anton", Impact, sans-serif', fontSize: 170, letterSpacing: 8, background: 'rgba(255,255,255,.08)', boxShadow: 'inset 0 0 0 6px rgba(224,36,36,.35)', textShadow: '0 0 2px #e02424' }}>
        {x.texto}
      </div>
    </div>
  );
}

// GALERIA: cada item entra quando a palavra dele é falada ("em": segundos desde o início da fala).
// Sem "em", entram espalhados pela fala. estilo "chip" vira etiqueta; os outros viram miniatura animada.
const quando = (x, i, dur) => x.em?.[i] ?? 0.15 + i * Math.max(0.35, (dur - 0.4) / Math.max(1, (x.itens ?? []).length));

export function Mini({ estilo, k }) {
  const base = { position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 18 };
  if (estilo === 'animado') {
    const y = Math.abs(Math.sin(k * 5)) * 110;
    const amassa = y < 12 ? 1.25 : 1;
    return <div style={{ ...base, background: 'linear-gradient(#6ec6ff, #b9f0ff)' }}>
      <div style={{ position: 'absolute', bottom: 40, left: 0, right: 0, height: 40, background: '#5bd16b' }} />
      <div style={{ position: 'absolute', bottom: 80 + y, left: 70, width: 80, height: 80 / amassa, transform: `scaleX(${amassa})`, borderRadius: '50%', background: '#ff7a3d', border: '5px solid #111' }}>
        <div style={{ position: 'absolute', top: 18, left: 18, width: 12, height: 12, borderRadius: 6, background: '#111' }} />
        <div style={{ position: 'absolute', top: 18, right: 18, width: 12, height: 12, borderRadius: 6, background: '#111' }} />
      </div>
    </div>;
  }
  if (estilo === 'celular') {
    const msgs = [['oi, sumido', 0], ['tô codando', 1], ['de novo??', 0]];
    return <div style={{ ...base, background: '#111', padding: 10 }}>
      <div style={{ position: 'absolute', inset: 10, borderRadius: 26, border: '5px solid #444', background: '#ece5dd', overflow: 'hidden' }}>
        <div style={{ height: 34, background: '#075e54' }} />
        {msgs.map(([m, eu], i) => k > 0.2 + i * 0.35 ? <div key={i} style={{ margin: '10px 10px 0', marginLeft: eu ? 50 : 10, marginRight: eu ? 10 : 50, background: eu ? '#dcf8c6' : 'white', borderRadius: 10, padding: '6px 10px', fontFamily: FONTE, fontSize: 20, fontWeight: 700, transform: `scale(${mola(k - 0.2 - i * 0.35, 14)})` }}>{m}</div> : null)}
      </div>
    </div>;
  }
  if (estilo === 'novela') {
    const z = 1 + Math.min(0.25, k * 0.12);
    return <div style={{ ...base, background: 'radial-gradient(circle, #f5c87a, #6b3a12 80%)' }}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${z})` }}>
        <div style={{ position: 'absolute', bottom: 0, left: 22, width: 90, height: 190, borderRadius: '45px 45px 0 0', background: '#2a1708' }} />
        <div style={{ position: 'absolute', bottom: 0, right: 22, width: 90, height: 170, borderRadius: '45px 45px 0 0', background: '#3a200c' }} />
      </div>
      {k > 0.45 ? <div style={{ position: 'absolute', top: 40, width: '100%', textAlign: 'center', fontFamily: '"Anton", Impact, sans-serif', fontSize: 64, color: 'white', WebkitTextStroke: '4px #111', paintOrder: 'stroke fill', transform: `scale(${mola(k - 0.45, 12)})` }}>NÃO!</div> : null}
    </div>;
  }
  if (estilo === '3d') {
    const lado = (t, c) => <div style={{ position: 'absolute', width: 110, height: 110, background: c, border: '4px solid #111', transform: t }} />;
    return <div style={{ ...base, background: 'linear-gradient(#1b1440, #3a2a7a)', perspective: 500, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: 110, height: 110, position: 'relative', transformStyle: 'preserve-3d', transform: `rotateX(-25deg) rotateY(${k * 120}deg)` }}>
        {lado('translateZ(55px)', '#ff7a3d')}{lado('rotateY(90deg) translateZ(55px)', '#ffb347')}{lado('rotateY(180deg) translateZ(55px)', '#ff7a3d')}
        {lado('rotateY(-90deg) translateZ(55px)', '#e0602a')}{lado('rotateX(90deg) translateZ(55px)', '#ffd84a')}
      </div>
    </div>;
  }
  return null;
}

function Galeria({ x, k, dur }) {
  const itens = x.itens ?? [];
  const chips = itens.every((it) => (it.estilo ?? 'chip') === 'chip');
  const CORES = ['#ff7a3d', '#7c5cff', '#1f9d55', '#e02424'];
  return (
    <div style={{ position: 'absolute', top: chips ? 470 : 300, width: '100%', fontFamily: FONTE }}>
      {x.titulo ? <div style={{ textAlign: 'center', fontFamily: '"Anton", Impact, sans-serif', fontSize: 84, color: 'white', WebkitTextStroke: '8px #111', paintOrder: 'stroke fill', marginBottom: 22, opacity: entra(k) }}>{x.titulo}</div> : null}
      <div style={{ display: 'flex', justifyContent: 'center', gap: chips ? 22 : 18, flexWrap: 'wrap', padding: '0 30px' }}>
        {itens.map((it, i) => {
          const ki = k - quando(x, i, dur);
          if (ki < 0) return null;
          const s = mola(ki, 11);
          if (chips) return <div key={i} style={{ transform: `scale(${s})`, background: CORES[i % 4], color: 'white', fontSize: 54, fontWeight: 900, padding: '14px 34px', borderRadius: 999, border: '5px solid #111', boxShadow: '0 8px 0 #111' }}>{it.rotulo}</div>;
          return <div key={i} style={{ transform: `scale(${s}) rotate(${(i % 2 ? 3 : -3)}deg)`, width: 230, textAlign: 'center' }}>
            <div style={{ position: 'relative', width: 230, height: 320, borderRadius: 22, border: '6px solid #111', boxShadow: '0 10px 0 #111', background: '#222' }}><Mini estilo={it.estilo} k={ki} /></div>
            <div style={{ display: 'inline-block', marginTop: 14, background: CORES[i % 4], color: 'white', fontSize: 34, fontWeight: 900, padding: '6px 18px', borderRadius: 999, border: '4px solid #111' }}>{it.rotulo}</div>
          </div>;
        })}
      </div>
    </div>
  );
}

// VERSUS: dois cartões lado a lado; o carimbo bate no da esquerda em "carimbo_em".
function Versus({ x, k }) {
  const card = (c, i) => <div key={i} style={{ width: 400, background: '#fff6db', borderRadius: 26, border: '7px solid #111', boxShadow: '0 12px 0 #111', padding: '26px 20px', textAlign: 'center', transform: `scale(${mola(k - i * 0.2, 10)})`, position: 'relative' }}>
    <div style={{ fontSize: 70 }}>{c.icone}</div>
    <div style={{ fontSize: 46, fontWeight: 900, color: '#111' }}>{c.titulo}</div>
    <div style={{ fontSize: 30, fontWeight: 700, color: '#6b6460', marginTop: 6 }}>{c.sub}</div>
    {c.valor != null ? <div style={{ fontSize: 110, fontWeight: 900, color: i ? '#1f9d55' : '#d92d2d', lineHeight: 1.1 }}>{c.valor}</div> : null}
  </div>;
  const kc = k - (x.carimbo_em ?? 0.6);
  return (
    <div style={{ position: 'absolute', top: 330, width: '100%', display: 'flex', justifyContent: 'center', gap: 34, fontFamily: FONTE }}>
      {card(x.esquerda ?? {}, 0)}{card(x.direita ?? {}, 1)}
      {kc >= 0 && x.carimbo ? <div style={{ position: 'absolute', top: 150, left: 120, transform: `rotate(-14deg) scale(${kc < 0.12 ? 2.4 - kc / 0.12 * 1.4 : 1})`, border: '10px solid #e02424', borderRadius: 18, padding: '4px 26px', color: '#e02424', background: 'rgba(255,246,219,.85)', fontFamily: '"Anton", Impact, sans-serif', fontSize: 84 }}>{x.carimbo}</div> : null}
    </div>
  );
}

export function Inserto({ x, k, dur }) {
  if (!x || k < 0) return null;
  if (x.tipo === 'galeria') return <Galeria x={x} k={k} dur={dur} />;
  if (x.tipo === 'versus') return <Versus x={x} k={k} />;
  if (x.tipo === 'notificacao') return <Notificacao x={x} k={k} />;
  if (x.tipo === 'checklist') return <Checklist x={x} k={k} />;
  if (x.tipo === 'contador') return <Contador x={x} k={k} dur={dur} />;
  if (x.tipo === 'terminal') return <Terminal x={x} k={k} />;
  if (x.tipo === 'carimbo') return <Carimbo x={x} k={k} />;
  return null;
}

// sons de cada inserto: [atraso em segundos, arquivo, volume]
export function sonsDoInserto(x) {
  if (!x) return [];
  if (x.tipo === 'notificacao') return [[0.05, 'ding', 0.45], [0, 'swish', 0.25]];
  if (x.tipo === 'checklist') return (x.itens ?? []).map(([, ok], i) => [0.25 + i * 0.38, ok ? 'brilho' : 'erro', ok ? 0.3 : 0.22]);
  if (x.tipo === 'contador') return [[0.15, 'riser', 0.25], [1.1, 'impacto', 0.35]];
  if (x.tipo === 'terminal') return [[0.2, 'teclado', 0.35], [0.8, 'teclado', 0.3]];
  if (x.tipo === 'carimbo') return [[0.08, 'impacto', 0.55], [0.08, 'soco', 0.45]];
  if (x.tipo === 'galeria') return (x.itens ?? []).map((_, i) => [x.em?.[i] ?? 0.15 + i * 0.5, 'pop', 0.4]);
  if (x.tipo === 'versus') return [[0, 'swish', 0.25], [x.carimbo_em ?? 0.6, 'impacto', 0.5]];
  return [];
}
