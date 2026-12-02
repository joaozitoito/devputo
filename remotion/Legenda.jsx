import React from 'react';
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig, random } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Anton';
import { useTema } from './Tema.jsx';

const { fontFamily } = loadFont();
const VERMELHO = '#E0201B';

// Junta as palavras em blocos de até 3, quebrando depois de pontuação (igual ao vídeo de referência).
function agrupar(palavras) {
  const grupos = [];
  let atual = [];
  for (const p of palavras) {
    atual.push(p);
    if (atual.length === 3 || /[.,!?:;…]$/.test(p.legenda)) {
      grupos.push(atual);
      atual = [];
    }
  }
  if (atual.length) grupos.push(atual);
  return grupos;
}

// estilo: 'blocos' (3 palavras, branco e vermelho), 'karaoke' (frase inteira, palavra atual em caixa amarela),
// 'palavra' (uma palavra gigante por vez) ou 'caixa' (texto preto em faixa branca, estilo TikTok).
export const Legenda = ({ palavras, topo = 520, estilo = 'blocos' }) => {
  if (estilo === 'karaoke') return <LegendaKaraoke palavras={palavras} topo={topo} />;
  if (estilo === 'pill') return <LegendaPill palavras={palavras} topo={topo} />;
  if (estilo === 'palavra') return <LegendaPalavra palavras={palavras} topo={topo} />;
  if (estilo === 'caixa') return <LegendaCaixa palavras={palavras} topo={topo} />;
  return <LegendaBlocos palavras={palavras} topo={topo} />;
};

const LegendaBlocos = ({ palavras, topo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const grupos = agrupar(palavras);

  // O bloco visível é o último que já começou a ser falado.
  let grupo = grupos[0];
  for (const g of grupos) if (t >= g[0].ini - 0.05) grupo = g;
  const visiveis = grupo.filter((p) => t >= p.ini - 0.05);
  if (!visiveis.length) return null;

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', top: topo }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 28px', maxWidth: 980, padding: '0 40px' }}>
        {visiveis.map((p, i) => {
          const entrada = spring({ frame: frame - Math.round(p.ini * fps), fps, config: { damping: 12, stiffness: 220 } });
          const escala = (p.caps ? 1.18 : 1) * (0.6 + 0.4 * entrada);
          const tremor = p.caps ? (random(`${p.ini}-${frame}`) - 0.5) * 10 : 0;
          return (
            <span
              key={`${p.ini}-${i}`}
              style={{
                fontFamily,
                fontSize: 128,
                lineHeight: 1.05,
                color: p.caps ? VERMELHO : 'white',
                WebkitTextStroke: '16px black',
                paintOrder: 'stroke fill',
                textShadow: '0 10px 0 rgba(0,0,0,0.85)',
                transform: `translate(${tremor}px, ${tremor / 2}px) scale(${escala})`,
                display: 'inline-block',
              }}
            >
              {p.legenda}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// Frase inteira (até 6 palavras), a palavra falada agora ganha uma caixa amarela.
function agruparFrase(palavras) {
  const grupos = [];
  let atual = [];
  for (const p of palavras) {
    atual.push(p);
    if (atual.length === 6 || /[.!?…]$/.test(p.legenda)) { grupos.push(atual); atual = []; }
  }
  if (atual.length) grupos.push(atual);
  return grupos;
}
// Estilo editorial: uma linha numa pílula escura; o que já foi dito fica branco, a palavra atual
// laranja e o resto da frase aparece apagado (a pessoa lê junto com a voz).
function agruparLinha(palavras) {
  const grupos = [];
  let atual = [];
  for (const p of palavras) {
    atual.push(p);
    if (atual.length === 4 || /[.!?…,]$/.test(p.legenda)) { grupos.push(atual); atual = []; }
  }
  if (atual.length) grupos.push(atual);
  return grupos;
}
const LegendaPill = ({ palavras, topo }) => {
  const frame = useCurrentFrame();
  const T = useTema();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const grupos = agruparLinha(palavras);
  let grupo = grupos[0];
  for (const g of grupos) if (t >= g[0].ini - 0.05) grupo = g;
  if (t < grupo[0].ini - 0.05) return null;
  const entrada = spring({ frame: frame - Math.round(grupo[0].ini * fps), fps, config: { damping: 16, stiffness: 220 } });
  return (
    <AbsoluteFill style={{ alignItems: 'center', top: topo }}>
      <div style={{ display: 'flex', gap: 16, padding: '14px 30px', borderRadius: 22, background: 'rgba(28,20,30,0.88)', boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
        transform: `translateY(${(1 - entrada) * 24}px) scale(${0.94 + 0.06 * entrada})`, opacity: entrada, maxWidth: 1000 }}>
        {grupo.map((p, i) => {
          const dita = t >= p.ini - 0.02;
          const ativa = dita && (i === grupo.length - 1 || t < grupo[i + 1].ini - 0.02);
          return (
            <span key={`${p.ini}-${i}`} style={{ fontFamily, fontSize: 72, lineHeight: 1.1, letterSpacing: 1,
              color: ativa ? T.destaque : dita ? 'white' : 'rgba(255,255,255,0.28)', transform: `scale(${ativa ? 1.06 : 1})`, display: 'inline-block' }}>{p.legenda}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const LegendaKaraoke = ({ palavras, topo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const grupos = agruparFrase(palavras);
  let grupo = grupos[0];
  for (const g of grupos) if (t >= g[0].ini - 0.05) grupo = g;
  if (t < grupo[0].ini - 0.05) return null;
  const atual = [...grupo].reverse().find((p) => t >= p.ini - 0.02);
  const entrada = spring({ frame: frame - Math.round(grupo[0].ini * fps), fps, config: { damping: 14, stiffness: 200 } });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', top: topo }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px 18px', maxWidth: 980, padding: '0 40px', transform: `translateY(${(1 - entrada) * 40}px)`, opacity: entrada }}>
        {grupo.map((p, i) => {
          const ativa = p === atual;
          return (
            <span key={`${p.ini}-${i}`} style={{
              fontFamily, fontSize: 92, lineHeight: 1.1, padding: '0 14px', borderRadius: 14,
              color: ativa ? '#111' : p.caps ? VERMELHO : 'white',
              background: ativa ? '#FFD93B' : 'transparent',
              WebkitTextStroke: ativa ? '0' : '12px black', paintOrder: 'stroke fill',
              transform: `scale(${ativa ? 1.12 : 1}) rotate(${ativa ? -2 : 0}deg)`, display: 'inline-block',
              textShadow: ativa ? 'none' : '0 8px 0 rgba(0,0,0,0.85)',
            }}>{p.legenda}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// Uma palavra gigante por vez, entrando com soco (bom pra ritmo rápido).
const LegendaPalavra = ({ palavras, topo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const atual = [...palavras].reverse().find((p) => t >= p.ini - 0.03);
  if (!atual) return null;
  const entrada = spring({ frame: frame - Math.round(atual.ini * fps), fps, config: { damping: 9, stiffness: 300 } });
  const tremor = atual.caps ? (random(`${atual.ini}-${frame}`) - 0.5) * 14 : 0;
  const tamanho = Math.max(110, Math.min(190, 1400 / Math.max(4, atual.legenda.length)));
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', top: topo }}>
      <span style={{
        fontFamily, fontSize: tamanho, lineHeight: 1, color: atual.caps ? VERMELHO : '#FFD93B',
        WebkitTextStroke: '18px black', paintOrder: 'stroke fill', textShadow: '0 12px 0 rgba(0,0,0,0.9)',
        transform: `translate(${tremor}px, ${tremor / 2}px) scale(${0.4 + 0.6 * entrada}) rotate(${(random(`r${atual.ini}`) - 0.5) * 8}deg)`,
        display: 'inline-block',
      }}>{atual.legenda}</span>
    </AbsoluteFill>
  );
};

// Faixa branca com texto preto (estilo legenda de TikTok), 3 palavras por vez.
const LegendaCaixa = ({ palavras, topo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const grupos = agrupar(palavras);
  let grupo = grupos[0];
  for (const g of grupos) if (t >= g[0].ini - 0.05) grupo = g;
  const visiveis = grupo.filter((p) => t >= p.ini - 0.05);
  if (!visiveis.length) return null;
  const entrada = spring({ frame: frame - Math.round(grupo[0].ini * fps), fps, config: { damping: 12, stiffness: 260 } });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', top: topo }}>
      <div style={{ background: 'white', padding: '10px 28px', borderRadius: 10, boxShadow: '10px 10px 0 rgba(0,0,0,0.85)', transform: `scale(${0.8 + 0.2 * entrada}) rotate(-1.5deg)`, maxWidth: 960 }}>
        {visiveis.map((p, i) => (
          <span key={`${p.ini}-${i}`} style={{ fontFamily, fontSize: 96, lineHeight: 1.1, color: p.caps ? VERMELHO : '#111', marginRight: i < visiveis.length - 1 ? 22 : 0, display: 'inline-block' }}>
            {p.legenda}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
