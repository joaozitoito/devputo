import React from 'react';
import { AbsoluteFill, interpolate, random, useCurrentFrame } from 'remotion';

// Tela tremendo nas falas de raiva: forte no começo, depois diminui.
export const Tremida = ({ ativa, children }) => {
  const frame = useCurrentFrame();
  if (!ativa) return <AbsoluteFill>{children}</AbsoluteFill>;
  const forca = interpolate(frame, [0, 14], [26, 8], { extrapolateRight: 'clamp' });
  const x = (random(`x${frame}`) - 0.5) * forca;
  const y = (random(`y${frame}`) - 0.5) * forca;
  return <AbsoluteFill style={{ transform: `translate(${x}px, ${y}px) scale(1.04)` }}>{children}</AbsoluteFill>;
};

// Clarão branco rápido no corte de reação.
export const Flash = () => {
  const frame = useCurrentFrame();
  const opacidade = interpolate(frame, [0, 4], [0.9, 0], { extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ backgroundColor: 'white', opacity: opacidade, pointerEvents: 'none' }} />;
};

// Granulado leve por cima de tudo, pra dar textura de papel/xerox.
// É fixo (não muda a cada frame): granulado mexendo triplica o tamanho do arquivo.
export const Granulado = () => {
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', opacity: 0.07, mixBlendMode: 'multiply' }}>
      <svg width="1080" height="1920">
        <filter id="grao">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={3} />
        </filter>
        <rect width="100%" height="100%" filter="url(#grao)" />
      </svg>
    </AbsoluteFill>
  );
};
