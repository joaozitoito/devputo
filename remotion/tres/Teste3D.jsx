// PROTÓTIPO do formato 3D — "a ponte": o dev pede uma ponte pro Codex (robozinho azul) e pro
// Claude (polvinho laranja). O Codex faz na hora e ela desaba; o Claude pergunta antes e dá certo.
// No fim o Codex oferece ajuda de novo e o dev manda ele pro caralho.
// Tudo é feito de blocos no código (zero custo, zero modelo baixado). Sem áudio por enquanto.
// Abra no Remotion Studio (npm run studio) → composição "Teste3D".
import React, { useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import { loadFont } from '@remotion/google-fonts/Anton';

const { fontFamily: ANTON } = loadFont();
export const DURACAO_3D = 51; // segundos

// ---------- cores ----------
export const CEU = '#24346e';
export const C = {
  pele: '#efd8c6', peleSombra: '#dcbfa9', capuz: '#1c1c22', capuzClaro: '#2c2c35', capuzDentro: '#0b0b0e',
  cabelo: '#3a281d', cabeloClaro: '#5a3f2c', calca: '#232833', tenis: '#1e1e22', oculos: '#0a0a0c',
  fone: '#b9bbc4', foneEscuro: '#4a4b52', tatuagem: '#2e2a2a', anel: '#d0d4da', estampa: '#e4e0d8', dente: '#f4f1ea',
  grama: '#3a6b45', pedra: '#55596a', pedraEscura: '#3a3e4c', pinho: '#2a6648', tronco: '#4a3426',
  montanha: '#34466e', tabua: '#8a6038', tabuaRuim: '#9b7b52', corda: '#c9a46a',
  polvo: '#f08a3c', polvoEscuro: '#c86a26', visorLuz: '#7ff6ff', visorBoca: '#ffd2a8', robo: '#2f7dff', roboEscuro: '#1d4fb0', roboLed: '#8ff3ff',
};

export const Caixa = ({ t, p = [0, 0, 0], r = [0, 0, 0], cor, emissivo, s }) => (
  <mesh position={p} rotation={r} scale={s} castShadow receiveShadow>
    <boxGeometry args={t} />
    <meshStandardMaterial color={cor} flatShading roughness={0.85} emissive={emissivo ?? '#000'} emissiveIntensity={emissivo ? 1.4 : 0} />
  </mesh>
);

export function aleatorio(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// ---------- devputo ----------
// Igual ao 2D: capuz preto, cabelo ondulado escuro caindo dos lados, óculos escuros, dentes
// cerrados, fone no pescoço, estampa tribal branca no moletom e mãos tatuadas com anéis.
// pose: 'parado' | 'apontar' | 'facepalm' | 'surtar' | 'andar'; fala 0..1 (boca); raiva 0..1
// poseDe + mistura: a pose anterior e quanto já passou pra nova (0..1), pra não "teleportar" o braço.
// perna da bicuda: pra trás (carrega), pra frente rápido (chuta) e volta
function anguloPerna(k) {
  if (k < 0.4) return 0.9 * (k / 0.4);
  if (k < 0.52) return 0.9 - 2.6 * ((k - 0.4) / 0.12);
  return -1.7 + 1.7 * Math.min(1, (k - 0.52) / 0.48);
}
function anguloCorpo(k) {
  if (k < 0.4) return 0.12 * (k / 0.4);
  if (k < 0.52) return 0.12 - 0.3 * ((k - 0.4) / 0.12);
  return -0.18 + 0.18 * Math.min(1, (k - 0.52) / 0.48);
}

// chute: 0..1 = a bicuda (perna vai pra trás, chuta pra frente, volta). null = sem chute.
// Elenco humano das esquetes: o mesmo boneco com outra roupa/cabelo (todos sem os óculos do devputo).
export const ELENCO = {
  chefe: { cores: { capuz: '#2f3d5c', capuzClaro: '#d8dbe4', cabelo: '#8a8a8a', cabeloClaro: '#a8a8a8', calca: '#1f2433' }, fone: false, estampa: false },
  colega: { cores: { capuz: '#3f7d5a', capuzClaro: '#57996f', cabelo: '#1d1410', cabeloClaro: '#2e221a' }, fone: true, estampa: false },
  cliente: { cores: { capuz: '#b0472f', capuzClaro: '#c95e45', cabelo: '#c9a05a', cabeloClaro: '#dfb974', calca: '#3a3f55' }, fone: false, estampa: false },
  professor: { cores: { capuz: '#6b5a3a', capuzClaro: '#857250', cabelo: '#d8d8d8', cabeloClaro: '#ececec', calca: '#3b3428' }, fone: false, estampa: false },
  estagiario: { cores: { capuz: '#e2b93a', capuzClaro: '#f0cf5f', cabelo: '#6a4428', cabeloClaro: '#8a5c38' }, fone: false, estampa: false },
  mae: { cores: { capuz: '#a84a7a', capuzClaro: '#c26593', cabelo: '#4a2a1a', cabeloClaro: '#64402a', calca: '#2c2c3a' }, fone: false, estampa: false },
};

export function Devputo({ p = [0, 0, 0], virado = 0, pose = 'parado', poseDe, mistura = 1, fala = 0, raiva = 0.6, t = 0, olhar = 0, inclina = 0, chute = null, cores = null, oculos = true, fone = true, estampa = true }) {
  // cores/oculos/fone/estampa: o mesmo boneco vira outros personagens (chefe, colega, cliente...)
  const K = cores ? { ...C, ...cores } : C;
  const respira = Math.sin(t * 2) * 0.015;
  const surto = pose === 'surtar' ? Math.sin(t * 28) : 0;
  const passo = pose === 'andar' ? Math.sin(t * 9) : 0;
  // gesticula enquanto fala (mão de baixo mexe no ritmo da boca)
  const gesto = fala > 0 ? Math.sin(t * 7) * 0.18 : 0;
  const bracos = (ps) => ({
    parado: [[0, -0.12], [-0.25 + gesto, 0.2 + gesto * 0.5]],
    apontar: [[-1.45 + gesto * 0.3, -0.15], [0.1, 0.18]],
    facepalm: [[-2.35, 0.62], [0, 0.12]],
    surtar: [[-2.6 + surto * 0.25, -0.5], [-2.6 - surto * 0.25, 0.5]],
    andar: [[passo * 0.6, -0.1], [-passo * 0.6, 0.1]],
    chute: [[-0.7, -0.9], [0.5, 0.9]],
  }[ps] ?? [[0, -0.12], [0, 0.12]]);
  const k = Math.min(1, Math.max(0, mistura));
  const suave = k * k * (3 - 2 * k);
  const de = bracos(poseDe ?? pose), para = bracos(pose);
  const lerp2 = (a, b) => [a[0] + (b[0] - a[0]) * suave, a[1] + (b[1] - a[1]) * suave];
  const bD = lerp2(de[0], para[0]);
  const bE = lerp2(de[1], para[1]);
  const cabFace = (ps) => (ps === 'facepalm' ? 0.3 : 0);
  const cabeca = [cabFace(poseDe ?? pose) + (cabFace(pose) - cabFace(poseDe ?? pose)) * suave + Math.sin(t * 1.3) * 0.03 + (fala > 0 ? Math.sin(t * 9) * 0.04 : 0),
    olhar + Math.sin(t * 0.9) * 0.05, surto * 0.05 + inclina];
  const boca = 0.065 + fala * 0.1;
  const pula = pose === 'andar' ? Math.abs(Math.sin(t * 9)) * 0.05 : 0;

  const braco = (lado, rot) => (
    <group position={[lado * 0.46, 1.42, 0]} rotation={[rot[0], 0, rot[1]]}>
      <Caixa t={[0.22, 0.66, 0.24]} p={[0, -0.31, 0]} cor={K.capuz} />
      <Caixa t={[0.24, 0.08, 0.26]} p={[0, -0.62, 0]} cor={K.capuzClaro} />
      {/* mão tatuada com anéis */}
      <Caixa t={[0.17, 0.2, 0.19]} p={[0, -0.76, 0]} cor={K.pele} />
      <Caixa t={[0.175, 0.025, 0.195]} p={[0, -0.7, 0]} cor={K.tatuagem} />
      <Caixa t={[0.175, 0.025, 0.195]} p={[0, -0.75, 0]} cor={K.tatuagem} />
      <Caixa t={[0.18, 0.03, 0.2]} p={[0, -0.82, 0]} cor={K.anel} />
    </group>
  );
  // mecha ondulada: 3 blocos em zigue-zague descendo
  const mecha = (x, y, z, lado, i) => (
    <group key={i} position={[x, y, z]}>
      {[0, 1, 2].map((k) => (
        <Caixa key={k} t={[0.1, 0.2, 0.09]} p={[lado * (k % 2 ? 0.035 : 0) , -k * 0.17, 0]} r={[0, 0, lado * (k % 2 ? -0.25 : 0.2)]} cor={k % 2 ? K.cabelo : K.cabeloClaro} />
      ))}
    </group>
  );

  return (
    <group position={[p[0], p[1] + respira + pula, p[2]]} rotation={[chute != null ? anguloCorpo(chute) : 0, virado, 0]}>
      {[-1, 1].map((l) => (
        <group key={l} position={[l * 0.16, 0.78, 0]} rotation={[chute != null && l === -1 ? anguloPerna(chute) : l * passo * 0.5, 0, 0]}>
          <Caixa t={[0.25, 0.74, 0.27]} p={[0, -0.37, 0]} cor={K.calca} />
          <Caixa t={[0.27, 0.12, 0.38]} p={[0, -0.72, 0.05]} cor={K.tenis} />
          <Caixa t={[0.275, 0.04, 0.385]} p={[0, -0.76, 0.05]} cor="#f4f2ee" />
        </group>
      ))}
      {/* moletom com estampa tribal */}
      <Caixa t={[0.74, 0.72, 0.42]} p={[0, 1.12, 0]} cor={K.capuz} />
      <Caixa t={[0.48, 0.18, 0.04]} p={[0, 0.88, 0.22]} cor={K.capuzClaro} />
      {estampa && [[-0.2, 1.36, 1.0, 0.14], [0.2, 1.36, -1.0, 0.14], [-0.12, 1.3, 0.55, 0.18], [0.12, 1.3, -0.55, 0.18], [-0.04, 1.27, 0.2, 0.2], [0.04, 1.27, -0.2, 0.2]].map(([x, y, r, h], i) => (
        <Caixa key={i} t={[0.025, h, 0.02]} p={[x, y, 0.215]} r={[0, 0, r]} cor={K.estampa} />
      ))}
      {/* fone no pescoço */}
      {fone && <Caixa t={[0.36, 0.04, 0.04]} p={[0, 1.47, 0.16]} cor={K.foneEscuro} />}
      {fone && [-1, 1].map((l) => (
        <group key={l} position={[l * 0.17, 1.5, 0.12]} rotation={[0, l * 0.5, 0]}>
          <Caixa t={[0.08, 0.14, 0.14]} cor={K.fone} />
          <Caixa t={[0.085, 0.09, 0.09]} p={[l * 0.005, 0, 0.01]} cor={K.foneEscuro} />
        </group>
      ))}
      {braco(-1, bD)}
      {braco(1, bE)}
      {/* capuz caindo nas costas */}
      <Caixa t={[0.56, 0.24, 0.16]} p={[0, 1.5, -0.17]} cor={K.capuz} />
      {/* cabeça low-poly arredondada dentro do capuz */}
      <group position={[0, 1.52, 0]} rotation={cabeca}>
        <Caixa t={[0.16, 0.12, 0.16]} p={[0, 0.04, 0]} cor={K.pele} />
        <group position={[0, 0.36, 0]}>
          <mesh scale={[0.95, 1.1, 0.92]} castShadow>
            <sphereGeometry args={[0.29, 8, 7]} />
            <meshStandardMaterial color={K.pele} flatShading roughness={0.8} />
          </mesh>
          {/* capuz: casca aberta na frente */}
          <mesh position={[0, 0.04, -0.03]} scale={[1, 1.08, 1.04]} castShadow>
            <sphereGeometry args={[0.38, 10, 8, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.78]} />
            <meshStandardMaterial color={K.capuz} flatShading roughness={0.9} side={2} />
          </mesh>
          {/* cabelo cobrindo o topo da cabeça (por baixo do capuz) */}
          <mesh position={[0, 0.03, -0.01]} scale={[1.02, 1.12, 1]} castShadow>
            <sphereGeometry args={[0.3, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
            <meshStandardMaterial color={K.cabelo} flatShading roughness={0.9} />
          </mesh>
          {/* franja ondulada, cheia, caindo até a sobrancelha */}
          {[[-0.2, 0.15, 0.6, 0.19], [-0.13, 0.18, 0.35, 0.22], [-0.05, 0.19, 0.12, 0.235], [0.03, 0.19, -0.12, 0.235], [0.11, 0.18, -0.35, 0.22], [0.19, 0.15, -0.6, 0.19]].map(([x, y, r, z], i) => (
            <mesh key={i} position={[x, y, z]} rotation={[Math.PI + 0.3, 0, r]} castShadow>
              <coneGeometry args={[0.08, 0.26, 4]} />
              <meshStandardMaterial color={i % 2 ? K.cabelo : K.cabeloClaro} flatShading />
            </mesh>
          ))}
          {/* mechas compridas dos lados, até o ombro */}
          {[[-0.25, 0.02, 0.1, -0.12], [-0.28, -0.12, -0.02, -0.05], [0.25, 0.02, 0.1, 0.12], [0.28, -0.12, -0.02, 0.05]].map(([x, y, z, r], i) => (
            <mesh key={i} position={[x, y, z]} rotation={[Math.PI, 0, r]} castShadow>
              <coneGeometry args={[0.085, 0.55, 4]} />
              <meshStandardMaterial color={i % 2 ? K.cabelo : K.cabeloClaro} flatShading />
            </mesh>
          ))}
          {/* óculos escuros com reflexo */}
          {oculos ? (
            <>
              {[-1, 1].map((l) => (
                <group key={l} position={[l * 0.105, 0.06, 0.25]} rotation={[0, l * 0.18, 0]}>
                  <Caixa t={[0.17, 0.1, 0.03]} cor={K.oculos} />
                  <Caixa t={[0.06, 0.02, 0.01]} p={[-0.04, 0.028, 0.017]} cor="#8ea0c4" emissivo="#3a4a6a" />
                </group>
              ))}
              <Caixa t={[0.05, 0.025, 0.03]} p={[0, 0.08, 0.265]} cor={K.oculos} />
            </>
          ) : [-1, 1].map((l) => (
            // sem óculos: olhinho de bloco (branco + pupila) que pisca
            <group key={l} position={[l * 0.1, 0.06, 0.255]} scale={[1, (t % 3.3) < 0.12 ? 0.15 : 1, 1]}>
              <Caixa t={[0.09, 0.08, 0.02]} cor="#f4f1ea" />
              <Caixa t={[0.045, 0.05, 0.02]} p={[l * -0.012, -0.005, 0.008]} cor="#1b1b1f" />
            </group>
          ))}
          {/* sobrancelhas de raiva */}
          <Caixa t={[0.13, 0.04, 0.03]} p={[-0.1, 0.15, 0.24]} r={[0, 0, -0.45 * raiva]} cor={K.cabelo} />
          <Caixa t={[0.13, 0.04, 0.03]} p={[0.1, 0.15, 0.24]} r={[0, 0, 0.45 * raiva]} cor={K.cabelo} />
          {/* nariz */}
          <Caixa t={[0.05, 0.07, 0.05]} p={[0, -0.01, 0.27]} cor={K.peleSombra} />
          {/* boca: dentes cerrados, rosnando; abre quando fala */}
          <group position={[0, -0.13, 0.24]}>
            <Caixa t={[0.16, boca, 0.03]} cor="#3a1010" />
            <Caixa t={[0.15, 0.03, 0.035]} p={[0, boca / 2 - 0.016, 0.003]} cor={K.dente} />
            <Caixa t={[0.15, 0.03, 0.035]} p={[0, -boca / 2 + 0.016, 0.003]} cor={K.dente} />
            {[-0.04, 0, 0.04].map((x) => <Caixa key={x} t={[0.006, boca, 0.04]} p={[x, 0, 0.004]} cor="#8a7a70" />)}
          </group>
        </group>
      </group>
    </group>
  );
}

// ---------- Codex: robozinho azul, flutua com um jatinho, ansioso ----------
export function Robo({ p, t, fala = 0, olhar = 0, escala = 1, giro = 0 }) {
  // fala = pulinho de empolgação; giro = rodopio (quando é chutado)
  const y = Math.sin(t * 3.2) * 0.1 + (fala > 0 ? Math.abs(Math.sin(t * 10)) * 0.08 : 0);
  const chama = 0.6 + Math.abs(Math.sin(t * 30)) * 0.4;
  return (
    <group position={[p[0], p[1] + y, p[2]]} rotation={[giro * 0.6, olhar + giro, Math.sin(t * 2.4) * 0.06 + giro * 0.3]} scale={escala}>
      <Caixa t={[0.62, 0.5, 0.5]} p={[0, 0, 0]} cor={C.robo} />
      <Caixa t={[0.5, 0.06, 0.52]} p={[0, -0.1, 0]} cor={C.roboEscuro} />
      {/* cabeça com visor */}
      <Caixa t={[0.56, 0.42, 0.46]} p={[0, 0.48, 0]} cor={C.robo} />
      <Caixa t={[0.46, 0.24, 0.04]} p={[0, 0.5, 0.235]} cor="#0d1a33" />
      <Caixa t={[0.1, 0.12 - fala * 0.07, 0.03]} p={[-0.11, 0.51, 0.26]} cor={C.roboLed} emissivo={C.roboLed} />
      <Caixa t={[0.1, 0.12 - fala * 0.07, 0.03]} p={[0.11, 0.51, 0.26]} cor={C.roboLed} emissivo={C.roboLed} />
      {/* antena */}
      <Caixa t={[0.04, 0.22, 0.04]} p={[0, 0.8, 0]} cor={C.roboEscuro} />
      <Caixa t={[0.1, 0.1, 0.1]} p={[0, 0.93, 0]} cor="#ff4d4d" emissivo="#ff4d4d" />
      {/* bracinhos acenando */}
      <Caixa t={[0.12, 0.32, 0.12]} p={[-0.4, 0.05, 0]} r={[0, 0, 0.5 + Math.sin(t * 8) * 0.4]} cor={C.roboEscuro} />
      <Caixa t={[0.12, 0.32, 0.12]} p={[0.4, 0.05, 0]} r={[0, 0, -0.5]} cor={C.roboEscuro} />
      {/* jato */}
      <mesh position={[0, -0.42, 0]} rotation={[Math.PI, 0, 0]} scale={[1, chama, 1]}>
        <coneGeometry args={[0.13, 0.35, 6]} />
        <meshStandardMaterial color="#9fe8ff" emissive="#5fd3ff" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

// ---------- Claude: polvinho laranja, calmo, tentáculos ondulando ----------
export function Polvo({ p, t, fala = 0, olhar = 0, escala = 1, inclina = 0 }) {
  // Polvinho VOXEL: tudo em cubinhos, no mesmo estilo blocado do dev.
  // Cabeça em domo de degraus (pixel art em 3D), olhões de pixel, 6 tentáculos em escadinha que balançam.
  const V = 0.085; // tamanho de um voxel
  const y = Math.sin(t * 1.5) * 0.12 + (fala > 0 ? Math.abs(Math.sin(t * 7)) * 0.05 : 0);
  const piscar = (t % 3.7) < 0.12;
  const cubo = (x, yy, z, cor, k, extra = {}) => (
    <mesh key={k} position={[x * V, yy * V, z * V]} castShadow {...extra}>
      <boxGeometry args={[V, V, V]} />
      <meshStandardMaterial color={cor} roughness={0.75} flatShading />
    </mesh>
  );
  // domo: cada andar é um quadrado de voxels (largura em voxels), de baixo pra cima
  const andares = [9, 9, 9, 9, 9, 7, 5];
  const cabeca = [];
  andares.forEach((w, yy) => {
    const r = (w - 1) / 2;
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
      // só a casca (economiza cubo) e cantos aparados nos andares cheios: fica redondinho em pixel
      const borda = Math.abs(x) === r || Math.abs(z) === r || yy === andares.length - 1 || yy === 0;
      if (!borda) continue;
      if (w === 9 && Math.abs(x) === r && Math.abs(z) === r) continue;
      cabeca.push(cubo(x, yy + 3, z, yy % 2 && Math.abs(z) === r && z < 0 ? C.polvoEscuro : C.polvo, `h${yy}_${x}_${z}`));
    }
  });
  // rosto (na frente, z = +4.5): olhos 2x2 brancos com pupila, boca, bochechas
  const Z = 4.55;
  const rosto = [];
  [-1, 1].forEach((l) => {
    const cx = l * 2;
    if (piscar) {
      rosto.push(cubo(cx - 0.5, 6, Z, '#1b1b1f', `p${l}a`), cubo(cx + 0.5, 6, Z, '#1b1b1f', `p${l}b`));
    } else {
      [[-0.5, 6.5], [0.5, 6.5], [-0.5, 5.5], [0.5, 5.5]].forEach(([dx, dy], i) => rosto.push(cubo(cx + dx, dy, Z, '#ffffff', `o${l}${i}`)));
      // pupila olhando um pouquinho pro lado de dentro + brilho
      rosto.push(cubo(cx - l * 0.5, 5.5, Z + 0.62, '#1b1b1f', `pu${l}`, { scale: [1, 1, 0.3] }));
    }
    rosto.push(cubo(l * 3.5, 4.5, Z - 0.1, '#ff7a6a', `bo${l}`, { scale: [1, 0.6, 0.3] }));
  });
  // boca: 2 voxels; falando, abre pra 2x2 escura
  const abre = fala > 0.15 && Math.sin(t * 14) > -0.2;
  rosto.push(cubo(-0.5, 4.5, Z, abre ? '#5a2208' : '#3a1405', 'm1', { scale: [1, abre ? 1 : 0.4, 0.3] }));
  rosto.push(cubo(0.5, 4.5, Z, abre ? '#5a2208' : '#3a1405', 'm2', { scale: [1, abre ? 1 : 0.4, 0.3] }));
  // 6 tentáculos de voxel: descem em escadinha e a ponta vira pra fora, balançando
  const pernas = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const bx = Math.cos(ang) * 3, bz = Math.sin(ang) * 3;
    for (let k = 0; k < 4; k++) {
      const sai = k * 0.55 + Math.sin(t * (3 + fala * 4) + i * 1.4 + k * 0.8) * 0.35 * (k / 3);
      pernas.push(cubo(Math.round((bx + Math.cos(ang) * sai) * 2) / 2, 2 - k, Math.round((bz + Math.sin(ang) * sai) * 2) / 2, k >= 2 ? C.polvoEscuro : C.polvo, `t${i}_${k}`));
    }
  }
  return (
    <group position={[p[0], p[1] + y - 0.05, p[2]]} rotation={[0, olhar, inclina + (fala > 0 ? Math.sin(t * 4) * 0.06 : 0)]} scale={escala}>
      {cabeca}
      {rosto}
      {pernas}
    </group>
  );
}

// ---------- cenário: dois penhascos e o abismo no meio ----------
// O dev fica na beira de cá (z = 0); o abismo vai de z = -0.6 até z = -8; o outro lado começa em z = -8.
export const BEIRA = -0.6, OUTRO_LADO = -8;

export function Cenario({ abismo = true }) {
  const r = useMemo(() => aleatorio(42), []);
  const pinhos = useMemo(() => [
    ...Array.from({ length: 10 }, () => [(r() - 0.5) * 18, 2 + r() * 6, 0.7 + r() * 0.7]),
    ...Array.from({ length: 14 }, () => [(r() - 0.5) * 22, OUTRO_LADO - 2 - r() * 12, 0.8 + r() * 0.9]),
  ].filter(([x]) => Math.abs(x) > 1.6), []);
  const estrelas = useMemo(() => Array.from({ length: 80 }, () => [(r() - 0.5) * 70, 10 + r() * 16, -35 - r() * 10]), []);
  return (
    <>
      {abismo ? (
        <>
          {/* penhasco de cá e o de lá (blocos grandes de pedra com grama em cima) */}
          <Caixa t={[30, 14, 12]} p={[0, -7, BEIRA + 6]} cor={C.pedra} />
          <Caixa t={[30, 0.2, 12]} p={[0, 0.0, BEIRA + 6]} cor={C.grama} />
          <Caixa t={[30, 14, 30]} p={[0, -7, OUTRO_LADO - 15]} cor={C.pedra} />
          <Caixa t={[30, 0.2, 30]} p={[0, 0.0, OUTRO_LADO - 15]} cor={C.grama} />
          {/* fundo do abismo */}
          <Caixa t={[30, 0.5, 8]} p={[0, -40, (BEIRA + OUTRO_LADO) / 2]} cor="#05070f" />
          {/* breu do abismo: paredes escuras por dentro */}
          <Caixa t={[30, 40, 0.2]} p={[0, -20.1, BEIRA - 0.1]} cor="#0d1020" />
          <Caixa t={[30, 40, 0.2]} p={[0, -20.1, OUTRO_LADO + 0.1]} cor="#0d1020" />
          {/* pedrinhas na beira */}
          {[-3, -1.8, 1.9, 3.2].map((x, i) => <Caixa key={i} t={[0.6, 0.4, 0.5]} p={[x, 0.2, BEIRA + 0.3]} r={[0, i, 0]} cor={C.pedraEscura} />)}
        </>
      ) : (
        <>
          {/* clareira: chão inteiro de grama, com umas pedras */}
          <Caixa t={[60, 14, 70]} p={[0, -7, -15]} cor={C.pedra} />
          <Caixa t={[60, 0.2, 70]} p={[0, 0.0, -15]} cor={C.grama} />
          {[[-3.2, -2.5], [2.8, -4], [-2.4, 1.6], [3.4, 0.8]].map(([x, z], i) => <Caixa key={i} t={[0.6, 0.4, 0.5]} p={[x, 0.2, z]} r={[0, i, 0]} cor={C.pedraEscura} />)}
        </>
      )}
      {pinhos.map(([x, z, s], i) => (
        <group key={i} position={[x, 0.1, z]} scale={s}>
          <Caixa t={[0.25, 0.8, 0.25]} p={[0, 0.4, 0]} cor={C.tronco} />
          <mesh position={[0, 1.6, 0]} castShadow><coneGeometry args={[0.9, 1.8, 6]} /><meshStandardMaterial color={C.pinho} flatShading /></mesh>
          <mesh position={[0, 2.4, 0]} castShadow><coneGeometry args={[0.65, 1.3, 6]} /><meshStandardMaterial color={C.pinho} flatShading /></mesh>
        </group>
      ))}
      {[[-16, -40, 12], [6, -44, 16], [22, -38, 11]].map(([x, z, h], i) => (
        <mesh key={i} position={[x, h / 2 - 1, z]}><coneGeometry args={[h * 0.9, h, 5]} /><meshStandardMaterial color={C.montanha} flatShading /></mesh>
      ))}
      <mesh position={[-10, 18, -40]}><sphereGeometry args={[1.8, 10, 10]} /><meshStandardMaterial color="#fffbe8" emissive="#fffbe8" emissiveIntensity={1.2} /></mesh>
      {estrelas.map((p, i) => <Caixa key={i} t={[0.09, 0.09, 0.09]} p={p} cor="#fff" emissivo="#ffffff" />)}
    </>
  );
}

// ---------- as duas pontes ----------
const N_TABUAS = 16;
const zTabua = (i) => BEIRA - 0.25 - i * ((BEIRA - OUTRO_LADO - 0.5) / (N_TABUAS - 1));

// Ponte do Codex: aparece toda em 0,8 s, torta, sem corrimão... e desaba.
export function PonteRuim({ t, nasce, cai }) {
  const r = useMemo(() => aleatorio(7), []);
  const jeito = useMemo(() => Array.from({ length: N_TABUAS }, () => [(r() - 0.5) * 0.5, (r() - 0.5) * 0.4, r(), (r() - 0.5) * 2]), []);
  if (t < nasce) return null;
  return jeito.map(([dx, rz, atraso, giro], i) => {
    const aparece = nasce + i * 0.05;
    if (t < aparece) return null;
    const escala = Math.min(1, (t - aparece) / 0.08);
    const tq = t - (cai + atraso * 0.6); // cada tábua cai num momento
    const queda = tq > 0 ? 0.5 * 18 * tq * tq : 0;
    if (queda > 25) return null;
    return (
      <Caixa key={i} t={[1.3, 0.1, 0.32]} cor={C.tabuaRuim} s={[escala, escala, escala]}
        p={[dx, -0.05 - queda, zTabua(i)]} r={[tq > 0 ? tq * giro * 3 : 0, 0, rz + (tq > 0 ? tq * giro : 0)]} />
    );
  });
}

// Ponte do Claude: tábua por tábua, com corrimão, cordas e lanternas que acendem no fim.
export function PonteBoa({ t, nasce, dura }) {
  if (t < nasce) return null;
  const pronta = (t - nasce) / dura;
  const tabuas = Math.min(N_TABUAS, Math.floor(pronta * N_TABUAS) + 1);
  const comprimento = BEIRA - OUTRO_LADO;
  const meio = (BEIRA + OUTRO_LADO) / 2;
  const acesa = pronta >= 1.05;
  return (
    <>
      {Array.from({ length: tabuas }, (_, i) => (
        <Caixa key={i} t={[1.5, 0.12, 0.42]} p={[0, -0.06, zTabua(i)]} cor={C.tabua} />
      ))}
      {pronta >= 1 && (
        <>
          {[-0.78, 0.78].map((x) => (
            <group key={x}>
              <Caixa t={[0.06, 0.06, comprimento]} p={[x, 0.75, meio]} cor={C.corda} />
              <Caixa t={[0.04, 0.04, comprimento]} p={[x, 0.4, meio]} cor={C.corda} />
              {Array.from({ length: 6 }, (_, k) => <Caixa key={k} t={[0.1, 0.85, 0.1]} p={[x, 0.38, BEIRA - k * (comprimento / 5)]} cor={C.tronco} />)}
            </group>
          ))}
          {[BEIRA - 0.1, OUTRO_LADO + 0.1].map((z) => (
            <group key={z} position={[0.95, 0, z]}>
              <Caixa t={[0.1, 1.3, 0.1]} p={[0, 0.65, 0]} cor={C.tronco} />
              <Caixa t={[0.24, 0.3, 0.24]} p={[0, 1.4, 0]} cor="#ffd27a" emissivo={acesa ? '#ffb347' : undefined} />
              {acesa && <pointLight position={[0, 1.4, 0.3]} intensity={18} distance={7} decay={2} color="#ffb347" />}
            </group>
          ))}
        </>
      )}
    </>
  );
}

// ---------- luz: noite clara (dá pra ver tudo, mas continua noite) ----------
export function Luzes() {
  return (
    <>
      <color attach="background" args={['#22306a']} />
      <fog attach="fog" args={['#22306a', 18, 60]} />
      <hemisphereLight args={['#b8c8ff', '#3a4a3a', 1.3]} />
      <ambientLight intensity={0.6} color="#9fb2ff" />
      <directionalLight position={[-5, 12, 8]} intensity={2.2} color="#e2e8ff" castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} />
      {/* contraluz azul: recorta o moletom preto do fundo */}
      <directionalLight position={[3, 6, -10]} intensity={1.6} color="#8fb0ff" />
      <pointLight position={[0, 3, 4]} intensity={8} distance={12} color="#ffc48a" />
    </>
  );
}

// ---------- câmera ----------
export function Camera({ pos, alvo, roll = 0 }) {
  const { camera } = useThree();
  useLayoutEffect(() => {
    camera.position.set(...pos);
    camera.lookAt(...alvo);
    if (roll) camera.rotateZ(roll); // inclinação (tranco no impacto)
    camera.updateProjectionMatrix();
  });
  return null;
}

//// ---------- efeitos ----------
// Partículas determinísticas (mesma semente = mesmo resultado em todo frame do render).
function Particulas({ t, inicio, dura, n = 24, semente = 1, origem, espalha = 1, sobe = 1, cor, tamanho = 0.08, gravidade = 0 }) {
  const r = useMemo(() => aleatorio(semente), [semente]);
  const ps = useMemo(() => Array.from({ length: n }, () => ({ o: origem(r()), v: [(r() - 0.5) * espalha, r() * sobe, (r() - 0.5) * espalha], atraso: r() * dura * 0.5, s: 0.5 + r() })), []);
  if (t < inicio || t > inicio + dura + 1.2) return null;
  return ps.map((p, i) => {
    const lt = t - inicio - p.atraso;
    if (lt < 0 || lt > 1.1) return null;
    const vida = 1 - lt / 1.1;
    const pos = [p.o[0] + p.v[0] * lt, p.o[1] + p.v[1] * lt - 0.5 * gravidade * lt * lt, p.o[2] + p.v[2] * lt];
    const sz = tamanho * p.s * (0.4 + vida);
    return (
      <mesh key={i} position={pos} rotation={[lt * 4, lt * 3, 0]} scale={[sz, sz, sz]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={cor} emissive={cor} emissiveIntensity={1.5 * vida} transparent opacity={Math.min(1, vida * 1.4)} />
      </mesh>
    );
  });
}

// Poeira quando a ponte cai: nuvens cinzas que crescem e somem.
function Poeira({ t, inicio }) {
  const r = useMemo(() => aleatorio(99), []);
  const nuvens = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ z: zTabua(Math.floor(r() * N_TABUAS)), x: (r() - 0.5) * 1.6, atraso: r() * 0.7, s: 0.5 + r() * 0.7 })), []);
  if (t < inicio || t > inicio + 2.6) return null;
  return nuvens.map((c, i) => {
    const lt = t - inicio - c.atraso;
    if (lt < 0 || lt > 1.8) return null;
    const k = lt / 1.8;
    const s = c.s * (0.4 + k * 1.6);
    return (
      <mesh key={i} position={[c.x, -0.3 - k * 1.2, c.z]} scale={[s, s * 0.7, s]}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#8d8a99" flatShading transparent opacity={0.55 * (1 - k)} />
      </mesh>
    );
  });
}

// Vagalumes: pontinhos amarelos flutuando (vida no cenário).
function Vagalumes({ t, centroZ = 0 }) {
  const r = useMemo(() => aleatorio(5), []);
  const vs = useMemo(() => Array.from({ length: 22 }, () => [(r() - 0.5) * 10, 0.4 + r() * 2.6, (r() - 0.5) * 8, r() * 6]), []);
  return vs.map(([x, y, z, f], i) => {
    const brilho = 0.5 + 0.5 * Math.sin(t * 2 + f * 3);
    return (
      <mesh key={i} position={[x + Math.sin(t * 0.6 + f) * 0.4, y + Math.sin(t * 0.9 + f) * 0.25, centroZ + z + Math.cos(t * 0.5 + f) * 0.4]}>
        <boxGeometry args={[0.05, 0.05, 0.05]} />
        <meshStandardMaterial color="#fff3a0" emissive="#ffe066" emissiveIntensity={2.5 * brilho} />
      </mesh>
    );
  });
}

// ---------- a ponte do Claude: construída em etapas, bonita ----------
// fases: { pilares:[ini,fim], cabos:[...], tabuas:[...], corrimao:[...], luz:[...] } (segundos)
const N_LINDA = 18;
const zLinda = (i) => BEIRA - 0.2 - i * ((BEIRA - OUTRO_LADO - 0.4) / (N_LINDA - 1));
const COMP = BEIRA - OUTRO_LADO;
const MEIO = (BEIRA + OUTRO_LADO) / 2;
const progresso = (t, [a, b]) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const molinha = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.cos(k * Math.PI * 2.2) * Math.exp(-k * 5));
const PEDRA = '#9aa0ad', PEDRA_ESC = '#6d7383', MADEIRA = '#a8743f', MADEIRA_ESC = '#7c5229', CORDA = '#e0c07e', CABO = '#d6d9e2';

// posição de cada tábua voando do Claude até o lugar (pra câmera e partículas)
export function tabuaVoando(t, fase, origem) {
  const [a, b] = fase;
  const passo = (b - a) / N_LINDA;
  return Array.from({ length: N_LINDA }, (_, i) => {
    const ini = a + i * passo;
    const k = (t - ini) / 0.45; // cada tábua leva 0,45 s voando
    return { i, ini, k };
  });
}

export function PonteLinda({ t, fases, origemTabua }) {
  const pil = progresso(t, fases.pilares);
  if (t < fases.pilares[0]) return null;
  const cab = progresso(t, fases.cabos);
  const cor = progresso(t, fases.corrimao);
  const luz = progresso(t, fases.luz);
  const xs = [-0.95, 0.95];
  // pilares de pedra (dois de cada lado), sobem com molinha
  const pilares = [BEIRA + 0.15, OUTRO_LADO - 0.15].flatMap((z, j) => xs.map((x) => {
    const k = molinha(Math.min(1, Math.max(0, (pil - j * 0.25) / 0.75)));
    if (k <= 0) return null;
    return (
      <group key={`${z}${x}`} position={[x, 0, z]} scale={[1, k, 1]}>
        <Caixa t={[0.42, 2.4, 0.42]} p={[0, 0.7, 0]} cor={PEDRA} />
        <Caixa t={[0.52, 0.18, 0.52]} p={[0, 1.95, 0]} cor={PEDRA_ESC} />
        <Caixa t={[0.5, 0.14, 0.5]} p={[0, -0.45, 0]} cor={PEDRA_ESC} />
        {/* lanterna no topo */}
        <Caixa t={[0.22, 0.28, 0.22]} p={[0, 2.2, 0]} cor="#ffe2a0" emissivo={luz > (j * 0.5 + (x > 0 ? 0.1 : 0)) ? '#ffb347' : undefined} />
      </group>
    );
  }));
  // cabos de sustentação: catenária de topo de pilar a topo de pilar, crescendo do começo pro fim
  const segs = 22;
  const cabos = cab > 0 && xs.map((x) => Array.from({ length: segs }, (_, s) => {
    const u0 = s / segs, u1 = (s + 1) / segs;
    if (u1 > cab + 0.001) return null;
    const y = (u) => 1.95 - 1.75 * Math.sin(Math.PI * u);
    const z = (u) => (BEIRA + 0.15) + (OUTRO_LADO - BEIRA - 0.3) * u;
    const p0 = [x, y(u0), z(u0)], p1 = [x, y(u1), z(u1)];
    const len = Math.hypot(p1[1] - p0[1], p1[2] - p0[2]);
    const ang = Math.atan2(p1[1] - p0[1], p1[2] - p0[2]);
    return <Caixa key={`${x}${s}`} t={[0.05, 0.05, len + 0.02]} p={[x, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2]} r={[-ang, 0, 0]} cor={CABO} />;
  }));
  // tábuas: cada uma sai do Claude, voa num arco girando e encaixa com um quiquinho
  const tabuas = tabuaVoando(t, fases.tabuas).map(({ i, k }) => {
    if (k <= 0) return null;
    const alvo = [0, -0.06, zLinda(i)];
    if (k < 1) {
      const o = origemTabua;
      const e = k * k * (3 - 2 * k);
      const pos = [o[0] + (alvo[0] - o[0]) * e, o[1] + (alvo[1] - o[1]) * e + Math.sin(Math.PI * k) * 0.9, o[2] + (alvo[2] - o[2]) * e];
      return <Caixa key={i} t={[1.7, 0.12, 0.38]} p={pos} r={[(1 - k) * 3, (1 - k) * 2, 0]} cor={MADEIRA} />;
    }
    const quique = Math.max(0, 1 - (k - 1) * 3) * Math.abs(Math.sin((k - 1) * 18)) * 0.06;
    return <Caixa key={i} t={[1.7, 0.12, 0.38]} p={[alvo[0], alvo[1] + quique, alvo[2]]} cor={i % 2 ? MADEIRA : MADEIRA_ESC} />;
  });
  // vigas por baixo (aparecem junto com as tábuas)
  const tab = progresso(t, fases.tabuas);
  const vigas = tab > 0 && [-0.6, 0.6].map((x) => (
    <Caixa key={x} t={[0.14, 0.14, COMP * tab]} p={[x, -0.2, BEIRA - (COMP * tab) / 2]} cor={MADEIRA_ESC} />
  ));
  // corrimão: postes pipocando em sequência + tirantes até o cabo + corrimão de corda
  const nPostes = 10;
  const corrimao = cor > 0 && xs.map((x) => (
    <group key={x}>
      {Array.from({ length: nPostes }, (_, k) => {
        const u = k / (nPostes - 1);
        const kk = molinha(Math.min(1, Math.max(0, (cor - u * 0.6) / 0.4)));
        if (kk <= 0) return null;
        const z = BEIRA - 0.2 - u * (COMP - 0.4);
        const yCabo = 1.95 - 1.75 * Math.sin(Math.PI * Math.min(1, Math.max(0, (BEIRA + 0.15 - z) / (COMP - 0.3))));
        return (
          <group key={k}>
            <Caixa t={[0.09, 0.9 * kk, 0.09]} p={[x * 0.93, 0.4 * kk, z]} cor={MADEIRA_ESC} />
            {yCabo > 0.9 && kk > 0.9 && <Caixa t={[0.025, yCabo - 0.85, 0.025]} p={[x, 0.85 + (yCabo - 0.85) / 2, z]} cor={CABO} />}
            {k % 3 === 1 && kk > 0.9 && (
              <Caixa t={[0.14, 0.16, 0.14]} p={[x * 0.93, 0.95, z]} cor="#ffe2a0" emissivo={luz > 0.2 + u * 0.7 ? '#ffb347' : undefined} />
            )}
          </group>
        );
      })}
      <Caixa t={[0.06, 0.06, COMP * Math.min(1, cor * 1.3)]} p={[x * 0.93, 0.82, BEIRA - 0.2 - (COMP * Math.min(1, cor * 1.3)) / 2]} cor={CORDA} />
      <Caixa t={[0.04, 0.04, COMP * Math.min(1, cor * 1.3)]} p={[x * 0.93, 0.45, BEIRA - 0.2 - (COMP * Math.min(1, cor * 1.3)) / 2]} cor={CORDA} />
    </group>
  ));
  return (
    <>
      {pilares}
      {cabos}
      {vigas}
      {tabuas}
      {corrimao}
      {/* luz das lanternas dos pilares (só 2 luzes de verdade, pra não pesar) */}
      {luz > 0.05 && <pointLight position={[0, 2.4, BEIRA]} intensity={10 * Math.min(1, luz * 3)} distance={8} decay={2} color="#ffb347" />}
      {luz > 0.55 && <pointLight position={[0, 2.4, OUTRO_LADO]} intensity={10 * Math.min(1, (luz - 0.55) * 3)} distance={8} decay={2} color="#ffb347" />}
      {luz > 0.3 && <pointLight position={[0, 1.4, MEIO]} intensity={8 * Math.min(1, (luz - 0.3) * 3)} distance={7} decay={2} color="#ffc070" />}
    </>
  );
}

// Brilhinho de "sumiu no céu" (o Codex depois da bicuda).
function Estrelinha({ t, inicio, pos }) {
  const lt = t - inicio;
  if (lt < 0 || lt > 0.8) return null;
  const s = Math.sin((lt / 0.8) * Math.PI) * 0.9;
  return (
    <group position={pos} rotation={[0, 0, lt * 3]} scale={[s, s, s]}>
      <Caixa t={[1.2, 0.12, 0.05]} cor="#ffffff" emissivo="#ffffff" />
      <Caixa t={[0.12, 1.2, 0.05]} cor="#ffffff" emissivo="#ffffff" />
    </group>
  );
}

// ---------- roteiro ----------
// [início (s), câmera, pose do dev, quem fala, legenda, destaque?, pra onde o dev olha]
// olhar: 'cam' (de frente), 'ponte' (vira pra ponte e a gente vê por cima do ombro)
export const PLANOS = [
  [0, 'geral', 'apontar', 'dev', 'Codex, faz uma ponte até o outro lado.'],
  [2.2, 'robo', 'parado', 'codex', 'FEITO! Em 0,8 segundo!'],
  [3.8, 'ombro', 'parado', 'dev', 'Opa. Valeu, Codex...', false, 'ponte'],
  [5.4, 'ombro', 'parado', 'dev', '', false, 'ponte'],
  [7.0, 'closeDev', 'facepalm', 'dev', '...tu fez uma ponte de PAPELÃO, caralho?'],
  [9.2, 'robo', 'parado', 'codex', 'Ops! Quer que eu faça outra?'],
  [10.8, 'closeDev', 'surtar', 'dev', 'NÃO. Claude, faz tu.', true],
  [12.4, 'polvo', 'parado', 'claude', 'Antes: até onde ela vai?'],
  [13.9, 'closeDev', 'apontar', 'dev', 'Até o outro lado. É uma PONTE.'],
  [15.5, 'polvo', 'parado', 'claude', 'Quanto peso ela tem que aguentar?'],
  [17.1, 'closeDev', 'parado', 'dev', 'Um dev, um café e um surto.'],
  [18.7, 'roboZoom', 'parado', 'codex', 'EU JÁ TERIA TERMINADO!', true],
  [20.0, 'closeDev', 'apontar', 'dev', 'E ela já teria CAÍDO, porra.'],
  [21.6, 'polvo', 'parado', 'claude', 'Tu vai atravessar de noite?'],
  [23.0, 'closeDev', 'facepalm', 'dev', 'Sempre. Eu não tenho vida.'],
  [27.3, 'polvo', 'parado', 'claude', 'Fechou. Agora sim: fazendo direito.'],
  [29.0, 'obraPilares', 'parado', 'claude', 'Pilares primeiro.', false, 'ponte'],
  [30.5, 'obraCabos', 'parado', 'claude', 'Cabos de sustentação.', false, 'ponte'],
  [32.0, 'obraTabuas', 'parado', 'claude', 'Tábua por tábua.', false, 'ponte'],
  [34.6, 'obraCorrimao', 'parado', 'claude', 'Corrimão, pra ninguém cair.', false, 'ponte'],
  [36.0, 'obraLuz', 'parado', 'claude', 'E luz, pra tu ver de noite.', false, 'ponte'],
  [38.0, 'ombro', 'parado', 'dev', '...caralho. Que ponte linda.', false, 'ponte'],
  [39.6, 'atravessa', 'andar', 'dev', ''],
  [42.6, 'chegou', 'parado', 'dev', '...funcionou, porra.'],
  [44.2, 'roboChegou', 'parado', 'codex', 'Precisa de ajuda com mais alguma coisa?'],
  [46.2, 'closeDevLa', 'surtar', 'dev', 'VAI PRO CARALHO, CODEX.', true],
  [47.6, 'chute', 'chute', 'dev', ''],
];
const T = {
  pontRuimNasce: 2.6, ponteRuimCai: 5.6,
  linda: { pilares: [29.1, 30.3], cabos: [30.6, 31.9], tabuas: [32.1, 34.4], corrimao: [34.7, 35.9], luz: [36.1, 37.6] },
  atravessa: [39.6, 42.6],
  roboVolta: 44.2,
  desce: [47.6, 48.2], // o Codex desce na frente do pé
  chute: [48.2, 49.4], // perna: carrega, chuta, volta (impacto em ~48.7)
};
const IMPACTO = T.chute[0] + 0.5 * (T.chute[1] - T.chute[0]);

// posições fixas
const POS_ROBO = [1.25, 2.2, -0.8];
const POS_POLVO = [-1.25, 2.3, -0.8];
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const suave = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };

// ---------- dublagem: re-cronometra os planos pelo tamanho de cada áudio ----------
// dub = { falas: [{ plano, audio, duracao }] } (public/render/ponte/dub.json, gerado pelo dublar-ponte.bat).
// Plano só de diálogo fica do tamanho da fala; plano com obra/evento pode encurtar até 75% (fica mais ágil).
const PROTEGIDO = (i) => i === 1 || /^obra|^ombro|^atravessa|^chute/.test(PLANOS[i][1]);
export function calcularTempos(dub) {
  const porPlano = Object.fromEntries((dub?.falas ?? []).map((f) => [f.plano, f]));
  const N = PLANOS.map((p, i) => (i + 1 < PLANOS.length ? PLANOS[i + 1][0] : DURACAO_3D) - p[0]);
  const R = N.map((n, i) => {
    const f = porPlano[i];
    if (!f || !PLANOS[i][4]) return PROTEGIDO(i) ? n * 0.8 : n;
    return Math.max(f.duracao + 0.12, PROTEGIDO(i) ? n * 0.75 : 0.7);
  });
  const RS = [];
  R.reduce((acc, r, i) => { RS[i] = acc; return acc + r; }, 0);
  const total = RS.at(-1) + R.at(-1);
  // tempo real -> tempo "nominal" (o que as animações usam)
  const paraNominal = (tr) => {
    const i = Math.max(0, RS.findLastIndex((x) => tr >= x));
    return { tn: PLANOS[i][0] + (tr - RS[i]) * (N[i] / R[i]), i, localReal: tr - RS[i] };
  };
  // tempo nominal -> tempo real (pra colocar os efeitos sonoros no lugar certo)
  const paraReal = (tn) => {
    const i = Math.max(0, PLANOS.findLastIndex((p) => tn >= p[0]));
    return RS[i] + (tn - PLANOS[i][0]) * (R[i] / N[i]);
  };
  return { porPlano, RS, total, paraNominal, paraReal };
}

// Efeitos sonoros no tempo nominal (viram tempo real pela dublagem).
function efeitos() {
  const L = T.linda;
  const lista = [
    [T.pontRuimNasce, 'whoosh', 0.6], [T.pontRuimNasce + 0.05, 'glitch', 0.35],
    [T.ponteRuimCai, 'crack', 0.9], [T.ponteRuimCai + 0.05, 'impacto', 0.5],
    [10.8, 'impacto', 0.45], [18.7, 'glitch', 0.4], [46.2, 'impacto', 0.5],
    [L.pilares[0], 'pedra', 0.8], [L.pilares[0] + 0.3, 'pedra', 0.6], [L.cabos[0], 'riser', 0.35],
    [T.roboVolta, 'whoosh', 0.55], [T.desce[0], 'whoosh', 0.3],
    [IMPACTO, 'chute', 0.95], [IMPACTO, 'soco', 0.6], [IMPACTO + 2.0, 'ding', 0.6],
  ];
  // cada tábua encaixando
  const passo = (L.tabuas[1] - L.tabuas[0]) / N_LINDA;
  for (let i = 0; i < N_LINDA; i++) lista.push([L.tabuas[0] + i * passo + 0.45, 'toc', 0.45]);
  for (let k = 0; k < 6; k++) lista.push([L.corrimao[0] + k * 0.2, 'toc', 0.25]);
  for (let k = 0; k < 5; k++) lista.push([L.luz[0] + k * 0.3, 'acende', 0.45]);
  lista.push([L.luz[1] - 0.2, 'brilho', 0.5]);
  for (let tt = T.atravessa[0] + 0.15; tt < T.atravessa[1]; tt += 0.34) lista.push([tt, 'passo', 0.35]);
  return lista;
}

export const Teste3D = ({ dub = null }) => {
  const frameReal = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const tempos = useMemo(() => calcularTempos(dub), [dub]);
  const { tn, i: idx, localReal } = tempos.paraNominal(frameReal / fps);
  const t = tn;
  const frame = Math.round(t * fps);
  const [ini, cam, pose, quem, legenda, destaque, olha] = PLANOS[idx];
  const anterior = idx > 0 ? PLANOS[idx - 1] : PLANOS[0];
  const local = t - ini;
  const fim = idx + 1 < PLANOS.length ? PLANOS[idx + 1][0] : DURACAO_3D;
  const falaDub = tempos.porPlano[idx];
  const duracaoFala = falaDub ? falaDub.duracao : Math.min(fim - ini - 0.15, 0.2 + (legenda?.split(' ').length ?? 0) * 0.26);
  const boca = (q) => (quem === q && legenda && localReal > 0.05 && localReal < duracaoFala ? Math.abs(Math.sin(localReal * 15)) : 0);

  // dev: passinho na ponte do Codex, depois atravessa a ponte boa
  const passinho = interpolate(t, [3.9, 4.6, 5.9, 6.5], [0, -0.35, -0.35, 0.05], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const zDev = t < T.atravessa[0] ? passinho : interpolate(t, T.atravessa, [0, OUTRO_LADO - 3.5], { extrapolateRight: 'clamp' });
  const andando = t >= T.atravessa[0] && t < T.atravessa[1];
  const devLa = t >= T.atravessa[0];
  const susto = t > T.ponteRuimCai && t < T.ponteRuimCai + 0.5 ? Math.sin(((t - T.ponteRuimCai) / 0.5) * Math.PI) * 0.25 : 0;
  // pra onde o corpo do dev vira (suave): de frente, pra ponte (de costas pra câmera) ou andando
  const viradoDe = (plano) => (plano[6] === 'ponte' || plano[2] === 'andar' ? Math.PI : 0);
  const virado = viradoDe(anterior) + (viradoDe(PLANOS[idx]) - viradoDe(anterior)) * suave(local / 0.45);

  // Codex
  let posRobo = POS_ROBO;
  let giroRobo = 0;
  let escalaRobo = 1;
  if (t >= T.linda.pilares[0] - 0.6 && t < T.roboVolta) posRobo = lerp3(POS_ROBO, [3.6, 2.8, -2.2], suave((t - (T.linda.pilares[0] - 0.6)) / 0.6));
  const zLa = OUTRO_LADO - 3.5;
  if (t >= T.roboVolta) {
    const chegada = spring({ frame: frame - Math.round(T.roboVolta * fps), fps, config: { damping: 11, stiffness: 120 } });
    posRobo = lerp3([4, 4, OUTRO_LADO + 3], [1.35, 2.1, zLa + 0.2], chegada);
  }
  if (t >= T.desce[0]) posRobo = lerp3([1.35, 2.1, zLa + 0.2], [-0.16, 0.42, zLa + 0.62], suave((t - T.desce[0]) / (T.desce[1] - T.desce[0])));
  if (t >= T.desce[0]) escalaRobo = 1 - 0.45 * suave((t - T.desce[0]) / (T.desce[1] - T.desce[0]));
  if (t >= IMPACTO) {
    // tiro de meta: sobe em arco, rodando, e some no céu
    const lt = t - IMPACTO;
    posRobo = [-0.16 - lt * 6, 0.42 + lt * 9 - 0.5 * 3 * lt * lt, zLa + 0.62 + lt * 0.8];
    giroRobo = lt * 16;
  }
  const sumiu = t >= IMPACTO + 2.1;

  // Claude: durante a obra, flutua por cima do que está fazendo
  let posPolvo = devLa ? [-1.7, 2.4, t >= T.desce[0] ? OUTRO_LADO - 7 : OUTRO_LADO - 4.4] : POS_POLVO;
  const L = T.linda;
  if (t >= L.pilares[0] - 0.5 && t < T.atravessa[0]) {
    let alvo;
    if (t < L.cabos[0]) alvo = [-0.4, 2.8, BEIRA - 0.5];
    else if (t < L.tabuas[0]) alvo = [-0.4, 3.0, BEIRA - 0.5 - (COMP - 1) * progresso(t, L.cabos)];
    else if (t < L.corrimao[0]) alvo = [-0.3, 1.9, BEIRA - 0.6 - (COMP - 1.2) * progresso(t, L.tabuas)];
    else if (t < L.luz[0]) alvo = [-0.3, 2.0, OUTRO_LADO + 0.8 + (COMP - 1.6) * (1 - progresso(t, L.corrimao))];
    else alvo = [-1.0, 2.3, BEIRA - 1.0];
    const entra = suave((t - (L.pilares[0] - 0.5)) / 0.5);
    posPolvo = lerp3(POS_POLVO, alvo, entra);
  }
  const olharDev = quem === 'codex' ? 0.6 : quem === 'claude' && olha !== 'ponte' ? -0.6 : 0;

  // câmeras
  const orbita = progresso(t, [L.luz[0] - 0.1, L.luz[1] + 0.5]);
  const ang = 1.25 - orbita * 1.0;
  const alvoRoboVoo = sumiu ? [-12.8, 12.7, zLa + 2.3] : posRobo;
  const cams = {
    geral: { pos: [0, 3.0, 7.2], alvo: [0, 1.5, -1.2] },
    robo: { pos: [POS_ROBO[0] + 1.6, 2.8, 2.9], alvo: [POS_ROBO[0], POS_ROBO[1] + 0.1, POS_ROBO[2]] },
    roboZoom: { pos: [POS_ROBO[0] + 0.9, 2.6, 1.4], alvo: [POS_ROBO[0], POS_ROBO[1] + 0.25, POS_ROBO[2]] },
    polvo: { pos: [POS_POLVO[0] - 1.6, 2.9, 2.9], alvo: [POS_POLVO[0], POS_POLVO[1] + 0.1, POS_POLVO[2]] },
    ombro: { pos: [0.9, 2.5, 2.9], alvo: [0, 0.6, -4.5] },
    closeDev: { pos: [0.6, 2.3, 3.6], alvo: [0, 1.75, 0] },
    obraPilares: { pos: [3.0, 3.6, 3.2], alvo: [0, 0.8, MEIO + 0.5] },
    obraCabos: { pos: [-2.8, 4.2, 2.4], alvo: [0, 1.0, MEIO] },
    obraTabuas: { pos: [1.7, 4.6, 1.4], alvo: [posPolvo[0], 0.2, posPolvo[2] - 0.6] },
    obraCorrimao: { pos: [0.3, 1.35, BEIRA - 0.5], alvo: [0, 0.8, OUTRO_LADO] },
    obraLuz: { pos: [Math.sin(ang) * 6.5, 4.2, MEIO + Math.cos(ang) * 6.5], alvo: [0, 0.5, MEIO] },
    atravessa: { pos: [2.2, 3.4, zDev + 5], alvo: [0, 1.0, zDev - 2] },
    chegou: { pos: [0.6, 2.3, zLa + 3.0], alvo: [0, 1.75, zLa] },
    roboChegou: { pos: [-0.2, 2.6, zLa + 3.2], alvo: [0.6, 1.9, zLa + 0.2] },
    closeDevLa: { pos: [0.6, 2.3, zLa + 3.0], alvo: [0, 1.75, zLa] },
    // chute visto de lado; depois do impacto a câmera vira pra acompanhar o Codex subindo
    chute: t < IMPACTO
      ? { pos: [3.8, 1.4, zLa + 0.6], alvo: [0, 0.9, zLa + 0.4] }
      : { pos: [3.8 + suave((t - IMPACTO) / 0.8) * 1.5, 1.4, zLa + 0.6], alvo: lerp3([0, 0.9, zLa + 0.4], [-12.8, 12.7, zLa + 2.3], 0.45 * suave((t - IMPACTO) / 0.7)) },
  };
  const base = cams[cam];
  const empurra = 0.35 * suave(local / 2.2) + (destaque ? 0.9 * spring({ frame: frame - Math.round(ini * fps), fps, config: { damping: 9, stiffness: 160 } }) : 0);
  const dir = [base.alvo[0] - base.pos[0], base.alvo[1] - base.pos[1], base.alvo[2] - base.pos[2]];
  const comp = Math.hypot(...dir);
  const desaba = t > T.ponteRuimCai && t < T.ponteRuimCai + 1.4 ? (1 - (t - T.ponteRuimCai) / 1.4) : 0;
  const pancada = t > IMPACTO && t < IMPACTO + 0.4 ? (1 - (t - IMPACTO) / 0.4) : 0;
  const forca = (pose === 'surtar' ? 0.05 : 0) + desaba * 0.12 + pancada * 0.15;
  const mao = [Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.9 + 1) * 0.02, 0];
  const pos = [
    base.pos[0] + (dir[0] / comp) * empurra + Math.sin(t * 47) * forca + mao[0],
    base.pos[1] + (dir[1] / comp) * empurra + Math.sin(t * 53 + 2) * forca * 0.6 + mao[1],
    base.pos[2] + (dir[2] / comp) * empurra,
  ];

  const entra = spring({ frame: frame - Math.round(ini * fps), fps, config: { damping: 10, stiffness: 180 } });
  const corLegenda = quem === 'dev' ? (destaque ? '#ff5a4a' : '#ffffff') : quem === 'codex' ? C.roboLed : '#ffc08a';
  const flash = (t > T.ponteRuimCai + 0.05 && t < T.ponteRuimCai + 0.35 ? 0.35 * (1 - (t - T.ponteRuimCai - 0.05) / 0.3) : 0)
    + (t > IMPACTO && t < IMPACTO + 0.2 ? 0.45 * (1 - (t - IMPACTO) / 0.2) : 0);
  const zCena = devLa ? OUTRO_LADO - 1 : -1;
  const chuteK = t >= T.chute[0] ? Math.min(1.2, (t - T.chute[0]) / (T.chute[1] - T.chute[0])) : null;
  const origemTabua = [posPolvo[0], posPolvo[1] - 0.3, posPolvo[2]];
  const ono = (texto, inicio, cor, rot, top = 360) => (t > inicio && t < inicio + 1.1 ? (
    <div style={{ position: 'absolute', top, width: '100%', textAlign: 'center', fontFamily: ANTON, fontSize: 150, color: cor,
      transform: `rotate(${rot}deg) scale(${spring({ frame: frame - Math.round(inicio * fps), fps, config: { damping: 8 } })})`,
      WebkitTextStroke: '10px #1a1a1a', paintOrder: 'stroke fill', textShadow: '0 10px 0 #1a1a1a' }}>{texto}</div>
  ) : null);

  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, #0a1033 0%, #1c2a66 55%, #34478f 100%)' }}>
      <ThreeCanvas width={width} height={height} shadows camera={{ fov: 50 }}>
        <fog attach="fog" args={['#26356f', 16, 55]} />
        <hemisphereLight args={['#b8c8ff', '#3a4a36', 1.5]} />
        <ambientLight intensity={0.45} color="#d0d8ff" />
        <directionalLight position={[-6, 12, 8]} intensity={2.3} color="#dfe7ff" castShadow shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={14} shadow-camera-bottom={-14} />
        <directionalLight position={[4, 6, -12]} intensity={1.8} color="#7d9cff" />
        <pointLight position={[pos[0], pos[1] + 1, pos[2]]} intensity={22} distance={14} decay={2} color="#ffd2a8" />
        <pointLight position={[posPolvo[0], posPolvo[1], posPolvo[2] + 0.6]} intensity={3} distance={3.5} decay={2} color="#ff9a4a" />
        {!sumiu && <pointLight position={[posRobo[0], posRobo[1], posRobo[2] + 0.6]} intensity={3} distance={3.5} decay={2} color="#5fd3ff" />}
        <Camera pos={pos} alvo={base.alvo} />
        <Cenario />
        <Vagalumes t={t} centroZ={zCena} />
        <PonteRuim t={t} nasce={T.pontRuimNasce} cai={T.ponteRuimCai} />
        <PonteLinda t={t} fases={T.linda} origemTabua={origemTabua} />
        <Particulas t={t} inicio={T.pontRuimNasce} dura={0.8} n={40} semente={3} cor="#7ff0ff" tamanho={0.07} espalha={0.6} sobe={1.2}
          origem={(k) => [(k - 0.5) * 1.2, 0.1, zTabua(Math.floor(k * N_TABUAS))]} />
        <Poeira t={t} inicio={T.ponteRuimCai} />
        <Particulas t={t} inicio={T.ponteRuimCai} dura={0.9} n={30} semente={4} cor="#9b7b52" tamanho={0.09} espalha={2.4} sobe={2.2} gravidade={9}
          origem={(k) => [(k - 0.5) * 1.3, 0, zTabua(Math.floor(k * N_TABUAS))]} />
        {/* faíscas: pilares subindo, cabos, cada tábua encaixando, lanternas acendendo */}
        <Particulas t={t} inicio={L.pilares[0]} dura={1.0} n={30} semente={7} cor="#ffd08a" tamanho={0.06} espalha={1.4} sobe={2}
          origem={(k) => [k < 0.5 ? -0.95 : 0.95, 0.2, k % 0.5 < 0.25 ? BEIRA + 0.15 : OUTRO_LADO - 0.15]} />
        <Particulas t={t} inicio={L.tabuas[0] + 0.4} dura={L.tabuas[1] - L.tabuas[0]} n={70} semente={6} cor="#ffb35a" tamanho={0.06} espalha={1.2} sobe={1.4} gravidade={3}
          origem={(k) => [(k - 0.5) * 1.5, 0.05, zLinda(Math.floor(k * N_LINDA))]} />
        <Particulas t={t} inicio={L.luz[0]} dura={L.luz[1] - L.luz[0]} n={40} semente={8} cor="#ffe7a0" tamanho={0.05} espalha={0.8} sobe={1.6}
          origem={(k) => [k < 0.5 ? -0.95 : 0.95, 1.0, BEIRA - 0.2 - (k % 0.5) * 2 * (COMP - 0.4)]} />
        {/* bicuda: estouro no pé */}
        <Particulas t={t} inicio={IMPACTO} dura={0.15} n={26} semente={9} cor="#7ff0ff" tamanho={0.08} espalha={3} sobe={3}
          origem={() => [-0.16, 0.45, zLa + 0.62]} />
        <Devputo p={[0, susto, zDev]} pose={andando ? 'andar' : pose} poseDe={anterior[2]} mistura={local / 0.28} fala={boca('dev')}
          raiva={pose === 'surtar' || pose === 'chute' ? 1 : cam === 'chegou' || (cam === 'ombro' && t > 38) ? 0.15 : 0.6} t={t}
          olhar={andando || olha === 'ponte' ? 0 : olharDev} virado={virado} inclina={cam === 'chegou' ? Math.sin(t * 2) * 0.05 : 0}
          chute={chuteK} />
        {!sumiu && <Robo p={posRobo} t={t} fala={boca('codex')} olhar={-0.4} giro={giroRobo} escala={escalaRobo} />}
        <Estrelinha t={t} inicio={IMPACTO + 2.0} pos={alvoRoboVoo} />
        <Polvo p={posPolvo} t={t} fala={boca('claude') || (t > L.pilares[0] && t < L.luz[1] ? 0.5 : 0)} olhar={olha === 'ponte' ? 0.9 : 0.4} />
      </ThreeCanvas>

      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(0,0,10,0.55) 100%)', pointerEvents: 'none' }} />
      {/* áudio: dublagem de cada fala, efeitos e trilha */}
      {dub && dub.falas.map((f) => (
        <Sequence key={`v${f.plano}`} from={Math.round(tempos.RS[f.plano] * fps)}>
          <Audio src={staticFile(f.audio)} volume={f.volume ?? 1} playbackRate={f.velocidade ?? 1} />
        </Sequence>
      ))}
      {dub && efeitos().map(([tt, som, vol], k) => (
        <Sequence key={`s${k}`} from={Math.round(tempos.paraReal(tt) * fps)} durationInFrames={Math.round(2 * fps)}>
          <Audio src={staticFile(`sons/${som}.wav`)} volume={vol * 0.65} />
        </Sequence>
      ))}
      {dub?.trilha && (
        <Audio src={staticFile(dub.trilha)} loop volume={(f) => {
          const tr = f / fps;
          const { i } = tempos.paraNominal(tr);
          const montagem = /^obra/.test(PLANOS[i][1]) || PLANOS[i][1] === 'atravessa';
          const falando = Boolean(tempos.porPlano[i]) && tr - tempos.RS[i] < tempos.porPlano[i].duracao;
          const fade = Math.min(1, (tempos.total - tr) / 1.2, tr / 0.6);
          return Math.max(0, fade) * (montagem ? 0.16 : falando ? 0.05 : 0.1);
        }} />
      )}
      {flash > 0 && <AbsoluteFill style={{ backgroundColor: `rgba(255,255,255,${flash})` }} />}
      {ono('CRACK', T.ponteRuimCai + 0.05, '#ffe066', -8)}
      {ono('PLOFT', IMPACTO, '#7ff0ff', 6, 330)}
      {t > IMPACTO + 0.9 && (
        <div style={{ position: 'absolute', bottom: 520, width: '100%', textAlign: 'center', fontFamily: ANTON, fontSize: 92, color: '#ffffff',
          transform: `scale(${spring({ frame: frame - Math.round((IMPACTO + 0.9) * fps), fps, config: { damping: 9 } })})`,
          WebkitTextStroke: '4px #000', paintOrder: 'stroke fill', textShadow: '0 6px 0 #000' }}>TIRO DE META.</div>
      )}
      {legenda && (
        <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 520 }}>
          <div style={{ transform: `scale(${0.7 + entra * 0.3}) rotate(${(1 - entra) * (quem === 'dev' ? -4 : 4)}deg)`, opacity: Math.min(1, entra * 1.5), maxWidth: 920, textAlign: 'center',
            fontFamily: ANTON, fontSize: destaque ? 92 : 70, lineHeight: 1.08, color: corLegenda, textTransform: 'uppercase',
            WebkitTextStroke: destaque ? '4px #000' : '0', paintOrder: 'stroke fill',
            textShadow: '0 6px 0 #000, 0 0 22px rgba(0,0,0,.85)' }}>
            {quem !== 'dev' && <div style={{ fontSize: 40, opacity: 0.85 }}>{quem}</div>}
            {legenda}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
