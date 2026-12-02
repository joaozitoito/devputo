import React from 'react';
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Cena } from './Cena.jsx';
import { Legenda } from './Legenda.jsx';
import { Tremida, Flash, Granulado } from './Efeitos.jsx';
import { TemaContext, paleta, useTema } from './Tema.jsx';

// Em que frame cada fala começa e quanto dura. A pausa_antes vira tela preta em silêncio.
export function calcularLinhaDoTempo(falas, fps) {
  let cursor = 0;
  const itens = falas.map((fala) => {
    const pausa = Math.round((fala.pausa_antes ?? 0) * fps);
    const inicio = cursor + pausa;
    const duracao = Math.max(Math.ceil(fala.duracao * fps) + 2, 8);
    cursor = inicio + duracao;
    return { inicio, duracao };
  });
  return { itens, total: cursor };
}

// Marca d'água: discreta, abaixo da legenda e acima dos botões do TikTok/Reels.
// Troca de lado a cada 8 s, pra ninguém conseguir cortar ou cobrir com um retângulo fixo.
const MarcaDagua = ({ texto }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lado = Math.floor(frame / (8 * fps)) % 2 === 0;
  return (
    <div
      style={{
        position: 'absolute', top: 1500, left: lado ? 60 : undefined, right: lado ? undefined : 60,
        fontFamily: 'Anton, Impact, sans-serif', fontSize: 40, letterSpacing: 2, color: 'white', opacity: 0.55,
        WebkitTextStroke: '6px black', paintOrder: 'stroke fill', pointerEvents: 'none',
      }}
    >
      {texto}
    </div>
  );
};

// Selo do funil: nos últimos 6 s aparece "COMENTA 'X' que eu mando na DM", pulsando no topo.
// Fica fora do áudio, então não quebra o loop da narração.
const SeloFunil = ({ palavra }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const ini = durationInFrames - 6 * fps;
  if (frame < ini) return null;
  const local = frame - ini;
  const entrada = spring({ frame: local, fps, config: { damping: 11, stiffness: 200 } });
  const pulso = 1 + 0.04 * Math.sin(local / 4);
  return (
    <div style={{ position: 'absolute', top: 40, left: 0, right: 0, display: 'flex', justifyContent: 'center', zIndex: 5 }}>
      <div style={{ transform: `scale(${entrada * pulso}) rotate(-2deg)`, background: '#E0201B', color: 'white', fontFamily: 'Anton, Impact, sans-serif', fontSize: 50, padding: '14px 30px', border: '6px solid white', boxShadow: '10px 10px 0 black', textAlign: 'center', lineHeight: 1.05 }}>
        COMENTA "{String(palavra).toUpperCase()}"
        <div style={{ fontSize: 30, letterSpacing: 1 }}>que eu te mando na DM ▼</div>
      </div>
    </div>
  );
};

// Gameplay de fundo em tela cheia, rodando contínua por baixo de todas as falas.
// tratamento: 'normal', 'escuro' (mais apagado, o texto salta), 'tint' (puxado pro vermelho) ou
// 'zoom' (aproxima devagar o vídeo inteiro). No layout 'split' o jogo fica só na metade de baixo.
const Fundo = ({ fundo, tratamento = 'normal', split = false }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const frame = useCurrentFrame();
  const escala = tratamento === 'zoom' ? 1 + 0.12 * (frame / durationInFrames) : 1;
  const filtro = tratamento === 'escuro' ? 'brightness(0.6) saturate(0.9)' : tratamento === 'tint' ? 'saturate(1.3) contrast(1.1)' : 'none';
  return (
    <AbsoluteFill style={{ backgroundColor: split ? '#111' : 'black' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: split ? 1000 : 0, bottom: 0, overflow: 'hidden' }}>
        <OffthreadVideo src={staticFile(fundo.src)} startFrom={Math.round(fundo.inicio * fps)} muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${escala})`, filter: filtro }} />
      </div>
      <AbsoluteFill style={{ backgroundColor: tratamento === 'tint' ? 'rgba(180,20,20,0.26)' : 'rgba(0,0,0,0.12)' }} />
    </AbsoluteFill>
  );
};

// Barra de progresso fininha no topo (segura o olho até o fim).
// Estilo editorial: fundo liso escuro (sem gameplay), com um brilho que respira.
// textura: 'liso' (só o degradê) ou 'grade' (papel quadriculado de caderno por cima)
const FundoLiso = ({ textura = 'liso' }) => {
  const frame = useCurrentFrame();
  const T = useTema();
  const x = 50 + Math.sin(frame / 90) * 10;
  const linha = T.claro ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)';
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${x}% 30%, ${T.fundo[0]} 0%, ${T.fundo[1]} 45%, ${T.fundo[2]} 100%)` }}>
      {textura === 'grade' ? <AbsoluteFill style={{ backgroundImage: `linear-gradient(${linha} 2px, transparent 2px), linear-gradient(90deg, ${linha} 2px, transparent 2px)`, backgroundSize: '60px 60px', backgroundPosition: `0 ${frame * 0.4}px` }} /> : null}
    </AbsoluteFill>
  );
};

// Mascote: a cara do devputo em pixel (capuz, óculos escuros, dentes), quica e "fala" junto com a voz.
const PIXEL_DEV = [
  '......HHHHHH......',
  '....HHhhhhhhHH....',
  '...HhhCCcCCcCChH..',
  '..HhCCcCCCCcCCChH.',
  '..HCCcCCcCCcCCcCH.',
  '.HCCcCScCCSScCcCCH',
  '.HCcCSSSSSSSSSCcCH',
  'FHCcBBBSSSSBBBcCHF',
  'FHCCOOOOSSOOOOCCHF',
  'FfCcOoOOSSOoOOcCfF',
  'FHCCSOOSssSOOSCcHF',
  '.HcCSSSSsSSSSSCcH.',
  '.HCcSSMDDDDMSSCCH.',
  '.HCCSSMDsDsMSScCH.',
  '.HcCCSSMMMMSSCCcH.',
  '..HCcHSSSSSSHcCH..',
  '..HHCcHHHHHHcCHH..',
  '.hHHHCHHHHHHCHHHh.',
];
// H capuz, h capuz claro, C/c cabelo, B sobrancelha, S/s pele e sombra, O óculos, o reflexo,
// D dentes, M boca, F/f fone de ouvido
const COR_PIXEL = { H: '#1c1c22', h: '#34343f', C: '#3a281d', c: '#5a3f2c', B: '#2a1b12', S: '#efd8c6', s: '#d6b49a', O: '#0a0a0c', o: '#9fb2d8', D: '#f4f1ea', M: '#3a1010', F: '#b9bbc4', f: '#5a5b63' };
export const Mascote = ({ topo, falando, x = 540 }) => {
  const frame = useCurrentFrame();
  const pulo = Math.abs(Math.sin(frame / (falando ? 4 : 14))) * (falando ? 12 : 4);
  const inclina = Math.sin(frame / 11) * 3;
  // boca: falando, os dentes abrem (vira boca escura) em sílabas
  const aberta = falando && Math.sin(frame / 2.2) > 0.1;
  // de vez em quando o reflexo do óculos passa
  const brilho = (frame % 90) < 6;
  const P = 12;
  const L = PIXEL_DEV[0].length;
  return (
    <div style={{ position: 'absolute', top: topo - pulo - 30, left: x - (L * P) / 2, width: L * P, height: PIXEL_DEV.length * P,
      transform: `rotate(${inclina}deg)`, filter: 'drop-shadow(0 12px 0 rgba(0,0,0,0.35))' }}>
      {PIXEL_DEV.map((linha, y) => linha.split('').map((c, x) => {
        if (c === '.') return null;
        let cor = COR_PIXEL[c];
        if (aberta && y === 13 && (c === 's' || c === 'D')) cor = COR_PIXEL.M;
        if (brilho && c === 'O' && (x + y) % 5 === 0) cor = COR_PIXEL.o;
        return <div key={`${x}-${y}`} style={{ position: 'absolute', left: x * P, top: y * P, width: P + 0.5, height: P + 0.5, background: cor }} />;
      }))}
    </div>
  );
};

// O Claude em pixel (o nosso polvinho laranja): entra nas demos de ferramenta, do lado do dev.
const PIXEL_CLAUDE = [
  '....LLLLLL....',
  '..LLOOOOOOLL..',
  '.LOOOOOOOOOOL.',
  '.OOWWOOOOWWOO.',
  'OOWWKOOOOWWKOO',
  'OOWWKOOOOWWKOO',
  'OOPPOOOOOOPPOO',
  'OOOOOOMMOOOOOO',
  'OOOOOOOOOOOOOO',
  'dOOOOOOOOOOOOd',
  'dO.Od.dO.Od.dO',
  'd..d..d..d..d.',
];
const COR_CLAUDE = { O: '#f08a3c', L: '#ffb070', d: '#c86a26', W: '#ffffff', K: '#1b1b1f', P: '#ff7a6a', M: '#5a2208' };
export const MascoteClaude = ({ topo, x, entraEm = 0, falando }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = spring({ frame: frame - entraEm, fps, config: { damping: 11, stiffness: 160 } });
  const flutua = Math.sin(frame / 9) * 8;
  const P = 13;
  const L = PIXEL_CLAUDE[0].length;
  return (
    <div style={{ position: 'absolute', top: topo + flutua - 10, left: x - (L * P) / 2 + (1 - e) * 500, opacity: e, transform: `rotate(${(1 - e) * 25}deg)`, filter: 'drop-shadow(0 12px 0 rgba(0,0,0,0.35))' }}>
      {PIXEL_CLAUDE.map((linha, y) => linha.split('').map((c, xx) => {
        if (c === '.') return null;
        let cor = COR_CLAUDE[c];
        if (c === 'M' && falando && Math.sin(frame / 2.4) > 0) cor = '#2a0c02';
        // tentáculos balançam
        const dx = y >= 10 ? Math.round(Math.sin(frame / 5 + xx) * 2) : 0;
        return <div key={`${xx}-${y}`} style={{ position: 'absolute', left: xx * P + dx, top: y * P, width: P + 0.5, height: P + 0.5, background: cor }} />;
      }))}
      {e > 0.9 && frame - entraEm < fps * 1.2 ? <div style={{ position: 'absolute', left: -30, top: -50, fontSize: 60, opacity: 1 - (frame - entraEm) / (fps * 1.2) }}>✨</div> : null}
    </div>
  );
};

// Título grande no topo nos primeiros segundos (palavra-chave em laranja).
const TituloTopo = ({ texto }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = useTema();
  if (!texto || frame > 2.8 * fps) return null;
  const e = spring({ frame, fps, config: { damping: 14 } });
  const palavras = String(texto).split(' ');
  const destaque = palavras.reduce((a, b) => (b.length > a.length ? b : a), '');
  return (
    <div style={{ position: 'absolute', top: 70, width: '100%', textAlign: 'center', padding: '0 60px', boxSizing: 'border-box',
      opacity: frame > 2.4 * fps ? Math.max(0, 1 - (frame - 2.4 * fps) / (0.4 * fps)) : e, transform: `translateY(${(1 - e) * -30}px)` }}>
      {palavras.map((p, i) => <span key={i} style={{ fontFamily: 'Anton, Impact, sans-serif', fontSize: 84, color: p === destaque ? T.destaque : T.claro ? T.tinta : 'white', textTransform: 'uppercase' }}>{p} </span>)}
    </div>
  );
};

const BarraProgresso = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return <div style={{ position: 'absolute', top: 0, left: 0, height: 14, width: `${(frame / durationInFrames) * 100}%`, background: '#FFD93B', boxShadow: '0 3px 0 black' }} />;
};

// Com gameplay de fundo, cada cena vira um "insert": um cartão que entra por cima do jogo
// com um soco de escala e fica levemente torto. A legenda fica logo abaixo do cartão.
const LARGURA_INSERT = 940;
// entrada: 'soco' (escala), 'desliza' (vem de um lado, alternando), 'giro' (gira entrando) ou 'zoom' (vem grande).
// moldura: 'papel' (borda clara + sombra dura), 'arredondada' (cantos redondos + brilho) ou 'sem' (sem borda).
const Insert = ({ indice, tipo, children, entradaEstilo = 'soco', moldura = 'papel', split = false, editorial = false }) => {
  const frame = useCurrentFrame();
  const T = useTema();
  const { fps } = useVideoConfig();
  const entrada = spring({ frame, fps, config: { damping: 13, stiffness: 240 } });
  const giro = (random(`giro${indice}`) - 0.5) * 5;
  const altura = split ? 820 : tipo === 'expressao' ? LARGURA_INSERT : 840;
  const lado = indice % 2 ? 1 : -1;
  const transformacao = {
    soco: `scale(${0.55 + 0.45 * entrada}) rotate(${giro * entrada}deg)`,
    desliza: `translateX(${(1 - entrada) * 1100 * lado}px) rotate(${giro * entrada}deg)`,
    giro: `scale(${0.3 + 0.7 * entrada}) rotate(${(1 - entrada) * 25 * lado + giro * entrada}deg)`,
    zoom: `scale(${1.6 - 0.6 * entrada}) rotate(${giro * entrada}deg)`,
    pop: `translateY(${(1 - entrada) * 60}px) scale(${0.72 * (0.9 + 0.1 * entrada)}) rotate(${giro * 0.4 * entrada}deg)`,
  }[entradaEstilo] ?? `scale(${0.55 + 0.45 * entrada})`;
  const bordas = {
    papel: { border: '10px solid #f2f0ea', boxShadow: '18px 18px 0 rgba(0,0,0,0.85)' },
    arredondada: { border: '6px solid rgba(255,255,255,0.9)', borderRadius: 38, boxShadow: '0 0 60px rgba(255,217,59,0.35), 0 20px 40px rgba(0,0,0,0.6)' },
    sem: { boxShadow: '0 24px 50px rgba(0,0,0,0.7)' },
    creme: { border: `16px solid ${T.cartao}`, borderRadius: 34, boxShadow: '0 30px 60px rgba(0,0,0,0.45)', background: T.cartao },
  }[moldura] ?? {};
  return (
    <AbsoluteFill style={{ alignItems: 'center' }}>
      <div
        style={{
          position: 'absolute',
          top: split ? 90 : entradaEstilo === 'pop' || editorial ? 200 + (LARGURA_INSERT - altura) / 2 : 150 + (LARGURA_INSERT - altura) / 2,
          width: LARGURA_INSERT,
          height: altura,
          overflow: 'hidden',
          ...bordas,
          transform: editorial && entradaEstilo !== 'pop' ? `${transformacao} scale(0.74)` : transformacao,
          opacity: Math.min(1, entrada * 2),
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

// Efeitos sonoros automáticos: impacto no corte de reação, soco em cada palavra em CAPS,
// teclado no código, glitch no surto. O roteiro pode pedir um a mais com "sfx" na fala.
const SFX = ['impacto', 'soco', 'whoosh', 'glitch', 'erro', 'teclado', 'vinil', 'riser'];
function efeitosDaFala(fala) {
  const lista = [];
  const tipo = fala.cena?.tipo;
  const brava = ['puto', 'surtando'].includes(fala.emocao);
  if (tipo === 'expressao') lista.push({ t: 0, som: brava ? 'impacto' : 'whoosh', volume: brava ? 0.55 : 0.35 });
  else if (tipo === 'codigo') {
    lista.push({ t: 0, som: 'teclado', volume: 0.35 });
    if ((fala.cena.linhas ?? []).some((l) => l.tipo === '-')) lista.push({ t: 0.25, som: 'erro', volume: 0.3 });
  } else lista.push({ t: 0, som: 'whoosh', volume: 0.3 });
  if (fala.emocao === 'surtando') lista.push({ t: 0.05, som: 'glitch', volume: 0.35 });
  for (const p of fala.palavras.filter((x) => x.caps && !x.bip).slice(0, 3)) lista.push({ t: p.ini, som: 'soco', volume: 0.5 });
  if (SFX.includes(fala.sfx)) lista.push({ t: 0, som: fala.sfx, volume: 0.5 });
  return lista;
}

const Fala = ({ fala, sobreposto, indice, estilo = {} }) => {
  const split = estilo.layout === 'split';
  const { fps } = useVideoConfig();
  const bips = fala.palavras.filter((p) => p.bip);
  const batidas = fala.palavras.filter((p) => p.caps || p.bip).map((p) => p.ini);

  // Silencia a voz durante os palavrões; o bip toca por cima.
  const volume = (frame) => {
    const t = frame / fps;
    return bips.some((p) => t >= p.ini - 0.02 && t <= p.fim + 0.02) ? 0 : 1;
  };

  return (
    <AbsoluteFill>
      {sobreposto ? (
        // A tela "texto" não tem cartão: só o jogo e a legenda.
        fala.cena.tipo === 'texto' ? null : (
          <Tremida ativa={fala.tremida}>
            <Insert indice={indice} tipo={fala.cena.tipo} entradaEstilo={estilo.entrada} moldura={estilo.moldura} split={split} editorial={estilo.fundo === 'liso'}>
              <Cena cena={fala.cena} compacto batidas={batidas} />
              {fala.cena.tipo === 'expressao' ? <Flash /> : null}
            </Insert>
          </Tremida>
        )
      ) : (
        <AbsoluteFill>
          <Tremida ativa={fala.tremida}>
            <Cena cena={fala.cena} batidas={batidas} />
          </Tremida>
          {fala.cena.tipo === 'expressao' ? <Flash /> : null}
        </AbsoluteFill>
      )}
      {estilo.mascote && !fala.cena?.demo_dupla ? <Mascote topo={1120} falando /> : null}
      {estilo.mascote && fala.cena?.demo_dupla ? (
        <>
          <Mascote topo={1120} x={400} falando={false} />
          <MascoteClaude topo={1130} x={690} entraEm={fala.cena.demo_entrada ? 0 : -999} falando />
        </>
      ) : null}
      <Legenda palavras={fala.palavras} topo={estilo.legenda === 'pill' ? 1340 : estilo.fundo === 'liso' ? 920 : split ? 760 : sobreposto ? 720 : 520} estilo={estilo.legenda} />
      <Audio src={staticFile(fala.audio)} volume={volume} />
      {efeitosDaFala(fala).map((e, i) => (
        <Sequence key={`sfx${i}`} from={Math.round(e.t * fps)} durationInFrames={Math.round(1.5 * fps)}>
          <Audio src={staticFile(`sons/${e.som}.wav`)} volume={e.volume} />
        </Sequence>
      ))}
      {bips.map((p, i) => (
        <Sequence key={i} from={Math.round(p.ini * fps)} durationInFrames={Math.max(3, Math.round((p.fim - p.ini) * fps) + 1)}>
          <Audio src={staticFile('sons/bip.wav')} volume={0.55} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

export const Diario = ({ video }) => {
  const { fps } = useVideoConfig();
  if (!video) return <AbsoluteFill style={{ backgroundColor: 'black' }} />;
  const { itens } = calcularLinhaDoTempo(video.falas, fps);
  const estilo = video.estilo ?? {};
  // a direção de arte escolhe o visual da conversa do vídeo inteiro (o roteiro ainda pode pedir outro)
  let jaEntrou = false;
  const falasDemo = video.falas.map((f) => {
    if (f.cena?.tipo !== 'demo') return f;
    const entrada = !jaEntrou;
    jaEntrou = true;
    return { ...f, cena: { ...f.cena, demo_dupla: true, demo_entrada: entrada } };
  });
  const falas = falasDemo.map((f) => (estilo.conversa && (f.cena?.tipo === 'conversa' || f.cena?.modelo === 'chat') && !f.cena.visual ? { ...f, cena: { ...f.cena, visual: estilo.conversa } } : f));

  return (
    <TemaContext.Provider value={paleta(estilo.paleta)}>
    <AbsoluteFill style={{ backgroundColor: 'black' }}>
      {video.trilha ? (
        <Audio
          src={staticFile(video.trilha.arquivo)}
          loop
          volume={(f) => {
            const base = video.trilha.volume ?? 0.13;
            const falando = itens.some((it) => f >= it.inicio && f < it.inicio + it.duracao);
            return falando ? base : base * 2.2;
          }}
        />
      ) : null}
      {estilo.fundo === 'liso' ? <FundoLiso textura={estilo.textura} /> : video.fundo ? <Fundo fundo={video.fundo} tratamento={estilo.fundo} split={estilo.layout === 'split'} /> : null}
      {falas.map((fala, i) => (
        <Sequence key={i} from={itens[i].inicio} durationInFrames={itens[i].duracao}>
          <Fala fala={fala} sobreposto={Boolean(video.fundo) || estilo.fundo === 'liso'} indice={i} estilo={estilo} />
        </Sequence>
      ))}
      {estilo.barra ? <BarraProgresso /> : null}
      {estilo.titulo ? <TituloTopo texto={video.titulo_topo} /> : null}
      <Granulado />
      {video.marca ? <MarcaDagua texto={video.marca} /> : null}
      {video.funil?.palavra ? <SeloFunil palavra={video.funil.palavra} /> : null}
    </AbsoluteFill>
    </TemaContext.Provider>
  );
};
