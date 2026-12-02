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

export function Inserto({ x, k, dur }) {
  if (!x || k < 0) return null;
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
  return [];
}
