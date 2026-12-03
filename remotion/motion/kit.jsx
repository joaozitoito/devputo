// Kit de motion "neon": fundo preto com grade, cartões de borda fina verde-limão, selos, carimbos, anéis.
// Tudo é função do tempo (segundos), sem estado: serve pro Remotion e pro render quadro a quadro.
import React from 'react';

export const LIMA = '#c4f24a';
export const VERM = '#ff3b4e';
export const ROXO = '#8b6cff';
export const MONO = '"JetBrains Mono", "DejaVu Sans Mono", monospace';
export const SANS = '"Inter", "Inter Display", system-ui, sans-serif';

export const cl = (x) => Math.max(0, Math.min(1, x));
export const sai = (x) => 1 - Math.pow(1 - cl(x), 3);
// curva da casa (Onda): cubic-bezier(0.16, 1, 0.3, 1), aproximada por expo-out
export const suave = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
// "pop" só pra momentos de destaque (selo, carimbo): sobe ~3% e assenta
export const pop = (k, d = 0.45) => {
  if (k <= 0) return 0;
  const x = cl(k / d), c = 1.2;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
// entrada padrão (0,6 s): sobe 24 px e aparece, sem quique
export const entra = (k, dy = 24) => ({ opacity: suave(cl(k / 0.4)), transform: `translateY(${(1 - suave(cl(k / 0.6))) * dy}px) scale(${0.97 + 0.03 * suave(cl(k / 0.6))})` });

// pulso: 0..1 vindo do kick da trilha (linha.pulso), faz a grade e o brilho baterem junto com a música
export function Fundo({ t, pulso = 0 }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#050605', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: -60, backgroundImage: `linear-gradient(rgba(196,242,74,${0.05 + 0.1 * pulso}) 1px, transparent 1px), linear-gradient(90deg, rgba(196,242,74,${0.05 + 0.1 * pulso}) 1px, transparent 1px)`, backgroundSize: '60px 60px', transform: `translateY(${(t * 26) % 60}px) scale(${1 + 0.02 * pulso})` }} />
      {[0, 1].map((i) => <div key={i} style={{ position: 'absolute', top: -400, left: ((t * 160 + i * 700) % 1900) - 500, width: 220, height: 2800, background: 'linear-gradient(90deg, transparent, rgba(196,242,74,.07), transparent)', transform: 'rotate(18deg)' }} />)}
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 50% 38%, rgba(196,242,74,${0.09 + 0.16 * pulso}), transparent 58%), radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(0,0,0,.85))` }} />
      <svg style={{ position: 'absolute', inset: 0, opacity: 0.07, mixBlendMode: 'screen' }} width="1080" height="1920"><filter id="grao"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={Math.floor(t * 24)} /></filter><rect width="100%" height="100%" filter="url(#grao)" /></svg>
    </div>
  );
}

// cartão com borda neon
export function Card({ children, k = 1, w = 900, x = 90, y, cor = LIMA, brilho = 1, style }) {
  if (k <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, borderRadius: 22, background: 'linear-gradient(#111411, #0b0d0b)', border: `3px solid ${cor}`, boxShadow: `0 0 ${28 * brilho}px ${cor}55, inset 0 0 22px ${cor}14`, padding: '26px 30px', boxSizing: 'border-box', ...entra(k), ...style }}>
      {children}
    </div>
  );
}

// etiqueta pequena mono ("● PEDIDO 1/4")
export const Rotulo = ({ children, cor = LIMA }) => <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: 3, color: cor, textTransform: 'uppercase', marginBottom: 8 }}>● {children}</div>;
export const Titulo = ({ children, size = 54 }) => <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: size, color: 'white', lineHeight: 1.1, letterSpacing: -1 }}>{children}</div>;
export const Sub = ({ children }) => <div style={{ fontFamily: SANS, fontSize: 28, color: '#8f978d', marginTop: 6 }}>{children}</div>;

// selo cheio ("✓ REVISADO")
export function Selo({ children, k = 1, cor = LIMA, style }) {
  if (k <= 0) return null;
  return <span style={{ display: 'inline-block', fontFamily: MONO, fontWeight: 700, fontSize: 24, letterSpacing: 2, padding: '8px 16px', borderRadius: 8, background: cor, color: cor === LIMA ? '#0a0d06' : 'white', boxShadow: `0 0 18px ${cor}88`, transform: `scale(${pop(k)})`, ...style }}>{children}</span>;
}

// manchete fixa no topo (chip grande)
export function Manchete({ texto, k, cor = LIMA }) {
  if (!texto || k <= 0) return null;
  return (
    <div style={{ position: 'absolute', top: 150, width: '100%', display: 'flex', justifyContent: 'center' }}>
      <div style={{ fontFamily: MONO, fontWeight: 800, fontSize: 34, letterSpacing: 4, padding: '12px 26px', borderRadius: 10, background: cor, color: cor === LIMA ? '#0a0d06' : 'white', boxShadow: `0 0 30px ${cor}99`, transform: `scale(${pop(k)})` }}>{texto}</div>
    </div>
  );
}

// carimbo que bate torto na tela
export function Carimbo({ texto, sub, k, cor = VERM, x = 540, y = 900, rot = -8, size = 110 }) {
  if (k <= 0) return null;
  const s = k < 0.14 ? 2.2 - (k / 0.14) * 1.2 : 1;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%,-50%) rotate(${rot}deg) scale(${s})`, opacity: cl(k / 0.06), textAlign: 'center' }}>
      <div style={{ fontFamily: '"Anton", Impact, sans-serif', fontSize: size, lineHeight: 1, color: 'white', background: cor, padding: '10px 34px', borderRadius: 14, boxShadow: `0 0 50px ${cor}aa, 0 14px 0 rgba(0,0,0,.5)`, whiteSpace: 'nowrap' }}>
        {texto}
        {sub ? <div style={{ fontFamily: MONO, fontSize: 24, letterSpacing: 5, marginTop: 4 }}>{sub}</div> : null}
      </div>
    </div>
  );
}

// anel que expande e some (marca o momento)
export function Anel({ k, x = 540, y = 900, r = 260, cor = LIMA }) {
  if (k <= 0 || k > 0.9) return null;
  const e = sai(k / 0.9);
  return <div style={{ position: 'absolute', left: x - r * (0.5 + e * 0.7), top: y - r * (0.5 + e * 0.7), width: 2 * r * (0.5 + e * 0.7), height: 2 * r * (0.5 + e * 0.7), borderRadius: '50%', border: `${6 * (1 - e) + 1}px solid ${cor}`, opacity: 1 - e, boxShadow: `0 0 30px ${cor}` }} />;
}

// ícones
export function IconeClaude({ size = 200, k = 1 }) {
  const raios = 12;
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.22, background: 'linear-gradient(145deg, #3a1d14, #1d0f0b)', border: '3px solid #e8794a', boxShadow: '0 0 40px #e8794a66', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${pop(k)})` }}>
      <div style={{ position: 'relative', width: size * 0.55, height: size * 0.55 }}>
        {Array.from({ length: raios }, (_, i) => <div key={i} style={{ position: 'absolute', left: '50%', top: '50%', width: size * 0.07, height: size * 0.27, marginLeft: -size * 0.035, borderRadius: size, background: '#e8794a', transformOrigin: '50% 0', transform: `rotate(${(360 / raios) * i}deg)` }} />)}
      </div>
    </div>
  );
}
export function IconeGemini({ size = 200, k = 1 }) {
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.22, background: 'linear-gradient(145deg, #1c1640, #0e0b22)', border: `3px solid ${ROXO}`, boxShadow: `0 0 40px ${ROXO}77`, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${pop(k)})` }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 100 100"><defs><linearGradient id="gm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8ab4ff" /><stop offset="1" stopColor="#b98bff" /></linearGradient></defs><path d="M50 0 C54 30 70 46 100 50 C70 54 54 70 50 100 C46 70 30 54 0 50 C30 46 46 30 50 0Z" fill="url(#gm)" /></svg>
    </div>
  );
}
export const Google = ({ size = 90 }) => (
  <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: size, letterSpacing: -2 }}>
    {[['G', '#4285f4'], ['o', '#ea4335'], ['o', '#fbbc05'], ['g', '#4285f4'], ['l', '#34a853'], ['e', '#ea4335']].map(([c, cor], i) => <span key={i} style={{ color: cor }}>{c}</span>)}
  </span>
);

// botão "Entrar com o Google" + cursor que clica em kClique
export function BotaoGoogle({ k, kClique, y = 980 }) {
  if (k <= 0) return null;
  const ok = kClique > 0.12;
  const cx = 540 + 120 - sai(cl(kClique + 0.5) / 0.5) * 60, cy = y + 120 - sai(cl(kClique + 0.5) / 0.5) * 60;
  const aperta = kClique > 0 && kClique < 0.12 ? 0.94 : 1;
  return (
    <>
      <div style={{ position: 'absolute', top: y, width: '100%', display: 'flex', justifyContent: 'center', ...entra(k) }}>
        <div style={{ transform: `scale(${aperta})`, display: 'flex', alignItems: 'center', gap: 16, padding: '22px 44px', borderRadius: 999, background: ok ? LIMA : 'white', boxShadow: ok ? `0 0 40px ${LIMA}` : '0 8px 30px rgba(0,0,0,.6)', fontFamily: SANS, fontWeight: 700, fontSize: 38, color: '#111' }}>
          {ok ? '✓ Conta Google conectada' : <><Google size={38} /> Entrar com o Google</>}
        </div>
      </div>
      {kClique > 0.12 ? <Anel k={kClique - 0.12} y={y + 45} r={300} /> : null}
      <svg style={{ position: 'absolute', left: cx, top: cy, opacity: cl((kClique + 0.6) / 0.2) }} width="54" height="64" viewBox="0 0 24 28"><path d="M2 1 L2 22 L8 17 L12 26 L15 25 L11 16 L19 16 Z" fill="white" stroke="#111" strokeWidth="1.6" /></svg>
    </>
  );
}

// terminal com digitação: linhas [{texto, t (seg locais), cor}]
export function Terminal({ k, y = 420, titulo = 'Claude Code — ~/meu-projeto', linhas = [], h = 420 }) {
  if (k <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: 70, top: y, width: 940, height: h, borderRadius: 20, background: '#0b0d0b', border: `3px solid ${LIMA}`, boxShadow: `0 0 30px ${LIMA}44`, overflow: 'hidden', ...entra(k) }}>
      <div style={{ height: 54, display: 'flex', alignItems: 'center', gap: 12, padding: '0 22px', borderBottom: '1px solid #1f241e' }}>
        {['#ff5f57', '#febc2e', '#28c840'].map((c) => <div key={c} style={{ width: 16, height: 16, borderRadius: 8, background: c }} />)}
        <div style={{ flex: 1, textAlign: 'center', fontFamily: MONO, fontSize: 22, color: '#e8794a' }}>{titulo}</div>
      </div>
      <div style={{ padding: '22px 28px', fontFamily: MONO, fontSize: 30, lineHeight: 1.6 }}>
        {linhas.map((l, i) => {
          const kk = k - (l.t ?? i * 0.4);
          if (kk < 0) return null;
          const n = Math.floor(cl(kk / Math.max(0.25, l.texto.length * 0.025)) * l.texto.length);
          return <div key={i} style={{ color: l.cor ?? '#e6ebe4', whiteSpace: 'pre' }}>{l.texto.slice(0, n)}{n < l.texto.length ? <span style={{ background: LIMA, color: LIMA }}>_</span> : null}</div>;
        })}
      </div>
    </div>
  );
}

// barra de cota que anima de "de" até "ate" (0..100)
export function Barra({ de = 100, ate = 100, k, cor = LIMA, h = 22 }) {
  const v = de + (ate - de) * sai(cl(k / 0.9));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 18 }}>
      <div style={{ flex: 1, height: h, borderRadius: h, background: '#1c201b', overflow: 'hidden' }}><div style={{ width: `${v}%`, height: '100%', background: cor, boxShadow: `0 0 16px ${cor}` }} /></div>
      <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 30, color: cor, width: 90, textAlign: 'right' }}>{Math.round(v)}%</div>
    </div>
  );
}

// legenda: até 3 palavras; a palavra da vez fica numa moldura neon (como seleção)
export function Legenda({ frase, t, y = 1590 }) {
  if (!frase) return null;
  const ps = frase.palavras;
  let i = ps.findLastIndex((p) => t >= p.ini - 0.03);
  if (i < 0 || t > frase.fim + 0.25) return null;
  const ini = Math.floor(i / 3) * 3;
  const bloco = ps.slice(ini, Math.min(ps.length, ini + 3));
  return (
    <div style={{ position: 'absolute', top: y, width: '100%', display: 'flex', justifyContent: 'center', gap: 14, fontFamily: SANS, fontWeight: 800, fontSize: 66, letterSpacing: -1 }}>
      {bloco.map((p, j) => {
        const idx = ini + j;
        if (idx > i) return null;
        const atual = idx === i;
        return (
          <span key={idx} style={{ position: 'relative', color: 'white', padding: '0 10px', textShadow: '0 4px 20px rgba(0,0,0,.9)', transform: `scale(${atual ? 0.92 + 0.08 * Math.min(1, pop(t - p.ini, 0.2)) : 1})` }}>
            {p.w}
            {atual ? <>
              <span style={{ position: 'absolute', inset: '-2px -2px', border: `3px solid ${LIMA}`, borderRadius: 4, boxShadow: `0 0 16px ${LIMA}77` }} />
              {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b], q) => <span key={q} style={{ position: 'absolute', left: a ? undefined : -7, right: a ? -7 : undefined, top: b ? undefined : -7, bottom: b ? -7 : undefined, width: 10, height: 10, borderRadius: 5, background: LIMA }} />)}
            </> : null}
          </span>
        );
      })}
    </div>
  );
}

// polvinho em pixel art (personagem nosso): grade gerada por código, tentáculos ondulam, pisca e fala
export function Polvo({ t, falando = 0, px = 24 }) {
  const W = 20, H = 19, cor = { o: '#f07a3a', d: '#c4521d', h: '#ffb98a', e: '#14100e', w: '#ffffff', m: '#3a0f08', l: '#ff7d8c', c: '#4a1a08' };
  const g = Array.from({ length: H }, () => Array(W).fill(null));
  for (let y = 0; y < 12; y++) for (let x = 0; x < W; x++) {
    const v = ((x - 9.5) / 8.6) ** 2 + ((y - 6.5) / 6.4) ** 2;
    if (v < 1) g[y][x] = (x > 14 || y > 9) ? 'd' : ((x - 6) ** 2 + (y - 3) ** 2 < 4 ? 'h' : 'o');
  }
  // tentáculos: 6 colunas que ondulam (cada uma com fase própria) e enrolam na ponta
  [2, 5, 8, 11, 14, 17].forEach((x0, i) => {
    for (let y = 11; y < H; y++) {
      const dx = Math.round(1.3 * Math.sin(t * 5 + y * 0.9 + i * 1.7) * ((y - 10) / 8));
      const x = x0 + dx + (y === H - 1 ? (i < 3 ? -1 : 1) : 0);
      for (const xx of [x, x + 1]) if (xx >= 0 && xx < W && (y < H - 1 || xx === x)) g[y][xx] = y > 15 ? 'd' : 'o';
    }
  });
  const pisca = (t % 3.1) < 0.13;
  const olho = Math.round(Math.sin(t * 0.8));
  [[5, 5], [12, 5]].forEach(([ox, oy]) => {
    if (pisca) { for (let x = ox; x < ox + 3; x++) g[oy + 1][x] = 'e'; return; }
    for (let y = oy; y < oy + 3; y++) for (let x = ox; x < ox + 3; x++) g[y][x] = 'w';
    g[oy + 1][ox + 1 + olho] = 'e'; g[oy + 2][ox + 1 + olho] = 'e';
  });
  g[8][4] = 'l'; g[8][16] = 'l';
  if (falando > 0.15) { for (let x = 9; x < 11; x++) { g[8][x] = 'm'; if (falando > 0.55) g[9][x] = 'm'; } g[falando > 0.55 ? 9 : 8][9] = falando > 0.55 ? 'l' : 'm'; }
  else { g[8][9] = 'm'; g[8][10] = 'm'; }
  const rects = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x]) rects.push(<rect key={x + '_' + y} x={x} y={y} width="1.02" height="1.02" fill={cor[g[y][x]]} />);
    else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => g[y + b]?.[x + a] && !['l'].includes(g[y + b][x + a]))) rects.push(<rect key={'c' + x + '_' + y} x={x} y={y} width="1.02" height="1.02" fill={cor.c} />);
  }
  const quica = Math.round(Math.abs(Math.sin(t * 3.2)) * 1.5);
  return <svg width={W * px} height={(H + 2) * px} viewBox={`0 ${-2} ${W} ${H + 2}`} shapeRendering="crispEdges" style={{ overflow: 'visible', filter: 'drop-shadow(0 0 30px rgba(240,122,58,.45))' }}>
    <ellipse cx="10" cy={H + 0.6} rx={7 - quica} ry="0.7" fill="#000" opacity=".5" />
    <g transform={`translate(0 ${-quica})`}>{rects}</g>
  </svg>;
}
