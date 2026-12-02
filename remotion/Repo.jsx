import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/JetBrainsMono';

// Card de repositório (genérico, sem logo de site nenhum): nome, estrelas subindo,
// descrição, linguagem e o comando de instalar sendo digitado no terminal.
const { fontFamily: MONO } = loadFont('normal', { weights: ['400', '700'], subsets: ['latin', 'latin-ext'] });
const PAPEL = '#f2f0ea';
const VERMELHO = '#E0201B';

export const Repo = ({ cena }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const [dono, nome] = String(cena.repo ?? 'dono/repo').split('/');
  const total = Number(cena.estrelas) || 0;
  const fimEstrelas = Math.max(12, Math.round(durationInFrames * 0.45));
  const estrelas = Math.round(interpolate(frame, [3, fimEstrelas], [0, total], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }));
  const entrada = spring({ frame, fps, config: { damping: 14 } });
  const comando = cena.comando ? String(cena.comando) : '';
  const iniDigita = Math.round(durationInFrames * 0.35);
  const letras = Math.round(interpolate(frame, [iniDigita, iniDigita + Math.max(10, comando.length * 1.2)], [0, comando.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  const cursor = Math.floor(frame / 8) % 2 === 0;
  const descricao = String(cena.descricao ?? '').slice(0, 110);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0e0e0e', padding: '70px 48px', fontFamily: MONO, color: PAPEL, justifyContent: 'center', gap: 34 }}>
      <div style={{ transform: `translateY(${(1 - entrada) * 40}px)`, opacity: entrada }}>
        <div style={{ fontSize: 34, opacity: 0.6 }}>{dono} /</div>
        <div style={{ fontSize: nome && nome.length > 18 ? 58 : 72, fontWeight: 700, lineHeight: 1.1, wordBreak: 'break-all' }}>{nome}</div>
      </div>
      {descricao ? <div style={{ fontSize: 34, lineHeight: 1.35, opacity: 0.85 }}>{descricao}</div> : null}
      <div style={{ display: 'flex', gap: 30, alignItems: 'center', fontSize: 40 }}>
        <span style={{ color: frame >= fimEstrelas ? VERMELHO : PAPEL, fontWeight: 700, transform: frame >= fimEstrelas && frame < fimEstrelas + 6 ? 'scale(1.15)' : 'none', display: 'inline-block' }}>
          ★ {estrelas.toLocaleString('pt-BR')}
        </span>
        {cena.linguagem ? <span style={{ opacity: 0.7 }}>● {cena.linguagem}</span> : null}
      </div>
      {comando ? (
        <div style={{ background: '#1c1c1c', border: '3px solid #333', padding: '22px 24px', fontSize: comando.length > 40 ? 28 : 34, lineHeight: 1.4, wordBreak: 'break-all' }}>
          <span style={{ color: VERMELHO }}>$ </span>{comando.slice(0, letras)}{cursor ? '▍' : ''}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
