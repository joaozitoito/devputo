import React from 'react';
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont as fontePixel } from '@remotion/google-fonts/PressStart2P';
import { loadFont as fonteTerminal } from '@remotion/google-fonts/VT323';

// Cenas 8-bit feitas em código: representam a situação sem gerar imagem nenhuma.
// Só preto, branco e vermelho, animação "picotada" de 15 fps, igual joguinho antigo.

const { fontFamily: PIXEL } = fontePixel('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] });
const { fontFamily: TERMINAL } = fonteTerminal('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] });
const VERMELHO = '#E0201B';
const BRANCO = '#f2f0ea';
const FUNDO = '#0b0b0b';

// ---------- sprites (# branco, r vermelho, k preto, . vazio) ----------
const SPRITES = {
  bug: [
    '..#......#..',
    '...#....#...',
    '....####....',
    '...######...',
    '.#.#r##r#.#.',
    '..########..',
    '.#.######.#.',
    '..########..',
    '.#.######.#.',
    '...######...',
    '..#..##..#..',
    '.#........#.',
  ],
  caveira: [
    '..########..',
    '.##########.',
    '############',
    '##kk####kk##',
    '##kk####kk##',
    '############',
    '.#####k####.',
    '..########..',
    '...#.##.#...',
    '...######...',
  ],
  coracao: [
    '.rr...rr.',
    'rrrr.rrrr',
    'rrrrrrrrr',
    'rrrrrrrrr',
    '.rrrrrrr.',
    '..rrrrr..',
    '...rrr...',
    '....r....',
  ],
  ovo: [
    '...##...',
    '..####..',
    '.######.',
    '.######.',
    '########',
    '########',
    '.######.',
    '..####..',
  ],
  fogo: [
    '....r.....',
    '...rr..r..',
    '..rrr.rr..',
    '..rrrrrr..',
    '.rr##rrrr.',
    '.r####rrr.',
    '.r######r.',
    '.r######r.',
    '..######..',
    '...####...',
  ],
  alerta: [
    '.....#.....',
    '....###....',
    '....#r#....',
    '...##r##...',
    '...##r##...',
    '..###r###..',
    '..#######..',
    '.####r####.',
    '###########',
  ],
  moeda: [
    '..######..',
    '.##kkkk##.',
    '##k####k##',
    '##k#######',
    '##kkkkk###',
    '#######k##',
    '##k####k##',
    '.##kkkk##.',
    '..######..',
  ],
};
const CORES = { '#': BRANCO, r: VERMELHO, k: FUNDO };

export const Sprite = ({ nome = 'bug', px = 12, style }) => {
  const grade = SPRITES[nome] ?? SPRITES.bug;
  const w = Math.max(...grade.map((l) => l.length));
  return (
    <svg width={w * px} height={grade.length * px} shapeRendering="crispEdges" style={style}>
      {grade.flatMap((linha, y) => [...linha].map((c, x) => (CORES[c] ? <rect key={`${x}-${y}`} x={x * px} y={y * px} width={px} height={px} fill={CORES[c]} /> : null)))}
    </svg>
  );
};

// ---------- utilidades ----------
const usePasso = () => Math.floor(useCurrentFrame() / 2) * 2; // anima a 15 fps
const tremor = (frame, forca) => ({ x: (random(`px${frame}`) - 0.5) * forca, y: (random(`py${frame}`) - 0.5) * forca });
const numero = (n) => Math.round(n).toLocaleString('pt-BR');
const caixa = { border: `8px solid ${BRANCO}`, boxShadow: `12px 12px 0 ${VERMELHO}` };

const Rotulo = ({ children, cor = BRANCO, tamanho = 42 }) => (
  <div style={{ fontFamily: PIXEL, fontSize: tamanho, color: cor, textAlign: 'center', lineHeight: 1.5, textTransform: 'uppercase' }}>{children}</div>
);

// ---------- modelos ----------
const Contador = ({ rotulo, de = 0, ate = 100, prefixo = '', sufixo = '', icone }) => {
  const f = usePasso();
  const { durationInFrames } = useVideoConfig();
  const fim = Math.max(10, Math.round(durationInFrames * 0.6));
  const v = interpolate(f, [4, fim], [Number(de), Number(ate)], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const chegou = f >= fim;
  const t = chegou ? tremor(f, 18) : { x: 0, y: 0 };
  return (
    <>
      {icone ? <Sprite nome={icone} px={10} style={{ marginBottom: 30 }} /> : null}
      <div style={{ fontFamily: PIXEL, fontSize: String(numero(ate)).length > 7 ? 92 : 120, color: chegou ? VERMELHO : BRANCO, transform: `translate(${t.x}px, ${t.y}px)`, whiteSpace: 'nowrap' }}>
        {prefixo}{numero(v)}{sufixo}
      </div>
      {rotulo ? <div style={{ marginTop: 34 }}><Rotulo>{rotulo}</Rotulo></div> : null}
    </>
  );
};

const Barra = ({ rotulo = 'vida do dev', de = 100, ate = 5, icone = 'coracao' }) => {
  const f = usePasso();
  const { durationInFrames } = useVideoConfig();
  const fim = Math.max(10, Math.round(durationInFrames * 0.65));
  const v = interpolate(f, [4, fim], [Number(de), Number(ate)], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const blocos = 10;
  const cheios = Math.ceil((v / 100) * blocos);
  const baixo = v < 30;
  const pisca = baixo && Math.floor(f / 6) % 2 === 0;
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginBottom: 30 }}>
        <Sprite nome={icone} px={9} style={{ opacity: pisca ? 0.3 : 1 }} />
        <Rotulo>{rotulo}</Rotulo>
      </div>
      <div style={{ ...caixa, display: 'flex', gap: 8, padding: 12 }}>
        {Array.from({ length: blocos }, (_, i) => (
          <div key={i} style={{ width: 64, height: 90, background: i < cheios ? (baixo ? VERMELHO : BRANCO) : '#222' }} />
        ))}
      </div>
      <div style={{ marginTop: 26 }}><Rotulo cor={baixo ? VERMELHO : BRANCO} tamanho={44}>{Math.round(v)}%</Rotulo></div>
    </>
  );
};

const Janela = ({ titulo = 'erro', mensagem = 'deu ruim', botoes = ['OK'], repetir = 1, icone = 'alerta' }) => {
  const f = usePasso();
  const n = Math.max(1, Math.min(6, Number(repetir) || 1));
  return (
    <div style={{ position: 'relative', width: 840, height: 560 }}>
      {Array.from({ length: n }, (_, i) => {
        const aparece = f >= i * 6;
        if (!aparece) return null;
        const desloc = (i - (n - 1) / 2) * 34;
        const pop = f - i * 6 < 4 ? 1.08 : 1;
        return (
          <div key={i} style={{ position: 'absolute', left: 0, top: 0, width: 840, transform: `translate(${desloc}px, ${desloc}px) scale(${pop})`, background: BRANCO, border: `8px solid ${FUNDO}`, outline: `6px solid ${BRANCO}`, boxShadow: `14px 14px 0 ${VERMELHO}` }}>
            <div style={{ background: FUNDO, color: BRANCO, fontFamily: PIXEL, fontSize: 34, padding: '16px 20px', display: 'flex', justifyContent: 'space-between' }}>
              <span>{titulo}</span>
              <span style={{ background: VERMELHO, color: BRANCO, padding: '0 10px' }}>X</span>
            </div>
            <div style={{ display: 'flex', gap: 28, alignItems: 'center', padding: '30px 30px 10px' }}>
              <div style={{ filter: 'invert(1)' }}><Sprite nome={icone} px={8} /></div>
              <div style={{ fontFamily: TERMINAL, fontSize: 76, color: FUNDO, lineHeight: 1 }}>{mensagem}</div>
            </div>
            <div style={{ display: 'flex', gap: 20, justifyContent: 'flex-end', padding: '16px 30px 28px' }}>
              {botoes.slice(0, 3).map((b, k) => (
                <div key={k} style={{ fontFamily: PIXEL, fontSize: 30, padding: '16px 24px', border: `5px solid ${FUNDO}`, background: k === 0 && Math.floor(f / 8) % 2 ? FUNDO : BRANCO, color: k === 0 && Math.floor(f / 8) % 2 ? BRANCO : FUNDO }}>{b}</div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const Chat = ({ mensagens = [] }) => {
  const f = usePasso();
  const { durationInFrames } = useVideoConfig();
  const lista = mensagens.slice(0, 4);
  const passo = Math.max(6, Math.round((durationInFrames * 0.6) / Math.max(lista.length, 1)));
  return (
    <div style={{ width: 880, display: 'flex', flexDirection: 'column', gap: 30 }}>
      {lista.map((m, i) => {
        if (f < i * passo) return null;
        const eu = (m.de ?? '').toLowerCase() === 'eu';
        return (
          <div key={i} style={{ alignSelf: eu ? 'flex-end' : 'flex-start', maxWidth: 760 }}>
            {!eu && m.de ? <div style={{ fontFamily: PIXEL, fontSize: 30, color: VERMELHO, marginBottom: 10 }}>{m.de}</div> : null}
            <div style={{ fontFamily: TERMINAL, fontSize: 80, lineHeight: 1, padding: '18px 26px', background: eu ? BRANCO : FUNDO, color: eu ? FUNDO : BRANCO, border: `6px solid ${BRANCO}`, boxShadow: `8px 8px 0 ${eu ? VERMELHO : '#444'}` }}>
              {m.texto}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const Relogio = ({ de = '17:58', ate = '03:12', rotulo }) => {
  const f = usePasso();
  const { durationInFrames } = useVideoConfig();
  const paraMin = (s) => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  let a = paraMin(de); let b = paraMin(ate);
  if (b < a) b += 24 * 60;
  const fim = Math.max(10, Math.round(durationInFrames * 0.7));
  const agora = Math.round(interpolate(f, [2, fim], [a, b], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.quad) })) % (24 * 60);
  const hh = String(Math.floor(agora / 60)).padStart(2, '0');
  const mm = String(agora % 60).padStart(2, '0');
  const doisPontos = Math.floor(f / 8) % 2 === 0;
  return (
    <>
      <div style={{ ...caixa, padding: '40px 50px', fontFamily: PIXEL, fontSize: 150, color: f >= fim ? VERMELHO : BRANCO }}>
        {hh}<span style={{ opacity: doisPontos ? 1 : 0.15 }}>:</span>{mm}
      </div>
      {rotulo ? <div style={{ marginTop: 40 }}><Rotulo>{rotulo}</Rotulo></div> : null}
    </>
  );
};

const Lista = ({ titulo, itens = [], marca = 'x' }) => {
  const f = usePasso();
  const { durationInFrames } = useVideoConfig();
  const lista = itens.slice(0, 4);
  const passo = Math.max(8, Math.round((durationInFrames * 0.7) / Math.max(lista.length, 1)));
  return (
    <div style={{ width: 860 }}>
      {titulo ? <div style={{ marginBottom: 30 }}><Rotulo cor={VERMELHO}>{titulo}</Rotulo></div> : null}
      {lista.map((item, i) => {
        const ini = i * passo;
        if (f < ini) return null;
        const carimbo = f >= ini + 6;
        const ok = marca === 'v';
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 26, marginBottom: 22 }}>
            <div style={{ width: 84, height: 84, flexShrink: 0, border: `6px solid ${BRANCO}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: PIXEL, fontSize: 50, color: ok ? BRANCO : VERMELHO, transform: carimbo && f < ini + 10 ? 'scale(1.3)' : 'none' }}>
              {carimbo ? (ok ? '✓' : 'X') : ''}
            </div>
            <div style={{ fontFamily: TERMINAL, fontSize: 84, color: BRANCO, textDecoration: carimbo && !ok ? `line-through ${VERMELHO} 6px` : 'none' }}>{item}</div>
          </div>
        );
      })}
    </div>
  );
};

const Fim = ({ texto = 'GAME OVER', subtitulo, icone }) => {
  const f = usePasso();
  const bom = /level|vit|win|passou/i.test(texto);
  const visivel = f < 6 || Math.floor(f / 6) % 2 === 0;
  const t = f < 10 ? tremor(f, 24) : { x: 0, y: 0 };
  return (
    <>
      <Sprite nome={icone ?? (bom ? 'moeda' : 'caveira')} px={14} style={{ marginBottom: 40 }} />
      <div style={{ fontFamily: PIXEL, fontSize: texto.length > 10 ? 78 : 104, color: bom ? BRANCO : VERMELHO, opacity: visivel ? 1 : 0.2, transform: `translate(${t.x}px, ${t.y}px)`, textAlign: 'center', lineHeight: 1.3 }}>{texto}</div>
      {subtitulo ? <div style={{ marginTop: 40 }}><Rotulo tamanho={36}>{subtitulo}</Rotulo></div> : null}
    </>
  );
};

const SpriteSolto = ({ icone = 'bug', texto }) => {
  const f = usePasso();
  const pulo = Math.abs(Math.sin(f / 5)) * -50;
  return (
    <>
      <div style={{ transform: `translateY(${pulo}px)` }}><Sprite nome={icone} px={22} /></div>
      {texto ? <div style={{ marginTop: 50 }}><Rotulo tamanho={48}>{texto}</Rotulo></div> : null}
    </>
  );
};

const MODELOS = { contador: Contador, barra: Barra, janela: Janela, chat: Chat, relogio: Relogio, lista: Lista, fim: Fim, sprite: SpriteSolto };
export const MODELOS_PIXEL = Object.keys(MODELOS);

// Área segura: no cartão (compacto) usa o cartão todo; em tela cheia fica acima da legenda.
export const Pixel = ({ cena, compacto }) => {
  const Modelo = MODELOS[cena.modelo] ?? Fim;
  const { modelo, tipo, ...props } = cena;
  return (
    <AbsoluteFill style={{ backgroundColor: FUNDO }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: compacto ? 30 : 170, height: compacto ? 780 : 960, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <Modelo {...props} />
      </div>
      <AbsoluteFill style={{ pointerEvents: 'none', background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.28) 0 3px, transparent 3px 6px)' }} />
    </AbsoluteFill>
  );
};
