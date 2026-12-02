// ELENCO v3 das esquetes: bonecos low poly facetados (estilo Blender), cabeção expressivo.
// O rosto é o que faz a piada funcionar: olhos que piscam e olham pra quem fala, sobrancelha
// e boca que mudam com a emoção ("raiva", "susto", "triste", "feliz", "neutro", "desconfiado").
// O devputo mantém a marca: capuz, óculos escuros, cabelo ondulado e fone no pescoço.
import React, { useMemo } from 'react';
import * as THREE from 'three';

// material facetado (flat shading) com um pouco de brilho, pra luz de recorte "desenhar" as facetas
export const Mat = ({ cor, rug = 0.72, emissivo, intensidade = 1.2 }) => (
  <meshStandardMaterial color={cor} flatShading roughness={rug} metalness={0} emissive={emissivo ?? '#000'} emissiveIntensity={emissivo ? intensidade : 0} />
);
const Bloco = ({ t, p, r, cor, s, emissivo }) => (
  <mesh position={p} rotation={r} scale={s} castShadow receiveShadow><boxGeometry args={t} /><Mat cor={cor} emissivo={emissivo} /></mesh>
);
const Bola = ({ r = 0.1, p, s, cor, det = 1, emissivo, rug }) => (
  <mesh position={p} scale={s} castShadow><icosahedronGeometry args={[r, det]} /><Mat cor={cor} emissivo={emissivo} rug={rug} /></mesh>
);
const Cil = ({ r1, r2, h, p, r, cor, seg = 7 }) => (
  <mesh position={p} rotation={r} castShadow receiveShadow><cylinderGeometry args={[r1, r2 ?? r1, h, seg]} /><Mat cor={cor} /></mesh>
);

// ---------- elenco: roupa, cabelo, pele de cada tipo ----------
const PELES = ['#e9c4a6', '#c98d64', '#8d5a3b', '#f1d3bd', '#b57a52'];
export const ELENCO_V3 = {
  dev: { pele: PELES[0], roupa: '#1d1d24', roupa2: '#2c2c36', calca: '#22262f', cabelo: '#3a2618', cabelo2: '#57391f', estilo: 'ondulado', capuz: true, oculos: true, fone: true },
  chefe: { pele: PELES[3], roupa: '#e9ecf2', roupa2: '#2f3d5c', calca: '#232838', cabelo: '#7a7a80', cabelo2: '#9a9aa0', estilo: 'calvo', gravata: '#c23b3b' },
  colega: { pele: PELES[2], roupa: '#3f8a63', roupa2: '#2f6b4c', calca: '#2b2f3c', cabelo: '#17110d', cabelo2: '#2a1f18', estilo: 'black' },
  cliente: { pele: PELES[1], roupa: '#d4563a', roupa2: '#a8402a', calca: '#3a3f55', cabelo: '#c99a52', cabelo2: '#ddb26a', estilo: 'curto', relogio: true },
  professor: { pele: PELES[3], roupa: '#7a6a48', roupa2: '#5c4f34', calca: '#3b3428', cabelo: '#dcdcdc', cabelo2: '#f0f0f0', estilo: 'calvo', bigode: '#dcdcdc', oculosGrau: true },
  estagiario: { pele: PELES[4], roupa: '#f0c23c', roupa2: '#d4a62a', calca: '#2c3550', cabelo: '#5a3a22', cabelo2: '#7a5232', estilo: 'bone', bone: '#3b6fd9' },
  mae: { pele: PELES[1], roupa: '#b0507f', roupa2: '#8c3d64', calca: '#2c2c3a', cabelo: '#3a2416', cabelo2: '#553522', estilo: 'coque' },
};

// emoção → sobrancelha (ângulo, altura), olhos (abertura), boca (largura, abertura extra, sorriso)
const ROSTO = {
  neutro: { sob: 0, sobY: 0, olho: 1, boca: [1, 0, 0] },
  raiva: { sob: 0.5, sobY: -0.03, olho: 0.8, boca: [1.1, 0.02, -1] },
  susto: { sob: -0.25, sobY: 0.06, olho: 1.35, boca: [0.7, 0.09, 0] },
  triste: { sob: -0.45, sobY: 0.02, olho: 0.85, boca: [0.8, 0, -1] },
  feliz: { sob: -0.1, sobY: 0.03, olho: 0.9, boca: [1.25, 0.03, 1] },
  desconfiado: { sob: 0.25, sobY: -0.01, olho: 0.55, boca: [0.7, 0, -0.4], assimetrico: true },
};

// ---------- cabelo ----------
function Cabelo({ e, t }) {
  const { cabelo: c1, cabelo2: c2, estilo } = e;
  if (estilo === 'ondulado') {
    // franja e mechas caindo dos lados (o devputo)
    return (
      <group>
        <mesh position={[0, 0.16, -0.03]} scale={[1.05, 0.85, 1.05]} castShadow>
          <sphereGeometry args={[0.43, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.42]} /><Mat cor={c1} />
        </mesh>
        {[-0.27, -0.16, -0.05, 0.06, 0.17, 0.28].map((x, i) => (
          <mesh key={i} position={[x, 0.3, 0.27 - Math.abs(x) * 0.35]} rotation={[Math.PI + 0.55, 0, -x * 1.6]} castShadow>
            <coneGeometry args={[0.1, 0.2, 4]} /><Mat cor={i % 2 ? c1 : c2} />
          </mesh>
        ))}
        {[[-0.37, -0.12, 0.08, -0.15], [-0.4, -0.3, -0.05, -0.08], [0.37, -0.12, 0.08, 0.15], [0.4, -0.3, -0.05, 0.08]].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} rotation={[Math.PI, 0, r + Math.sin(t * 2 + i) * 0.03]} castShadow>
            <coneGeometry args={[0.11, 0.6, 4]} /><Mat cor={i % 2 ? c1 : c2} />
          </mesh>
        ))}
      </group>
    );
  }
  if (estilo === 'calvo') {
    // calvo no topo, cabelo só dos lados e atrás
    return [-1, 1].map((l) => (
      <mesh key={l} position={[l * 0.38, 0.0, -0.08]} scale={[0.35, 0.6, 0.9]} castShadow><icosahedronGeometry args={[0.3, 1]} /><Mat cor={c1} /></mesh>
    ));
  }
  if (estilo === 'black') {
    return <mesh position={[0, 0.3, -0.1]} scale={[1.12, 0.78, 1.05]} castShadow><icosahedronGeometry args={[0.42, 1]} /><Mat cor={c1} rug={0.95} /></mesh>;
  }
  if (estilo === 'coque') {
    return (
      <group>
        <mesh position={[0, 0.16, -0.04]} scale={[1.06, 0.82, 1.06]} castShadow><sphereGeometry args={[0.43, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.42]} /><Mat cor={c1} /></mesh>
        <Bola r={0.17} p={[0, 0.46, -0.2]} cor={c2} />
      </group>
    );
  }
  if (estilo === 'bone') {
    return (
      <group>
        <mesh position={[0, 0.17, -0.02]} scale={[1.07, 0.75, 1.07]} castShadow><sphereGeometry args={[0.43, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.44]} /><Mat cor={e.bone} /></mesh>
        <Bloco t={[0.5, 0.04, 0.32]} p={[0, 0.24, 0.42]} r={[-0.15, 0, 0]} cor={e.bone} />
        <Bloco t={[0.3, 0.1, 0.1]} p={[0, -0.05, -0.36]} cor={c1} />
      </group>
    );
  }
  // curto
  return <mesh position={[0, 0.16, -0.02]} scale={[1.06, 0.8, 1.06]} castShadow><sphereGeometry args={[0.43, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.42]} /><Mat cor={c1} /></mesh>;
}

// ---------- o rosto ----------
function Rosto({ e, emocao = 'neutro', fala = 0, t = 0, olharX = 0, semente = 0 }) {
  const R = ROSTO[emocao] ?? ROSTO.neutro;
  // piscada a cada ~3,5 s (com um desencontro por personagem)
  const fase = (t + semente * 1.3) % 3.6;
  const piscando = fase < 0.11;
  const abre = (piscando ? 0.1 : 1) * R.olho;
  const [larg, abreExtra, sorriso] = R.boca;
  const bocaH = 0.035 + abreExtra + fala * 0.13;
  const pupila = Math.max(-0.035, Math.min(0.035, olharX * 0.05));
  return (
    <group>
      {/* olhos (atrás dos óculos do devputo também, pra quando eles caírem num susto) */}
      {!e.oculos && [-1, 1].map((l) => (
        <group key={l} position={[l * 0.155, 0.04, 0.34]}>
          <mesh scale={[1, abre * 1.1, 0.55]}><icosahedronGeometry args={[0.085, 1]} /><Mat cor="#f7f5f0" rug={0.3} /></mesh>
          {!piscando && (
            <group position={[pupila, -0.005, 0.04]} scale={[1, Math.min(1, abre), 1]}>
              <mesh scale={[1, 1, 0.5]}><icosahedronGeometry args={[0.045, 1]} /><Mat cor="#121216" rug={0.2} /></mesh>
              <mesh position={[0.016, 0.018, 0.022]}><icosahedronGeometry args={[0.013, 0]} /><Mat cor="#ffffff" emissivo="#ffffff" intensidade={0.6} /></mesh>
            </group>
          )}
        </group>
      ))}
      {e.oculosGrau && [-1, 1].map((l) => (
        <mesh key={l} position={[l * 0.155, 0.04, 0.38]}><torusGeometry args={[0.095, 0.014, 4, 8]} /><Mat cor="#2a2a2e" /></mesh>
      ))}
      {e.oculos && (
        <group position={[0, 0.05, 0.37]}>
          {[-1, 1].map((l) => (
            <group key={l} position={[l * 0.14, 0, 0]} rotation={[0, l * 0.16, 0]}>
              <Bloco t={[0.24, 0.13, 0.04]} cor="#0b0b0e" />
              <Bloco t={[0.08, 0.025, 0.01]} p={[-0.05, 0.035, 0.022]} cor="#9fb4dc" emissivo="#3a4c74" />
            </group>
          ))}
          <Bloco t={[0.07, 0.03, 0.03]} p={[0, 0.03, 0]} cor="#0b0b0e" />
        </group>
      )}
      {/* sobrancelhas grossas: é aqui que mora a raiva */}
      {[-1, 1].map((l) => (
        <Bloco key={l} t={[0.17, 0.045, 0.05]} p={[l * 0.155, 0.17 + R.sobY + (e.oculos ? 0.02 : 0) + (R.assimetrico && l > 0 ? 0.03 : 0), 0.35]}
          r={[0, 0, l * -R.sob * (R.assimetrico && l > 0 ? -0.6 : 1)]} cor={e.cabelo === '#dcdcdc' ? '#bdbdbd' : '#2a1a10'} />
      ))}
      {/* nariz */}
      <mesh position={[0, -0.04, 0.4]} rotation={[0.3, 0, 0]}><coneGeometry args={[0.045, 0.1, 4]} /><Mat cor={e.pele} /></mesh>
      {e.bigode && <Bloco t={[0.2, 0.05, 0.05]} p={[0, -0.12, 0.39]} cor={e.bigode} />}
      {/* boca: fecha num traço, abre quando fala; sorriso/bico entorta os cantos */}
      <group position={[0, -0.2, 0.37]}>
        <Bloco t={[0.15 * larg, bocaH, 0.04]} cor="#3b1212" />
        {fala > 0.25 && <Bloco t={[0.12 * larg, 0.025, 0.045]} p={[0, bocaH / 2 - 0.014, 0.002]} cor="#f4efe6" />}
        {sorriso !== 0 && [-1, 1].map((l) => (
          <Bloco key={l} t={[0.04, 0.035, 0.04]} p={[l * 0.08 * larg, sorriso * 0.02, 0]} r={[0, 0, l * sorriso * 0.6]} cor="#3b1212" />
        ))}
      </group>
    </group>
  );
}

// ---------- o boneco ----------
// pose: 'parado' | 'apontar' | 'facepalm' | 'surtar' | 'braco_cruzado' | 'comemorar' | 'digitar'
export function Boneco({ quem = 'dev', p = [0, 0, 0], virado = 0, pose = 'parado', emocao = 'neutro', fala = 0, t = 0, olharX = 0, olharY = 0, semente = 0, susto = 0 }) {
  const e = ELENCO_V3[quem] ?? ELENCO_V3.colega;
  const respira = Math.sin(t * 2.1 + semente) * 0.012;
  const surto = pose === 'surtar' ? Math.sin(t * 30) : 0;
  const gesto = fala > 0 ? Math.sin(t * 6.5 + semente) * 0.22 : 0;
  // [rotX, rotZ] de cada braço (direito, esquerdo)
  const B = {
    parado: [[0.05 + gesto * 0.3, -0.12], [0.05, 0.12 + gesto * 0.25]],
    apontar: [[-1.45 + gesto * 0.2, -0.1], [0.05, 0.14]],
    facepalm: [[-2.3, 0.55], [0.05, 0.14]],
    surtar: [[-2.7 + surto * 0.2, -0.45], [-2.7 - surto * 0.2, 0.45]],
    braco_cruzado: [[-1.2, 0.9], [-1.2, -0.9]],
    comemorar: [[-2.9, -0.25 + Math.sin(t * 12) * 0.1], [0.05, 0.14]],
    digitar: [[-1.1 + Math.sin(t * 22) * 0.06, -0.05], [-1.1 + Math.cos(t * 22) * 0.06, 0.05]],
    andar: [[-Math.sin(t * 9) * 0.5, -0.1], [Math.sin(t * 9) * 0.5, 0.1]],
  }[pose] ?? [[0, -0.1], [0, 0.1]];
  const cabecaRot = [
    (pose === 'facepalm' ? 0.28 : 0) - olharY * 0.3 + (fala > 0 ? Math.sin(t * 8 + semente) * 0.05 : 0) + Math.sin(t * 1.2 + semente) * 0.02,
    olharX * 0.55 + Math.sin(t * 0.8 + semente) * 0.04,
    surto * 0.06 + (emocao === 'desconfiado' ? 0.12 : 0),
  ];
  const pulinho = pose === 'comemorar' ? Math.abs(Math.sin(t * 9)) * 0.12 : pose === 'andar' ? Math.abs(Math.sin(t * 9)) * 0.04 : 0;
  // braço: ombro → cotovelo reto, mão redonda (estilo boneco de Blender)
  const braco = (lado, [rx, rz]) => (
    <group position={[lado * 0.41, 1.28, 0]} rotation={[rx, 0, rz]}>
      <Cil r1={0.095} r2={0.085} h={0.55} p={[0, -0.27, 0]} cor={e.roupa} />
      <Cil r1={0.1} r2={0.1} h={0.06} p={[0, -0.55, 0]} cor={e.roupa2} />
      <Bola r={0.1} p={[0, -0.64, 0]} cor={e.pele} />
    </group>
  );
  return (
    <group position={[p[0], p[1] + respira + pulinho, p[2]]} rotation={[0, virado, 0]}>
      {/* pernas e tênis */}
      {[-1, 1].map((l) => (
        <group key={l} position={[l * 0.14, 0.55, 0]} rotation={[pose === 'andar' ? l * Math.sin(t * 9) * 0.5 : 0, 0, 0]}>
          <Cil r1={0.11} r2={0.1} h={0.55} p={[0, -0.27, 0]} cor={e.calca} seg={6} />
          <Bloco t={[0.22, 0.11, 0.34]} p={[0, -0.55, 0.06]} cor="#26262b" />
          <Bloco t={[0.225, 0.035, 0.345]} p={[0, -0.6, 0.06]} cor="#f2f0ea" />
        </group>
      ))}
      {/* tronco facetado (moletom/camisa) */}
      <Cil r1={0.33} r2={0.37} h={0.72} p={[0, 0.92, 0]} cor={e.roupa} seg={7} />
      <Cil r1={0.375} r2={0.375} h={0.08} p={[0, 0.58, 0]} cor={e.roupa2} seg={7} />
      {e.gravata && <Bloco t={[0.08, 0.36, 0.04]} p={[0, 1.02, 0.33]} r={[0.08, 0, 0]} cor={e.gravata} />}
      {e.relogio && <Bloco t={[0.07, 0.07, 0.07]} p={[0.48, 0.72, 0.05]} cor="#f2c94c" emissivo="#a07a10" intensidade={0.4} />}
      {e.fone && (
        <group position={[0, 1.33, 0.08]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.22, 0.025, 4, 10, Math.PI]} /><Mat cor="#3e3f46" /></mesh>
          {[-1, 1].map((l) => <Cil key={l} r1={0.085} h={0.08} p={[l * 0.22, 0, 0.02]} r={[0, 0, Math.PI / 2]} cor="#b9bbc4" seg={8} />)}
        </group>
      )}
      {e.capuz && <mesh position={[0, 1.32, -0.2]} scale={[1, 0.6, 0.7]} castShadow><icosahedronGeometry args={[0.33, 1]} /><Mat cor={e.roupa2} /></mesh>}
      {braco(-1, B[0])}
      {braco(1, B[1])}
      {/* pescoço + cabeção */}
      <Cil r1={0.1} r2={0.11} h={0.14} p={[0, 1.34, 0]} cor={e.pele} />
      <group position={[0, 1.78, 0]} rotation={cabecaRot}>
        <mesh scale={[1, 0.98, 0.94]} castShadow><icosahedronGeometry args={[0.42, 1]} /><Mat cor={e.pele} rug={0.65} /></mesh>
        {/* orelhas */}
        {[-1, 1].map((l) => <Bola key={l} r={0.07} p={[l * 0.41, -0.02, 0]} s={[0.6, 1, 0.8]} cor={e.pele} det={0} />)}
        <Cabelo e={e} t={t} />
        {e.capuz && (
          <mesh position={[0, 0.02, -0.05]} scale={[1.18, 1.18, 1.14]} castShadow>
            <sphereGeometry args={[0.43, 10, 8, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.8]} />
            <meshStandardMaterial color={e.roupa} flatShading roughness={0.85} side={THREE.DoubleSide} />
          </mesh>
        )}
        <Rosto e={susto > 0.5 ? { ...e, oculos: false } : e} emocao={emocao} fala={fala} t={t} olharX={olharX} semente={semente} />
      </group>
    </group>
  );
}

// ---------- emoção a partir da fala ----------
export function emocaoDaFala(f, quem) {
  if (!f) return 'neutro';
  const texto = String(f.texto ?? '');
  const letras = texto.replace(/[^A-Za-zÀ-ú]/g, '');
  const caps = letras.length > 3 && (texto.match(/[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3,}/g) ?? []).join('').length / letras.length > 0.3;
  if (f.emoji === '❗' || f.emoji === '💀' || /\?!|!\?/.test(texto)) return 'susto';
  if (f.emoji === '✨') return 'feliz';
  if (f.emoji === '💧' || f.emoji === '😭') return 'triste';
  if (f.emoji === '❓') return 'desconfiado';
  if (quem === 'dev' && (f.pose === 'surtar' || caps || f.emoji === '💢' || /\{/.test(texto))) return 'raiva';
  if (quem === 'chefe' || quem === 'cliente' || quem === 'estagiario') return /\?/.test(texto) ? 'feliz' : 'feliz';
  if (/\?$/.test(texto.trim())) return 'desconfiado';
  return quem === 'dev' ? 'raiva' : 'neutro';
}

// retrato pra conferir o elenco (o harness de preview usa)
export function useSemente(quem) { return useMemo(() => [...quem].reduce((s, c) => s + c.charCodeAt(0), 0) % 7, [quem]); }
