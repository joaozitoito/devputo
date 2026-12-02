import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/JetBrainsMono';
import { useTema } from './Tema.jsx';

// DEMO de ferramenta (MCP, skill, plugin): o dev pede, o Claude chama a ferramenta (os "tool calls"
// aparecem rodando e ficam ✓) e o resultado se monta na tela. Mostra COMO a ferramenta funciona,
// segundo o README (o selo "simulação" fica no canto: o devputo não diz que testou).
// cena: {"tipo":"demo","ferramenta":"MROffice","pedido":"faz a planilha do amigo secreto",
//        "fala_claude":"bora, vou usar o MROffice", "passos":[{"tool":"excel.create","args":"amigo secreto"}],
//        "resultado":{"tipo":"tabela","titulo":"amigo secreto","linhas":[["quem","tira"],["ana","bia"]]}}
const { fontFamily: MONO } = loadFont('normal', { weights: ['400', '700'], subsets: ['latin', 'latin-ext'] });
const SANS = 'Helvetica, Arial, sans-serif';

const Girando = ({ frame, cor }) => (
  <div style={{ width: 30, height: 30, borderRadius: 15, border: `5px solid ${cor}`, borderTopColor: 'transparent', transform: `rotate(${frame * 18}deg)` }} />
);

export const Demo = ({ cena }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const T = useTema();
  const D = Math.max(durationInFrames, 40);
  const fase = (a, b) => interpolate(frame, [a * D, b * D], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const pedido = String(cena.pedido ?? '');
  const letrasPedido = Math.round(fase(0.02, 0.2) * pedido.length);
  const falaClaude = String(cena.fala_claude ?? `bora. vou usar o ${cena.ferramenta ?? 'MCP'}`);
  const passos = (cena.passos ?? []).slice(0, 3);
  const r = cena.resultado ?? null;
  const tPassos = (i) => 0.34 + i * (0.3 / Math.max(1, passos.length));
  const mostraResultado = frame >= 0.68 * D;
  const entra = (ini) => spring({ frame: frame - ini * D, fps, config: { damping: 14, stiffness: 220 } });

  return (
    <AbsoluteFill style={{ background: T.cartao, fontFamily: SANS, color: T.tinta, padding: '0 0 24px' }}>
      {/* barra do topo */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '22px 28px', background: T.escuro, color: T.cartao }}>
        <div style={{ fontSize: 30, fontWeight: 800 }}>você ⇄ Claude</div>
        <div style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: 24, padding: '6px 16px', borderRadius: 999, background: T.destaque, color: '#111', fontWeight: 700 }}>
          🔌 {cena.ferramenta ?? 'MCP'}
        </div>
      </div>
      <div style={{ padding: '24px 30px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* pedido do dev (sai de cena quando o resultado chega, pra caber) */}
        {!mostraResultado ? <div style={{ alignSelf: 'flex-end', maxWidth: '82%', fontSize: 38, lineHeight: 1.25, padding: '16px 24px', borderRadius: '26px 26px 6px 26px', background: T.tinta, color: T.cartao }}>
          {pedido.slice(0, letrasPedido)}{letrasPedido < pedido.length && Math.floor(frame / 6) % 2 === 0 ? '▍' : ''}
        </div> : null}
        {/* resposta do Claude */}
        {frame >= 0.22 * D && !mostraResultado ? (
          <div style={{ alignSelf: 'flex-start', maxWidth: '82%', opacity: entra(0.22), transform: `translateY(${(1 - entra(0.22)) * 30}px)` }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: T.destaque, marginBottom: 6 }}>🐙 Claude</div>
            <div style={{ fontSize: 36, lineHeight: 1.25, padding: '14px 22px', borderRadius: '26px 26px 26px 6px', background: 'rgba(0,0,0,0.07)' }}>{falaClaude}</div>
          </div>
        ) : null}
        {/* chamadas da ferramenta */}
        {passos.map((p, i) => {
          const ini = tPassos(i);
          if (frame < ini * D) return null;
          const feito = frame >= (ini + 0.12) * D;
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 16, fontFamily: MONO, fontSize: 28, padding: '12px 18px', borderRadius: 14,
              border: `3px solid ${feito ? '#2bb673' : T.tinta}`, opacity: entra(ini), transform: `translateX(${(1 - entra(ini)) * -40}px)` }}>
              {feito ? <span style={{ fontSize: 30, color: '#2bb673', fontWeight: 900 }}>✓</span> : <Girando frame={frame} cor={T.destaque} />}
              <span style={{ fontWeight: 700 }}>{p.tool}</span>
              {p.args ? <span style={{ opacity: 0.6, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>({p.args})</span> : null}
            </div>
          );
        })}
        {/* resultado montando */}
        {mostraResultado && r ? <Resultado r={r} p={fase(0.68, 0.95)} e={entra(0.68)} /> : null}
      </div>
      <div style={{ position: 'absolute', right: 20, bottom: 14, fontSize: 18, opacity: 0.45 }}>simulação · segundo o README</div>
    </AbsoluteFill>
  );
};

const Resultado = ({ r, p, e }) => {
  const T = useTema();
  const caixa = { marginTop: 6, borderRadius: 18, overflow: 'hidden', border: `3px solid ${T.tinta}`, transform: `scale(${0.85 + 0.15 * e})`, opacity: e, background: 'white' };
  if (r.tipo === 'tabela') {
    const linhas = (r.linhas ?? []).slice(0, 6).map((l) => l.slice(0, 4));
    const total = linhas.reduce((s, l) => s + l.length, 0);
    let n = 0;
    const visiveis = Math.round(p * total);
    return (
      <div style={caixa}>
        {r.titulo ? <div style={{ padding: '10px 16px', fontWeight: 800, fontSize: 26, background: T.destaque, color: '#111' }}>📊 {r.titulo}</div> : null}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(...linhas.map((l) => l.length), 1)}, 1fr)` }}>
          {linhas.flatMap((l, i) => l.map((c, j) => {
            n += 1;
            return <div key={`${i}-${j}`} style={{ padding: '10px 14px', fontFamily: MONO, fontSize: 26, borderTop: '2px solid #e3e3e3', borderLeft: j ? '2px solid #e3e3e3' : 'none', fontWeight: i === 0 ? 800 : 400, background: n <= visiveis ? (i === 0 ? '#f4f4f4' : 'white') : 'white', color: n <= visiveis ? '#111' : 'transparent' }}>{c}</div>;
          }))}
        </div>
      </div>
    );
  }
  const itens = r.tipo === 'lista' ? (r.itens ?? []).slice(0, 5) : [String(r.texto ?? '')];
  const ate = Math.ceil(p * itens.length);
  return (
    <div style={{ ...caixa, padding: '14px 20px' }}>
      {r.titulo ? <div style={{ fontWeight: 800, fontSize: 28, marginBottom: 8 }}>✨ {r.titulo}</div> : null}
      {itens.slice(0, Math.max(1, ate)).map((it, i) => <div key={i} style={{ fontSize: 30, lineHeight: 1.3, color: '#111' }}>{r.tipo === 'lista' ? '• ' : ''}{it}</div>)}
    </div>
  );
};
