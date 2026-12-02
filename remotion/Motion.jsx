import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Anton';
import { useTema } from './Tema.jsx';

// Cenas em estilo MOTION (cartão creme, tipografia grande, ícone, entrada com mola): substituem as
// animações 8-bit pretas, que já estavam batidas. Usam os mesmos campos dos modelos "pixel" do roteiro,
// então roteiro antigo também sai assim. ("pixel_mesmo": true na cena força o 8-bit antigo.)
const { fontFamily: ANTON } = loadFont();
const SANS = 'Helvetica, Arial, sans-serif';
const CREME = '#f3ead8';
const TINTA = '#1d1720';
const LARANJA = '#ff7a2f';
const VERMELHO = '#e0412f';
const VERDE = '#2bb673';
const ICONES = { bug: '🐛', caveira: '💀', coracao: '❤️', ovo: '🥚', fogo: '🔥', alerta: '⚠️', moeda: '🪙' };

const useMola = (atraso = 0, config = { damping: 13, stiffness: 200 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - atraso, fps, config });
};
const Fundo = ({ children, escuro = false }) => {
  const T = useTema();
  return <AbsoluteFill style={{ background: escuro ? T.escuro : T.cartao, fontFamily: SANS, color: escuro ? T.cartao : T.tinta, alignItems: 'center', justifyContent: 'center', padding: 50 }}>{children}</AbsoluteFill>;
};
const Rotulo = ({ children, cor }) => { const T = useTema(); return <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 48, color: cor ?? T.tinta, textAlign: 'center', lineHeight: 1.15 }}>{children}</div>; };

// contador: número subindo até travar em vermelho (ex.: linhas apagadas, R$ de cobrança)
const Numero = ({ cena }) => {
  const T = useTema();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const e = useMola();
  const ate = Number(cena.ate) || 0;
  const p = interpolate(frame, [4, Math.max(10, durationInFrames * 0.6)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const valor = Math.round(ate * (1 - (1 - p) ** 3));
  const travou = p >= 1;
  return (
    <Fundo>
      <div style={{ fontSize: 120, transform: `scale(${e}) rotate(${(1 - e) * -20}deg)` }}>{ICONES[cena.icone] ?? '📈'}</div>
      <div style={{ fontFamily: ANTON, fontSize: String(ate).length > 6 ? 190 : 240, lineHeight: 1, color: travou ? VERMELHO : T.tinta, transform: `scale(${travou ? 1 + 0.05 * Math.sin(frame) : 1})` }}>
        {cena.prefixo ?? ''}{valor.toLocaleString('pt-BR')}{cena.sufixo ?? ''}
      </div>
      <Rotulo>{cena.rotulo}</Rotulo>
    </Fundo>
  );
};

// barra: medidor esvaziando (vida do dev, cota da IA, paciência)
const Medidor = ({ cena }) => {
  const T = useTema();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const e = useMola();
  const de = Number(cena.de ?? 100), ate = Number(cena.ate ?? 0);
  const v = interpolate(frame, [8, Math.max(14, durationInFrames * 0.7)], [de, ate], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const cor = v > 50 ? VERDE : v > 20 ? T.destaque : VERMELHO;
  return (
    <Fundo>
      <Rotulo>{cena.rotulo}</Rotulo>
      <div style={{ width: 760, height: 90, borderRadius: 45, background: '#e2d6bf', marginTop: 40, overflow: 'hidden', transform: `scaleX(${e})`, border: `6px solid ${T.tinta}` }}>
        <div style={{ width: `${Math.max(0, v)}%`, height: '100%', background: cor, borderRadius: 40 }} />
      </div>
      <div style={{ fontFamily: ANTON, fontSize: 150, color: cor, marginTop: 30 }}>{Math.round(v)}%</div>
    </Fundo>
  );
};

// janela: alerta em cartão, podendo empilhar
const Alerta = ({ cena }) => {
  const T = useTema();
  const frame = useCurrentFrame();
  const n = Math.min(4, Math.max(1, Number(cena.repetir) || 1));
  return (
    <Fundo escuro>
      {Array.from({ length: n }, (_, i) => {
        const e = spring({ frame: frame - i * 6, fps: 30, config: { damping: 12, stiffness: 220 } });
        if (frame < i * 6) return null;
        return (
          <div key={i} style={{ position: 'absolute', width: 700, background: T.cartao, borderRadius: 34, padding: '34px 36px', boxShadow: '0 20px 40px rgba(0,0,0,0.45)',
            transform: `translate(${i * 26 - (n - 1) * 13}px, ${i * 34 - (n - 1) * 17}px) rotate(${(i % 2 ? 1 : -1) * 2.5}deg) scale(${0.7 + 0.3 * e})`, opacity: e }}>
            <div style={{ fontSize: 34, fontWeight: 800, color: VERMELHO }}>⚠️ {cena.titulo ?? 'erro'}</div>
            <div style={{ fontSize: 46, fontWeight: 800, margin: '16px 0 24px', lineHeight: 1.15 }}>{cena.mensagem}</div>
            <div style={{ display: 'flex', gap: 16 }}>
              {(cena.botoes ?? ['ok']).slice(0, 3).map((b, j) => (
                <div key={j} style={{ padding: '12px 30px', borderRadius: 999, fontSize: 32, fontWeight: 800, background: j === 0 ? T.tinta : 'transparent', color: j === 0 ? T.cartao : T.tinta, border: `4px solid ${T.tinta}` }}>{b}</div>
              ))}
            </div>
          </div>
        );
      })}
    </Fundo>
  );
};

// relogio: horário virando a noite
const Relogio = ({ cena }) => {
  const T = useTema();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const min = (s) => { const [h, m] = String(s ?? '00:00').split(':').map(Number); return h * 60 + (m || 0); };
  let a = min(cena.de), b = min(cena.ate);
  if (b < a) b += 24 * 60;
  const agora = Math.round(interpolate(frame, [4, durationInFrames * 0.75], [a, b], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })) % (24 * 60);
  const hh = String(Math.floor(agora / 60)).padStart(2, '0'), mm = String(agora % 60).padStart(2, '0');
  return (
    <Fundo escuro>
      <div style={{ fontSize: 110 }}>{agora < 6 * 60 || agora > 21 * 60 ? '🌙' : '☀️'}</div>
      <div style={{ fontFamily: ANTON, fontSize: 260, color: T.cartao, lineHeight: 1 }}>{hh}<span style={{ opacity: frame % 30 < 15 ? 1 : 0.3 }}>:</span>{mm}</div>
      <Rotulo cor={T.destaque}>{cena.rotulo}</Rotulo>
    </Fundo>
  );
};

// lista: checklist estilo "seus takes": cada item entra e leva ✗ vermelho (riscado) ou ✓ verde
const Checklist = ({ cena }) => {
  const T = useTema();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const itens = (cena.itens ?? []).slice(0, 5);
  const passo = Math.max(8, (durationInFrames * 0.75) / Math.max(1, itens.length));
  const certo = cena.marca === 'v';
  return (
    <Fundo>
      <div style={{ width: 760 }}>
        <div style={{ fontSize: 44, fontWeight: 800, marginBottom: 24 }}>📋 {cena.titulo ?? 'tentativas'}</div>
        {itens.map((it, i) => {
          const ini = i * passo;
          if (frame < ini) return null;
          const e = spring({ frame: frame - ini, fps: 30, config: { damping: 14 } });
          const marca = frame - ini > passo * 0.5;
          return (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 6px', borderBottom: '3px solid #e0d3ba', transform: `translateX(${(1 - e) * -60}px)`, opacity: e }}>
              <span style={{ fontSize: 46, fontWeight: 700, textDecoration: marca && !certo ? 'line-through' : 'none', opacity: marca && !certo ? 0.45 : 1 }}>{it}</span>
              {marca ? <span style={{ fontSize: 50, fontWeight: 900, color: certo ? VERDE : VERMELHO }}>{certo ? '✓' : '✗'}</span> : null}
            </div>
          );
        })}
      </div>
    </Fundo>
  );
};

// fim: carimbo batendo (GAME OVER / LEVEL UP)
const Carimbo = ({ cena }) => {
  const T = useTema();
  const e = useMola(2, { damping: 9, stiffness: 260 });
  const vitoria = /level|win|venceu|passou/i.test(cena.texto ?? '');
  const cor = vitoria ? VERDE : VERMELHO;
  return (
    <Fundo escuro>
      <div style={{ transform: `scale(${2.2 - 1.2 * e}) rotate(-9deg)`, opacity: Math.min(1, e * 1.5), border: `12px solid ${cor}`, borderRadius: 24, padding: '20px 50px', fontFamily: ANTON, fontSize: 150, color: cor, letterSpacing: 4, background: 'rgba(0,0,0,0.15)' }}>
        {cena.texto ?? 'GAME OVER'}
      </div>
      {cena.subtitulo ? <div style={{ marginTop: 60, fontSize: 46, fontWeight: 800, color: T.cartao, opacity: e }}>{cena.subtitulo}</div> : null}
    </Fundo>
  );
};

// sprite: ícone grande pulando com um texto
const Icone = ({ cena }) => {
  const T = useTema();
  const frame = useCurrentFrame();
  const e = useMola();
  return (
    <Fundo>
      <div style={{ width: 360, height: 360, borderRadius: 60, background: 'white', boxShadow: '0 16px 0 #d9ccb2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 210,
        transform: `translateY(${-Math.abs(Math.sin(frame / 7)) * 30}px) scale(${e}) rotate(${Math.sin(frame / 9) * 4}deg)` }}>{ICONES[cena.icone] ?? '✨'}</div>
      <div style={{ marginTop: 50 }}><Rotulo>{cena.texto}</Rotulo></div>
    </Fundo>
  );
};

const MODELOS = { contador: Numero, barra: Medidor, janela: Alerta, relogio: Relogio, lista: Checklist, fim: Carimbo, sprite: Icone };
export const temMotion = (modelo) => Boolean(MODELOS[modelo]);
export const Motion = ({ cena }) => {
  const C = MODELOS[cena.modelo];
  return C ? <C cena={cena} /> : null;
};
