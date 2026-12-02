import React from 'react';
import { AbsoluteFill, Img, OffthreadVideo, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/JetBrainsMono';
import { Pixel } from './Pixel.jsx';
import { Conversa } from './Conversa.jsx';
import { Repo } from './Repo.jsx';
import { Motion, temMotion } from './Motion.jsx';
import { Demo } from './Demo.jsx';

const { fontFamily: mono } = loadFont('normal', { weights: ['400', '700'], subsets: ['latin'] });
const VERMELHO = '#E0201B';
const PAPEL = '#f2f0ea';

// Corte de reação: o personagem em tela cheia, com "soco" de zoom na entrada,
// respirando sempre e dando um tranco a cada palavra em CAPS ou palavrão.
const Expressao = ({ src, lado = 1080, batidas = [] }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const soco = spring({ frame, fps, config: { damping: 14, stiffness: 260 } });
  const respira = 1 + Math.sin(frame / 9) * 0.012;
  const tranco = batidas.reduce((acc, t) => {
    const desde = frame - Math.round(t * fps);
    return desde >= 0 && desde < 10 ? Math.max(acc, interpolate(desde, [0, 2, 10], [0, 0.12, 0])) : acc;
  }, 0);
  const giro = tranco ? (random(`g${frame}`) - 0.5) * 6 : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: PAPEL, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      <Img
        src={staticFile(src)}
        style={{ width: lado, height: lado, objectFit: 'cover', transform: `scale(${(1.25 - 0.25 * soco) * respira * (1 + tranco)}) rotate(${giro}deg)` }}
      />
    </AbsoluteFill>
  );
};

// Tela de texto: o personagem escurecido por trás, aproximando devagar (nunca tela preta parada).
const Texto = ({ imagem }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const zoom = interpolate(frame, [0, durationInFrames], [1.1, 1.3]);
  return (
    <AbsoluteFill style={{ backgroundColor: 'black', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}>
      {imagem ? <Img src={staticFile(imagem)} style={{ width: 1080, height: 1080, objectFit: 'cover', opacity: 0.28, filter: 'contrast(1.4)', transform: `scale(${zoom})` }} /> : null}
    </AbsoluteFill>
  );
};

// Print de tela (site, figma, conversa): nunca corta. "rolar" desce devagar por um print comprido
// (página inteira, celular); "inteiro" mostra tudo com um zoom leve.
// Print comprido (página inteira, celular) sempre ocupa a largura toda e desce no máximo
// ~2 telas durante a fala, pra dar tempo de ver. "inicio" (0 a 1) escolhe de onde começa.
const Print = ({ src, ajuste = 'inteiro', largura, altura, inicio = 0 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width: W, height: H } = useVideoConfig();
  const t = interpolate(frame, [0, Math.max(durationInFrames - 1, 1)], [0, 1], { extrapolateRight: 'clamp', easing: (x) => x * x * (3 - 2 * x) });
  const entrada = spring({ frame, fps: 30, config: { damping: 14 } });
  const comprido = largura && altura && altura / largura > 1.6;
  if (comprido || ajuste === 'rolar') {
    const ref = H > W ? 940 : W; // o cartão do vídeo tem 940 de largura
    const alturaNaTela = largura ? (altura * ref) / largura : H * 4;
    const sobra = Math.max(0, alturaNaTela - 840);
    const comeco = Math.min(sobra, sobra * Number(inicio || 0));
    const desce = Math.min(sobra - comeco, 840 * 2);
    return (
      <AbsoluteFill style={{ backgroundColor: '#f2f0ea', overflow: 'hidden' }}>
        <Img src={staticFile(src)} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: 'auto', transform: `translateY(${-(comeco + desce * t)}px)` }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ backgroundColor: '#f2f0ea' }}>
      <AbsoluteFill style={{ padding: 24 }}>
        <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'contain', transform: `scale(${0.96 + 0.04 * entrada + 0.04 * t})` }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Gravacao = ({ src, inicio = 0 }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <OffthreadVideo src={staticFile(src)} startFrom={Math.round(inicio * fps)} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    </AbsoluteFill>
  );
};

// Código aparecendo linha a linha. "+" = linha nova (destaque), "-" = linha removida (vermelha).
const Codigo = ({ arquivo, linhas = [], compacto }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b0b0b', padding: compacto ? '80px 40px 0' : '0 44px', justifyContent: compacto ? 'flex-start' : 'center' }}>
      {arquivo ? <div style={{ fontFamily: mono, color: '#777', fontSize: 34, marginBottom: 28 }}>{arquivo}</div> : null}
      {linhas.map((l, i) => {
        const aparece = interpolate(frame, [i * 4, i * 4 + 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        const nova = l.tipo === '+';
        const removida = l.tipo === '-';
        return (
          <div
            key={i}
            style={{
              fontFamily: mono,
              fontSize: 46,
              lineHeight: 1.4,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
              opacity: aparece,
              transform: `translateX(${(1 - aparece) * -30}px)`,
              color: nova ? 'black' : removida ? VERMELHO : '#bdbdbd',
              backgroundColor: nova ? 'white' : 'transparent',
              fontWeight: nova ? 700 : 400,
              textDecoration: removida ? 'line-through' : 'none',
              padding: nova ? '4px 12px' : '0 12px',
              margin: nova ? '6px 0' : 0,
            }}
          >
            {`${l.tipo === ' ' ? ' ' : l.tipo} ${l.texto}`}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// Arte oficial (material promocional): preenche a área com um zoom lento.
const Arte = ({ src }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const zoom = interpolate(frame, [0, durationInFrames], [1.05, 1.15]);
  return (
    <AbsoluteFill style={{ backgroundColor: 'black', overflow: 'hidden' }}>
      <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} />
    </AbsoluteFill>
  );
};

// Trecho de clipe de outra pessoa: som baixo por baixo da narração e crédito sempre na tela.
const Clipe = ({ src, credito }) => (
  <AbsoluteFill style={{ backgroundColor: 'black' }}>
    <OffthreadVideo src={staticFile(src)} volume={0.35} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    {credito ? (
      <div style={{ position: 'absolute', top: 120, left: 40, fontFamily: mono, fontSize: 30, color: 'white', background: 'rgba(0,0,0,0.7)', padding: '6px 14px', border: '2px solid white' }}>
        {credito}
      </div>
    ) : null}
  </AbsoluteFill>
);

// Aparece no lugar de uma gravação ou expressão que ainda não existe.
const Aviso = ({ descricao }) => (
  <AbsoluteFill style={{ backgroundColor: '#111', justifyContent: 'flex-start', alignItems: 'center', paddingTop: 260 }}>
    <div style={{ border: `6px dashed ${VERMELHO}`, padding: 40, margin: 60, fontFamily: mono, color: 'white', fontSize: 40, textAlign: 'center' }}>
      <div style={{ color: VERMELHO, fontSize: 52, marginBottom: 20 }}>🎥 GRAVAR</div>
      {descricao}
    </div>
  </AbsoluteFill>
);

export const Cena = ({ cena, compacto = false, batidas = [] }) => {
  switch (cena.tipo) {
    case 'expressao': return <Expressao src={cena.src} lado={1080} batidas={batidas} />;
    case 'texto': return <Texto imagem={cena.imagem} />;
    case 'gravacao': return <Gravacao src={cena.src} inicio={cena.inicio} />;
    case 'arte': return <Arte src={cena.src} />;
    case 'print': return <Print src={cena.src} ajuste={cena.ajuste} largura={cena.largura} altura={cena.altura} inicio={cena.inicio} />;
    case 'clipe': return <Clipe src={cena.src} credito={cena.credito} />;
    case 'codigo': return <Codigo arquivo={cena.arquivo} linhas={cena.linhas} compacto={compacto} />;
    // chat em pixel virou conversa com visual sorteado (o pixel preto de sempre já estava batido)
    case 'pixel':
      if (cena.pixel_mesmo) return <Pixel cena={cena} compacto={compacto} />;
      if (cena.modelo === 'chat') return <Conversa cena={{ ...cena, nome_ia: (cena.mensagens ?? []).find((m) => !['eu', 'dev'].includes(m.de))?.de ?? 'IA' }} />;
      return temMotion(cena.modelo) ? <Motion cena={cena} /> : <Pixel cena={cena} compacto={compacto} />;
    case 'conversa': return <Conversa cena={cena} />;
    case 'repo': return <Repo cena={cena} />;
    case 'demo': return <Demo cena={cena} />;
    case 'aviso': return <Aviso descricao={cena.descricao} />;
    default: return <AbsoluteFill style={{ backgroundColor: 'black' }} />;
  }
};
