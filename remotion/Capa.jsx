import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Anton';
import { paleta } from './Tema.jsx';
import { Mascote, MascoteClaude } from './Diario.jsx';
import { CenaObjeto3D, OBJETO_3D } from './tres/Objetos3D.jsx';

// CAPA v3: feita pra PARAR O DEDO no feed. Regras que viralizam:
//  - rosto GIGANTE com emoção extrema (o desenho do devputo em cima de cor chapada: o branco vira a cor,
//    a linha preta fica: parece pôster);
//  - no máximo 2 a 4 palavras grandes (o resto vira linha pequena em cima);
//  - um elemento que aponta (seta, círculo vermelho) e um número/contraste quando tiver;
//  - contraste extremo: amarelo/vermelho/rosa chapado + branco com contorno preto grosso.
// Layouts: "choque" (rosto + palavra), "numero" (número gigante), "versus" (X contra Y), "repo" (ferramenta).
// Tudo que importa fica entre 240 e 1680 px (o recorte do grid).
const { fontFamily: ANTON } = loadFont('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] });

// cores de "pôster" por paleta: fundo chapado bem saturado + cor do texto de destaque
const POSTER = {
  noite: { chapado: '#ff7a1a', segunda: '#ffd23f' },
  terminal: { chapado: '#22e07a', segunda: '#fff23f' },
  madrugada: { chapado: '#ffd21a', segunda: '#ff3b3b' },
  surto: { chapado: '#ff2a2a', segunda: '#ffe23f' },
  kraft: { chapado: '#ffe23f', segunda: '#ff2a2a' },
  neon: { chapado: '#ff3fd2', segunda: '#3ff2ff' },
};

const contorno = (px, cor = '#000') => ({ WebkitTextStroke: `${px}px ${cor}`, paintOrder: 'stroke fill' });

// separa o texto: palavra(s) de destaque viram o "grito"; o resto vira a linha de cima
function dividirTexto(capa) {
  const palavras = String(capa.texto ?? '').split(/\s+/).filter(Boolean);
  const limpa = (p) => p.replace(/[^\p{L}\p{N}*%$]/gu, '').toLowerCase();
  const marcadas = (capa.destaque ?? []).map((d) => limpa(d));
  let grito = palavras.filter((p) => marcadas.includes(limpa(p)));
  if (!grito.length) grito = palavras.length <= 3 ? palavras : palavras.slice(-2);
  const resto = palavras.filter((p) => !grito.includes(p));
  return { cima: resto.join(' '), grito: grito.join(' ') };
}

// o rosto em cor chapada: multiply faz o papel branco virar a cor do fundo
const Rosto = ({ src, cor, style }) => (
  <div style={{ position: 'absolute', overflow: 'hidden', background: cor, ...style }}>
    {src ? <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 22%', mixBlendMode: 'multiply', filter: 'contrast(1.35)' }} /> : null}
  </div>
);

// raios saindo do centro (fundo de "impacto")
const Raios = ({ cor, centro = '50% 40%', opacidade = 0.18 }) => (
  <AbsoluteFill style={{ background: `repeating-conic-gradient(from 0deg at ${centro}, rgba(255,255,255,${opacidade}) 0deg 7deg, transparent 7deg 18deg)`, mixBlendMode: 'overlay' }} />
);

// seta vermelha desenhada (SVG), apontando pra onde precisa
const Seta = ({ x, y, rot = 0, tam = 260, cor = '#ff1f1f' }) => (
  <svg style={{ position: 'absolute', left: x, top: y, width: tam, height: tam, transform: `rotate(${rot}deg)`, filter: 'drop-shadow(6px 8px 0 #000)' }} viewBox="0 0 100 100">
    <path d="M10 80 Q 30 30 78 22" stroke={cor} strokeWidth="11" fill="none" strokeLinecap="round" />
    <path d="M62 8 L 88 20 L 70 42" stroke={cor} strokeWidth="11" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Grito = ({ texto, cor, tam, rot = -3 }) => (
  <div style={{ fontFamily: ANTON, fontSize: tam, lineHeight: 0.95, color: cor, textTransform: 'uppercase', textAlign: 'center', transform: `rotate(${rot}deg)`, ...contorno(Math.round(tam / 7)), textShadow: `0 ${Math.round(tam / 10)}px 0 #000` }}>{texto}</div>
);
const LinhaCima = ({ texto, tam = 78 }) => (texto ? (
  <div style={{ fontFamily: ANTON, fontSize: tam, lineHeight: 1, color: 'white', textTransform: 'uppercase', textAlign: 'center', ...contorno(12) }}>{texto}</div>
) : null);
const tamGrito = (t) => (t.length <= 6 ? 300 : t.length <= 10 ? 230 : t.length <= 16 ? 170 : 130);

// 0. OBJETO (o padrão, inspirado nas capas que passaram de 300 mil no nicho): manchete em 2 linhas no topo
// (branco + amarelo), um OBJETO-HERÓI gigante no meio com brilho (o celular, o capacete, o wi-fi...),
// um selo com o número, coisas voando em volta, o mascote do devputo reagindo do lado e um rodapé curto.
const Particulas = ({ lista, cor }) => {
  const pos = [[90, 620, -18, 110], [880, 560, 22, 120], [160, 1250, 14, 100], [860, 1180, -12, 130], [70, 930, 30, 90], [930, 880, -25, 95], [700, 1380, 10, 85]];
  return pos.map(([x, y, r, t], i) => (
    <div key={i} style={{ position: 'absolute', left: x - t / 2, top: y, fontSize: t, transform: `rotate(${r}deg)`, filter: i % 3 === 0 ? 'blur(2px)' : 'drop-shadow(4px 6px 0 rgba(0,0,0,0.5))', opacity: i % 3 === 0 ? 0.6 : 1 }}>
      {lista[i % lista.length]}
    </div>
  ));
};
const Objeto = ({ capa, P, T }) => {
  const palavras = String(capa.texto ?? '').split(/\s+/).filter(Boolean);
  const limpa = (p) => p.replace(/[^\p{L}\p{N}*%$]/gu, '').toLowerCase();
  const marcadas = (capa.destaque ?? []).map(limpa);
  // linha 1 branca, linha 2 (o destaque) amarela; sem destaque marcado, quebra no meio
  let l1 = palavras, l2 = [];
  if (marcadas.length) { const i = palavras.findIndex((p) => marcadas.includes(limpa(p))); if (i > 0) { l1 = palavras.slice(0, i); l2 = palavras.slice(i); } else if (i === 0) { l2 = palavras.slice(0, marcadas.length); l1 = palavras.slice(marcadas.length); } }
  else { const m = Math.ceil(palavras.length / 2); l1 = palavras.slice(0, m); l2 = palavras.slice(m); }
  const tam = (txt) => (txt.length <= 10 ? 150 : txt.length <= 16 ? 124 : 100);
  const L1 = l1.join(' '), L2 = l2.join(' ');
  return (
    <>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 48%, ${T.fundo[0]} 0%, ${T.fundo[1]} 42%, ${T.fundo[2]} 100%)` }} />
      {/* halo atrás do objeto */}
      <div style={{ position: 'absolute', left: 140, top: 560, width: 800, height: 800, borderRadius: 400, background: `radial-gradient(circle, ${P.chapado}88 0%, ${P.chapado}22 45%, transparent 70%)` }} />
      <Particulas lista={capa.particulas?.length ? capa.particulas : ['💸', '⚡', '🐛', '💀']} />
      {/* objeto-herói */}
      {OBJETO_3D[capa.objeto ?? '💻'] ? (
        <div style={{ position: 'absolute', top: 470, left: -40, width: 980, height: 980, filter: 'drop-shadow(14px 24px 0 rgba(0,0,0,0.45))' }}>
          <CenaObjeto3D nome={OBJETO_3D[capa.objeto ?? '💻']} brilho={P.chapado} tamanho={980} />
        </div>
      ) : (
        <div style={{ position: 'absolute', top: 640, width: '100%', textAlign: 'center', fontSize: 470, lineHeight: 1, transform: 'rotate(-6deg)', filter: `drop-shadow(0 0 50px ${P.chapado}) drop-shadow(14px 22px 0 rgba(0,0,0,0.55))` }}>{capa.objeto}</div>
      )}
      {/* selo com o número */}
      {capa.selo ? (
        <div style={{ position: 'absolute', top: 680, left: 110, padding: '10px 30px', borderRadius: 22, background: P.segunda, color: '#111', fontFamily: ANTON, fontSize: 92, transform: 'rotate(-10deg)', boxShadow: '10px 10px 0 #000', border: '6px solid #111' }}>{capa.selo}</div>
      ) : null}
      {/* manchete */}
      <div style={{ position: 'absolute', top: 250, left: 40, right: 40, textAlign: 'center', fontFamily: ANTON, textTransform: 'uppercase', lineHeight: 1.02, filter: 'drop-shadow(0 10px 0 rgba(0,0,0,0.6))' }}>
        {L1 ? <div style={{ fontSize: tam(L1), color: 'white' }}>{L1}</div> : null}
        {L2 ? <div style={{ fontSize: tam(L2), color: P.segunda }}>{L2}</div> : null}
      </div>
      {/* mascote reagindo */}
      <div style={{ position: 'absolute', top: 0, left: 0, transform: 'scale(1.35)', transformOrigin: '830px 1270px' }}><Mascote topo={1210} x={830} falando={false} /></div>
      {capa.rodape ? (
        <div style={{ position: 'absolute', top: 1500, width: '100%', textAlign: 'center', fontFamily: ANTON, fontSize: 70, color: 'white', textTransform: 'uppercase', ...contorno(10) }}>
          {capa.rodape.split(' ').map((w, i, a) => <span key={i} style={{ color: i === a.length - 1 ? P.segunda : 'white' }}>{w} </span>)}
        </div>
      ) : null}
    </>
  );
};

// 1. CHOQUE: rosto enorme em cor chapada, palavra gritando embaixo, seta e emoji
const Choque = ({ capa, P }) => {
  const { cima, grito } = dividirTexto(capa);
  return (
    <>
      <Rosto src={capa.imagem} cor={P.chapado} style={{ top: 0, left: 0, width: 1080, height: 1250 }} />
      <Raios cor={P.chapado} />
      <AbsoluteFill style={{ background: 'linear-gradient(transparent 52%, rgba(0,0,0,0.92) 72%, #000 100%)' }} />
      <div style={{ position: 'absolute', top: 1010, left: 30, right: 30 }}><LinhaCima texto={cima} /></div>
      <div style={{ position: 'absolute', top: cima ? 1110 : 1060, left: 20, right: 20 }}><Grito texto={grito} cor={P.segunda} tam={tamGrito(grito)} /></div>
      <div style={{ position: 'absolute', top: 290, right: 70, fontSize: 190, transform: 'rotate(12deg)', filter: 'drop-shadow(8px 10px 0 #000)' }}>{capa.emoji ?? '🤬'}</div>
      <Seta x={70} y={760} rot={-20} />
    </>
  );
};

// 2. NÚMERO: o número é a piada (gigante, com brilho), o rosto espiando de baixo
const Numero = ({ capa, P }) => {
  const { cima, grito } = dividirTexto(capa);
  return (
    <>
      <AbsoluteFill style={{ background: '#0b0b0f' }} />
      <Raios cor={P.chapado} centro="50% 45%" opacidade={0.08} />
      <div style={{ position: 'absolute', top: 270, left: 40, right: 40 }}><LinhaCima texto={capa.texto} tam={84} /></div>
      <div style={{ position: 'absolute', top: 520, width: '100%', textAlign: 'center', whiteSpace: 'nowrap', fontFamily: ANTON, fontSize: String(capa.numero).length > 7 ? 200 : String(capa.numero).length > 4 ? 250 : 360, lineHeight: 1, color: P.chapado, ...contorno(22), textShadow: `0 0 80px ${P.chapado}, 0 18px 0 #000`, transform: 'rotate(-4deg)' }}>{capa.numero}</div>
      {/* círculo vermelho de "olha isso" em volta do número */}
      <div style={{ position: 'absolute', top: 430, left: 70, width: 940, height: 470, borderRadius: '50%', border: '14px solid #ff1f1f', transform: 'rotate(-6deg)', boxShadow: '6px 8px 0 #000' }} />
      <Rosto src={capa.imagem} cor={P.chapado} style={{ top: 1000, left: 180, width: 720, height: 680, borderRadius: 50, border: '16px solid white', transform: 'rotate(3deg)', boxShadow: '18px 18px 0 #000' }} />
      <div style={{ position: 'absolute', top: 960, right: 90, fontSize: 160, transform: 'rotate(14deg)', filter: 'drop-shadow(8px 10px 0 #000)' }}>{capa.emoji ?? '💀'}</div>
    </>
  );
};

// 3. VERSUS: tela dividida, X vermelho num lado e ✓ verde no outro
const Versus = ({ capa, P }) => {
  const [a, b] = capa.versus;
  const lado = (txt, cor, marca, corMarca, top) => (
    <div style={{ position: 'absolute', top, left: 0, right: 0, height: 700, background: cor, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ fontFamily: ANTON, fontSize: tamGrito(txt) * 0.8, color: 'white', textTransform: 'uppercase', ...contorno(18), transform: 'rotate(-3deg)', maxWidth: 900, textAlign: 'center', lineHeight: 1 }}>{txt}</div>
      <div style={{ position: 'absolute', right: 60, top: 40, fontSize: 200, color: corMarca, fontFamily: ANTON, ...contorno(14) }}>{marca}</div>
    </div>
  );
  return (
    <>
      <AbsoluteFill style={{ background: '#000' }} />
      {lado(a, '#3a0f12', '✗', '#ff2a2a', 240)}
      {lado(b, '#0f3a22', '✓', '#22e07a', 960)}
      <div style={{ position: 'absolute', top: 820, left: 560, width: 400, height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: ANTON, fontSize: 170, color: P.segunda, ...contorno(20), transform: 'rotate(-8deg)' }}>VS</div>
      <Rosto src={capa.imagem} cor={P.chapado} style={{ top: 790, left: 60, width: 320, height: 320, borderRadius: 160, border: '14px solid white', boxShadow: '10px 10px 0 #000' }} />
    </>
  );
};

// 4. REPO (ferramenta): card do GitHub com as estrelas circuladas + os dois mascotes reagindo
const Repo = ({ capa, P }) => {
  const { cima, grito } = dividirTexto(capa);
  return (
    <>
      <AbsoluteFill style={{ background: P.chapado }} />
      <Raios cor={P.chapado} opacidade={0.25} />
      <div style={{ position: 'absolute', top: 260, left: 30, right: 30 }}><LinhaCima texto={cima} tam={84} /></div>
      <div style={{ position: 'absolute', top: cima ? 360 : 300, left: 20, right: 20 }}><Grito texto={grito} cor="white" tam={Math.min(220, tamGrito(grito))} /></div>
      <div style={{ position: 'absolute', top: 820, left: 90, width: 900, borderRadius: 36, background: 'white', padding: '36px 44px', boxShadow: '20px 20px 0 #000', transform: 'rotate(2deg)', fontFamily: 'Helvetica, Arial, sans-serif' }}>
        <div style={{ fontSize: 40, color: '#666', fontWeight: 700 }}>github.com/</div>
        <div style={{ fontSize: 64, fontWeight: 900, color: '#111', wordBreak: 'break-all', lineHeight: 1.05 }}>{capa.repo?.nome}</div>
        <div style={{ marginTop: 18, fontFamily: ANTON, fontSize: 130, color: '#111' }}>⭐ {Number(capa.repo?.estrelas ?? 0).toLocaleString('pt-BR')}</div>
      </div>
      <div style={{ position: 'absolute', top: 1000, left: 60, width: 640, height: 240, borderRadius: '50%', border: '12px solid #ff1f1f', transform: 'rotate(-5deg)' }} />
      <Seta x={700} y={1180} rot={200} tam={230} />
      <div style={{ position: 'absolute', top: 0, left: 0 }}>
        <Mascote topo={1440} x={300} falando={false} />
        <MascoteClaude topo={1450} x={780} entraEm={-999} falando={false} />
      </div>
    </>
  );
};

export const Capa = ({ capa }) => {
  if (!capa) return <AbsoluteFill style={{ backgroundColor: 'black' }} />;
  const P = POSTER[capa.paleta] ?? POSTER.noite;
  const T = paleta(capa.paleta);
  const layout = capa.layout === 'repo' && capa.repo ? 'repo'
    : capa.layout === 'versus' && capa.versus?.length === 2 ? 'versus'
    : capa.layout === 'numero' && capa.numero ? 'numero'
    : capa.layout === 'choque' ? 'choque' : 'objeto';
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#000' }}>
      {layout === 'objeto' ? <Objeto capa={capa} P={P} T={T} /> : layout === 'repo' ? <Repo capa={capa} P={P} /> : layout === 'versus' ? <Versus capa={capa} P={P} /> : layout === 'numero' ? <Numero capa={capa} P={P} /> : <Choque capa={capa} P={P} />}
      {capa.tendencia ? (
        <div style={{ position: 'absolute', top: 250, left: 60, padding: '14px 28px', background: '#ff1f1f', color: 'white', fontFamily: ANTON, fontSize: 52, transform: 'rotate(-4deg)', boxShadow: '8px 8px 0 #000' }}>🔥 {capa.tendencia}</div>
      ) : null}
      <div style={{ position: 'absolute', top: 1700, width: '100%', textAlign: 'center', fontFamily: ANTON, fontSize: 42, letterSpacing: 2, color: 'white', opacity: 0.75, ...contorno(6) }}>@devputo</div>
    </AbsoluteFill>
  );
};
