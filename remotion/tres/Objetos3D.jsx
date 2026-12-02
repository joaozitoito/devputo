// Objetos 3D da capa: brinquedos de plástico brilhante, modelados aqui (nada de asset de terceiro).
// A capa mostra um deles gigante no meio; o emoji que o roteirista escolhe decide qual.
import React, { useLayoutEffect, useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const OBJETO_3D = {
  '💻': 'notebook', '📱': 'celular', '🚀': 'foguete', '🤖': 'robo', '🐛': 'bug', '💸': 'dinheiro', '💰': 'dinheiro',
  '☕': 'cafe', '⏰': 'relogio', '📶': 'wifi', '🗄️': 'banco', '🔑': 'chave', '🎮': 'controle', '📊': 'planilha', '🎓': 'capelo',
};

// material de brinquedo: plástico com verniz
const M = ({ c, e, ei = 1.2, r = 0.35 }) => (
  <meshPhysicalMaterial color={c} roughness={r} clearcoat={1} clearcoatRoughness={0.15} emissive={e ?? '#000'} emissiveIntensity={e ? ei : 0} />
);
const Caixa = ({ a = [1, 1, 1], raio = 0.08, c, e, ei, p, rot }) => {
  const g = useMemo(() => new RoundedBoxGeometry(a[0], a[1], a[2], 4, Math.min(raio, Math.min(...a) / 2.01)), [a[0], a[1], a[2], raio]);
  return <mesh geometry={g} position={p} rotation={rot} castShadow><M c={c} e={e} ei={ei} /></mesh>;
};
const Cil = ({ r = 0.5, r2, h = 1, c, e, ei, p, rot, seg = 40 }) => (
  <mesh position={p} rotation={rot} castShadow><cylinderGeometry args={[r2 ?? r, r, h, seg]} /><M c={c} e={e} ei={ei} /></mesh>
);
const Bola = ({ r = 0.2, c, e, ei, p, s }) => (
  <mesh position={p} scale={s} castShadow><sphereGeometry args={[r, 32, 24]} /><M c={c} e={e} ei={ei} /></mesh>
);
const Anel = ({ r = 0.5, t = 0.1, arco = Math.PI * 2, c, e, ei, p, rot }) => (
  <mesh position={p} rotation={rot} castShadow><torusGeometry args={[r, t, 20, 60, arco]} /><M c={c} e={e} ei={ei} /></mesh>
);

const LINHAS = [[0.9, '#7CFF9B'], [0.6, '#FFD84A'], [1.1, '#7CFF9B'], [0.45, '#FF6B9A'], [0.8, '#7CFF9B'], [0.55, '#8AB4FF']];

const MODELOS = {
  notebook: () => (
    <group position={[0, -0.6, 0]} scale={1.25}>
      <Caixa a={[2.6, 0.16, 1.7]} c="#3a3f4b" />
      <Caixa a={[2.2, 0.03, 0.9]} c="#23262e" p={[0, 0.09, -0.2]} />
      <Caixa a={[0.8, 0.02, 0.45]} c="#2c3038" p={[0, 0.09, 0.55]} />
      <group position={[0, 0.08, -0.85]} rotation={[-0.32, 0, 0]}>
        <Caixa a={[2.6, 1.7, 0.12]} c="#3a3f4b" p={[0, 0.85, 0]} />
        <Caixa a={[2.35, 1.45, 0.02]} c="#0d1410" e="#0b2a16" ei={1} p={[0, 0.85, 0.065]} />
        {LINHAS.map(([w, cor], i) => (
          <Caixa key={i} a={[w * 1.6, 0.09, 0.02]} raio={0.04} c={cor} e={cor} ei={1.6} p={[-1.0 + (w * 1.6) / 2 + (i % 3 === 1 ? 0.2 : 0), 1.4 - i * 0.19, 0.08]} />
        ))}
      </group>
    </group>
  ),
  celular: () => {
    const cores = ['#FF5A5A', '#FFC93C', '#4ADE80', '#38BDF8', '#A78BFA', '#FB7185', '#F97316', '#22D3EE', '#FACC15', '#34D399', '#818CF8', '#F472B6'];
    return (
      <group>
        <Caixa a={[1.5, 2.9, 0.22]} raio={0.22} c="#1f2430" />
        <Caixa a={[1.32, 2.62, 0.02]} raio={0.12} c="#0e1a35" e="#13306b" ei={0.8} p={[0, 0, 0.115]} />
        <Caixa a={[0.4, 0.08, 0.03]} raio={0.04} c="#000" p={[0, 1.23, 0.12]} />
        {cores.map((c, i) => <Caixa key={i} a={[0.26, 0.26, 0.06]} raio={0.07} c={c} e={c} ei={0.5} p={[-0.45 + (i % 4) * 0.3, 0.75 - Math.floor(i / 4) * 0.36, 0.14]} />)}
        <Caixa a={[1.0, 0.32, 0.05]} raio={0.1} c="#ffffff" e="#ffffff" ei={0.3} p={[0, -0.75, 0.14]} />
      </group>
    );
  },
  foguete: () => (
    <group rotation={[0, 0, -0.55]} scale={1.1}>
      <Cil r={0.48} r2={0.48} h={1.7} c="#f4f4f7" />
      <mesh position={[0, 1.25, 0]} castShadow><coneGeometry args={[0.48, 0.8, 40]} /><M c="#ff3b3b" /></mesh>
      <Anel r={0.24} t={0.06} c="#c9ced8" p={[0, 0.35, 0.44]} />
      <mesh position={[0, 0.35, 0.47]}><circleGeometry args={[0.22, 32]} /><M c="#3bb3ff" e="#1d6dff" ei={0.6} /></mesh>
      {[0, 1, 2].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI * 2) / 3, 0]}>
          <Caixa a={[0.08, 0.7, 0.55]} raio={0.03} c="#ff3b3b" p={[0, -0.7, 0.62]} rot={[0.25, 0, 0]} />
        </group>
      ))}
      <Cil r={0.32} r2={0.4} h={0.2} c="#59606d" p={[0, -0.95, 0]} />
      <mesh position={[0, -1.45, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.34, 0.9, 32]} /><M c="#ffb02e" e="#ff7a00" ei={2.5} /></mesh>
      <mesh position={[0, -1.3, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.2, 0.5, 32]} /><M c="#fff3b0" e="#ffe066" ei={3} /></mesh>
    </group>
  ),
  robo: () => (
    <group>
      <Caixa a={[2.0, 1.6, 1.4]} raio={0.3} c="#9aa6b8" />
      <Caixa a={[1.6, 0.9, 0.05]} raio={0.15} c="#1b2030" p={[0, 0.1, 0.71]} />
      <Bola r={0.2} c="#5cf2ff" e="#00e1ff" ei={2.2} p={[-0.4, 0.2, 0.74]} s={[1, 1.15, 0.5]} />
      <Bola r={0.2} c="#5cf2ff" e="#00e1ff" ei={2.2} p={[0.4, 0.2, 0.74]} s={[1, 1.15, 0.5]} />
      {[-0.3, -0.1, 0.1, 0.3].map((x) => <Caixa key={x} a={[0.12, 0.14, 0.04]} raio={0.03} c="#e8ecf4" p={[x, -0.22, 0.74]} />)}
      <Cil r={0.05} h={0.5} c="#59606d" p={[0, 1.05, 0]} />
      <Bola r={0.16} c="#ff3b3b" e="#ff2020" ei={1.5} p={[0, 1.35, 0]} />
      <Cil r={0.28} h={0.25} c="#ff8a00" p={[-1.1, 0, 0]} rot={[0, 0, Math.PI / 2]} />
      <Cil r={0.28} h={0.25} c="#ff8a00" p={[1.1, 0, 0]} rot={[0, 0, Math.PI / 2]} />
    </group>
  ),
  bug: () => (
    <group rotation={[0.5, 0, 0]} scale={0.85} position={[0, -0.25, 0]}>
      <Bola r={0.9} c="#4ade80" s={[0.85, 1.15, 0.6]} p={[0, -0.25, 0]} />
      <Caixa a={[0.04, 1.9, 0.06]} raio={0.02} c="#14532d" p={[0, -0.25, 0.54]} />
      {[[-0.35, -0.1], [0.3, -0.5], [-0.3, -0.75], [0.35, 0.15]].map(([x, y], i) => <Bola key={i} r={0.11} c="#14532d" p={[x, y, 0.5]} s={[1, 1, 0.4]} />)}
      <Bola r={0.48} c="#1f2937" p={[0, 0.95, 0.1]} />
      <Bola r={0.13} c="#fff" p={[-0.2, 1.05, 0.5]} /><Bola r={0.13} c="#fff" p={[0.2, 1.05, 0.5]} />
      <Bola r={0.06} c="#000" p={[-0.2, 1.05, 0.62]} /><Bola r={0.06} c="#000" p={[0.2, 1.05, 0.62]} />
      {[-1, 1].map((s) => <Cil key={s} r={0.03} h={0.7} c="#1f2937" p={[s * 0.3, 1.6, 0]} rot={[0, 0, -s * 0.5]} />)}
      {[-1, 1].map((s) => <Bola key={s} r={0.08} c="#ff3b3b" e="#ff2020" ei={1} p={[s * 0.48, 1.92, 0]} />)}
      {[-1, 1].flatMap((s) => [0.3, -0.25, -0.8].map((y) => <Cil key={`${s}${y}`} r={0.05} h={0.8} c="#1f2937" p={[s * 0.95, y, -0.05]} rot={[0, 0, s * (1.2 + y * 0.4)]} />))}
    </group>
  ),
  dinheiro: () => (
    <group rotation={[0.35, 0, 0]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} position={[(i % 2) * 0.08 - 0.04, -0.7 + i * 0.17, 0]} rotation={[0, (i % 3) * 0.08 - 0.08, 0]}>
          <Caixa a={[2.4, 0.14, 1.2]} raio={0.03} c="#4caf50" />
          <Caixa a={[0.5, 0.02, 0.5]} raio={0.2} c="#2e7d32" p={[0, 0.08, 0]} />
          <Caixa a={[0.8, 0.16, 0.2]} raio={0.03} c="#f4e4a6" p={[0, 0, 0]} />
        </group>
      ))}
      {[[-1.1, 0.55, 0.7], [1.0, 0.75, 0.6], [0.2, 0.9, 0.9]].map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]} rotation={[1.2 + i * 0.3, 0.4 * i, 0.2]}>
          <Cil r={0.36} h={0.1} c="#ffc93c" e="#a36b00" ei={0.4} />
          <Cil r={0.24} h={0.12} c="#ffdb6e" />
        </group>
      ))}
    </group>
  ),
  cafe: () => (
    <group position={[0, -0.35, 0]}>
      <Cil r={0.9} r2={1.0} h={1.8} c="#f6f2ea" />
      <Cil r={0.92} r2={0.92} h={0.05} c="#4a2a14" p={[0, 0.88, 0]} />
      <Anel r={0.5} t={0.14} arco={Math.PI} c="#f6f2ea" p={[1.0, 0, 0]} rot={[0, 0, -Math.PI / 2]} />
      <Caixa a={[1.2, 0.5, 0.05]} raio={0.1} c="#ff5a5a" p={[0, 0.1, 0.95]} />
      {[0, 1, 2].map((i) => <Bola key={i} r={0.22 - i * 0.04} c="#ffffff" e="#ffffff" ei={0.3} p={[Math.sin(i * 2) * 0.2, 1.15 + i * 0.3, 0]} s={[1, 1.3, 1]} />)}
    </group>
  ),
  relogio: () => (
    <group>
      <Cil r={1.05} h={0.6} c="#ff3b3b" rot={[Math.PI / 2, 0, 0]} />
      <mesh position={[0, 0, 0.31]}><circleGeometry args={[0.88, 48]} /><M c="#fffaf0" /></mesh>
      {Array.from({ length: 12 }, (_, i) => <Caixa key={i} a={[0.06, 0.16, 0.03]} raio={0.02} c="#333" p={[Math.sin((i * Math.PI) / 6) * 0.72, Math.cos((i * Math.PI) / 6) * 0.72, 0.33]} rot={[0, 0, -(i * Math.PI) / 6]} />)}
      <Caixa a={[0.09, 0.5, 0.04]} raio={0.03} c="#111" p={[0.12, 0.2, 0.36]} rot={[0, 0, -0.6]} />
      <Caixa a={[0.07, 0.7, 0.04]} raio={0.03} c="#ff3b3b" p={[-0.18, 0.28, 0.38]} rot={[0, 0, 0.6]} />
      <Bola r={0.08} c="#111" p={[0, 0, 0.4]} />
      {[-1, 1].map((s) => <Bola key={s} r={0.42} c="#ffc93c" s={[1, 1, 0.8]} p={[s * 0.68, 1.0, 0]} />)}
      {[-1, 1].map((s) => <Cil key={s} r={0.05} h={0.6} c="#59606d" p={[s * 0.55, -1.1, 0]} rot={[0, 0, s * 0.5]} />)}
    </group>
  ),
  wifi: () => (
    <group position={[0, -0.6, 0]}>
      {[0.55, 1.05, 1.55].map((r, i) => <Anel key={r} r={r} t={0.16} arco={Math.PI / 2} c="#4aa8ff" e="#2b7bff" ei={1.4 - i * 0.2} rot={[0, 0, Math.PI / 4]} />)}
      <Bola r={0.24} c="#4aa8ff" e="#2b7bff" ei={1.6} />
    </group>
  ),
  banco: () => (
    <group>
      {[-0.85, 0, 0.85].map((y, i) => (
        <group key={y} position={[0, y, 0]}>
          <Cil r={1.05} h={0.7} c={['#3b82f6', '#2563eb', '#1d4ed8'][i]} />
          <Cil r={1.07} h={0.08} c="#93c5fd" p={[0, 0.35, 0]} />
          <Bola r={0.09} c="#4ade80" e="#22c55e" ei={2} p={[0.6, 0, 0.88]} />
        </group>
      ))}
    </group>
  ),
  chave: () => (
    <group rotation={[0, 0, -0.7]}>
      <Anel r={0.55} t={0.2} c="#ffc93c" e="#7a5200" ei={0.3} p={[0, 1.0, 0]} />
      <Cil r={0.14} h={2.0} c="#ffc93c" e="#7a5200" ei={0.3} p={[0, -0.45, 0]} />
      <Caixa a={[0.45, 0.18, 0.2]} raio={0.04} c="#ffc93c" p={[0.25, -1.1, 0]} />
      <Caixa a={[0.32, 0.18, 0.2]} raio={0.04} c="#ffc93c" p={[0.2, -0.75, 0]} />
    </group>
  ),
  controle: () => (
    <group rotation={[0.6, 0, 0]}>
      <Caixa a={[2.4, 0.4, 1.2]} raio={0.2} c="#2d2f3a" />
      {[-1, 1].map((s) => <Bola key={s} r={0.55} c="#2d2f3a" s={[1, 0.45, 1.3]} p={[s * 1.0, 0, 0.45]} />)}
      <Caixa a={[0.5, 0.12, 0.16]} raio={0.04} c="#5a5f70" p={[-0.75, 0.22, -0.05]} />
      <Caixa a={[0.16, 0.12, 0.5]} raio={0.04} c="#5a5f70" p={[-0.75, 0.22, -0.05]} />
      {[[0.75, -0.25, '#4ade80'], [0.95, -0.05, '#ff5a5a'], [0.55, -0.05, '#38bdf8'], [0.75, 0.15, '#ffc93c']].map(([x, z, c]) => <Bola key={c} r={0.11} c={c} e={c} ei={0.6} p={[x, 0.22, z]} />)}
      {[-1, 1].map((s) => <Cil key={s} r={0.2} h={0.15} c="#111" p={[s * 0.35, 0.22, 0.3]} />)}
    </group>
  ),
  planilha: () => (
    <group>
      <Caixa a={[2.4, 2.0, 0.14]} raio={0.1} c="#f8fafc" />
      <Caixa a={[2.4, 0.35, 0.16]} raio={0.1} c="#16a34a" p={[0, 0.83, 0.01]} />
      {[[-0.75, 0.6, '#4ade80'], [-0.25, 1.0, '#38bdf8'], [0.25, 0.45, '#ff5a5a'], [0.75, 1.3, '#ffc93c']].map(([x, h, c]) => <Caixa key={x} a={[0.34, h, 0.3]} raio={0.05} c={c} p={[x, -0.85 + h / 2, 0.2]} />)}
      {[-0.4, 0, 0.4].map((y) => <Caixa key={y} a={[2.1, 0.02, 0.02]} raio={0.01} c="#cbd5e1" p={[0, y, 0.08]} />)}
    </group>
  ),
  capelo: () => (
    <group rotation={[0.35, 0, 0]} scale={0.82}>
      <Caixa a={[2.4, 0.12, 2.4]} raio={0.04} c="#1f2430" rot={[0, Math.PI / 4, 0]} />
      <Cil r={0.85} r2={0.75} h={0.7} c="#1f2430" p={[0, -0.4, 0]} />
      <Bola r={0.12} c="#ffc93c" p={[0, 0.1, 0]} />
      <Cil r={0.03} h={1.2} c="#ffc93c" p={[0.7, -0.4, 0.75]} rot={[0.3, 0, 0.2]} />
      <Cil r={0.1} r2={0.04} h={0.35} c="#ffc93c" p={[0.82, -1.05, 0.92]} />
    </group>
  ),
};

const Camera = () => {
  const { camera } = useThree();
  useLayoutEffect(() => { camera.position.set(0, 0.6, 7.2); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); });
  return null;
};

// cena com fundo transparente: o halo e a cor vêm da capa por trás
export const CenaObjeto3D = ({ nome, brilho = '#ffffff', tamanho = 900, giro = -0.45 }) => {
  const Modelo = MODELOS[nome];
  if (!Modelo) return null;
  return (
    <ThreeCanvas width={tamanho} height={tamanho} camera={{ fov: 32 }} gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}>
      <Camera />
      <hemisphereLight args={['#ffffff', '#30304a', 1.1]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[-4, 6, 6]} intensity={2.6} />
      {/* contraluz na cor da paleta: recorta o objeto do fundo */}
      <directionalLight position={[4, 3, -6]} intensity={3.5} color={brilho} />
      <pointLight position={[3, -2, 4]} intensity={12} distance={14} color={brilho} />
      <group rotation={[0.18, giro, 0.06]} scale={1.05}><Modelo /></group>
    </ThreeCanvas>
  );
};
export const NOMES_3D = Object.keys(MODELOS);
