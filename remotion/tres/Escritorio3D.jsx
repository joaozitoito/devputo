// ESCRITÓRIO v3 das esquetes: o quarto/home office do devputo à noite.
// Luz de clima (luminária quente + recorte frio da janela + LED roxo embaixo da mesa), skyline na
// janela, estante, varal de luzinhas, monitores com código. Tudo low poly facetado.
import React, { useMemo } from 'react';
import { Mat } from './Elenco3D.jsx';

const B = ({ t, p, r, cor, emissivo, intensidade }) => (
  <mesh position={p} rotation={r} castShadow receiveShadow><boxGeometry args={t} /><Mat cor={cor} emissivo={emissivo} intensidade={intensidade} /></mesh>
);
function aleat(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export const MESA_Z = -1.9;
export const MONITOR = [0.15, 1.42, MESA_Z - 0.25];

function Monitor({ x, cor, t, giro = 0 }) {
  const linhas = useMemo(() => { const r = aleat(x * 100 + 7); return Array.from({ length: 9 }, () => ({ w: 0.12 + r() * 0.45, ind: Math.floor(r() * 3), c: ['#7ee787', '#79c0ff', '#ffa657', '#d2a8ff', '#e6edf3'][Math.floor(r() * 5)] })); }, [x]);
  const rola = Math.floor(t * 2) % 9;
  return (
    <group position={[x, 1.42, MESA_Z - 0.25]} rotation={[0, giro, 0]}>
      <B t={[1.05, 0.64, 0.05]} cor="#121218" />
      <B t={[0.97, 0.56, 0.01]} p={[0, 0, 0.03]} cor="#0d1117" emissivo={cor} intensidade={0.25} />
      {linhas.map((l, i) => {
        const j = (i + rola) % 9;
        return <B key={i} t={[l.w, 0.028, 0.01]} p={[-0.4 + l.ind * 0.05 + l.w / 2, 0.22 - j * 0.055, 0.04]} cor={l.c} emissivo={l.c} intensidade={1.1} />;
      })}
      <B t={[0.08, 0.32, 0.08]} p={[0, -0.45, -0.05]} cor="#2a2a30" />
      <B t={[0.36, 0.03, 0.22]} p={[0, -0.6, -0.02]} cor="#2a2a30" />
    </group>
  );
}

export function Escritorio3D({ t = 0 }) {
  const predios = useMemo(() => { const r = aleat(31); return Array.from({ length: 11 }, (_, i) => ({ x: -1.05 + i * 0.21, h: 0.35 + r() * 0.9, janelas: Array.from({ length: 6 }, () => r() > 0.55) })); }, []);
  const livros = useMemo(() => { const r = aleat(5); return Array.from({ length: 14 }, (_, i) => ({ h: 0.24 + r() * 0.14, c: ['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c', '#9b59b6', '#e8e0d0', '#34495e'][Math.floor(r() * 7)] })); }, []);
  return (
    <group>
      {/* chão de tábuas + tapete */}
      {Array.from({ length: 12 }, (_, i) => (
        <B key={i} t={[1.0, 0.04, 14]} p={[-5.5 + i * 1.0, -0.02, 2]} cor={i % 2 ? '#5a3d2b' : '#654532'} />
      ))}
      <B t={[3.4, 0.02, 2.4]} p={[0, 0.01, 0.2]} cor="#3d3567" />
      <B t={[3.0, 0.021, 2.0]} p={[0, 0.012, 0.2]} cor="#4c437c" />
      {/* parede do fundo e lateral */}
      <B t={[14, 6, 0.2]} p={[0, 3, -3.2]} cor="#2b2850" />
      <B t={[14, 0.16, 0.24]} p={[0, 0.08, -3.05]} cor="#1e1b3a" />
      <B t={[0.2, 6, 10]} p={[-4.6, 3, 1.5]} cor="#26234a" />
      {/* janela com a cidade à noite */}
      <group position={[-2.45, 2.55, -3.08]}>
        <B t={[2.3, 1.7, 0.04]} cor="#0f1838" emissivo="#162657" intensidade={0.6} />
        {predios.map((p, i) => (
          <group key={i} position={[p.x, -0.85 + p.h / 2, 0.03]}>
            <B t={[0.19, p.h, 0.02]} cor="#0a0f24" />
            {p.janelas.map((acesa, j) => (acesa && j * 0.14 < p.h - 0.1 ? <B key={j} t={[0.04, 0.05, 0.01]} p={[(j % 2 ? 0.04 : -0.04), -p.h / 2 + 0.1 + Math.floor(j / 2) * 0.14 + (j % 2) * 0.07, 0.015]} cor="#ffe9a8" emissivo="#ffd36b" intensidade={1.4} /> : null))}
          </group>
        ))}
        <mesh position={[0.7, 0.5, 0.03]}><icosahedronGeometry args={[0.13, 0]} /><Mat cor="#fff6d8" emissivo="#fff1c0" intensidade={1.6} /></mesh>
        <B t={[0.07, 1.7, 0.08]} p={[0, 0, 0.04]} cor="#d8cfe8" />
        <B t={[2.3, 0.07, 0.08]} p={[0, 0, 0.04]} cor="#d8cfe8" />
        <B t={[2.45, 0.1, 0.12]} p={[0, -0.9, 0.06]} cor="#d8cfe8" />
      </group>
      {/* estante com livros e bonequinho */}
      <group position={[2.4, 0, -2.95]}>
        {[1.2, 1.85, 2.5].map((y) => <B key={y} t={[1.6, 0.05, 0.36]} p={[0, y, 0]} cor="#7a5a3c" />)}
        {livros.map((l, i) => <B key={i} t={[0.08, l.h, 0.26]} p={[-0.7 + (i % 7) * 0.1 + (i >= 7 ? 0.05 : 0), (i < 7 ? 1.2 : 1.85) + 0.025 + l.h / 2, 0]} r={[0, 0, i % 5 === 4 ? 0.25 : 0]} cor={l.c} />)}
        <B t={[0.2, 0.22, 0.2]} p={[0.45, 2.64, 0]} cor="#f08a3c" />
        <B t={[0.22, 0.3, 0.05]} p={[-0.4, 2.68, 0.05]} cor="#e8e0d0" />
      </group>
      {/* pôster na parede */}
      <group position={[0.15, 2.95, -3.08]}>
        <B t={[0.95, 0.65, 0.03]} cor="#f2e9d8" />
        <B t={[0.8, 0.5, 0.01]} p={[0, 0, 0.02]} cor="#1a1430" />
        <B t={[0.5, 0.1, 0.01]} p={[0, 0.1, 0.03]} cor="#ff5c8a" emissivo="#ff3d74" intensidade={0.9} />
        <B t={[0.35, 0.06, 0.01]} p={[0, -0.08, 0.03]} cor="#7ee0ff" emissivo="#3fc6ff" intensidade={0.9} />
      </group>
      {/* varal de luzinhas */}
      {Array.from({ length: 16 }, (_, i) => {
        const x = -3.4 + i * 0.45;
        const y = 3.85 - Math.sin((i / 15) * Math.PI) * 0.3;
        const liga = Math.sin(t * 2 + i * 1.3) > -0.6;
        const c = ['#ffcf6b', '#ff7ab6', '#7ee0ff', '#b9f27a'][i % 4];
        return <mesh key={i} position={[x, y, -3.0]}><icosahedronGeometry args={[0.045, 0]} /><Mat cor={c} emissivo={c} intensidade={liga ? 2.2 : 0.3} /></mesh>;
      })}
      {/* mesa com LED, monitores, teclado, caneca */}
      <B t={[3.0, 0.08, 1.0]} p={[0.15, 0.86, MESA_Z]} cor="#22222a" />
      <B t={[2.9, 0.03, 0.04]} p={[0.15, 0.8, MESA_Z + 0.48]} cor="#b46bff" emissivo="#9d4dff" intensidade={2.4} />
      {[-1.25, 1.55].map((x) => <B key={x} t={[0.07, 0.84, 0.9]} p={[x, 0.42, MESA_Z]} cor="#18181e" />)}
      <Monitor x={-0.42} cor="#2f6bff" t={t} giro={0.12} />
      <Monitor x={0.72} cor="#1fae6c" t={t + 1.3} giro={-0.12} />
      <B t={[0.72, 0.035, 0.22]} p={[0.15, 0.92, MESA_Z + 0.25]} cor="#1a1a20" />
      {Array.from({ length: 12 }, (_, i) => <B key={i} t={[0.045, 0.012, 0.045]} p={[-0.13 + i * 0.052, 0.944, MESA_Z + 0.22]} cor="#3a3a45" emissivo={['#ff7ab6', '#7ee0ff', '#b9f27a'][i % 3]} intensidade={0.5} />)}
      <group position={[1.3, 0.96, MESA_Z + 0.15]}>
        <mesh castShadow><cylinderGeometry args={[0.07, 0.065, 0.16, 7]} /><Mat cor="#e8e0d0" /></mesh>
        {[0, 1, 2].map((i) => {
          const k = ((t * 0.6 + i / 3) % 1);
          return <mesh key={i} position={[Math.sin(t * 2 + i) * 0.03, 0.12 + k * 0.35, 0]} scale={1 - k}><icosahedronGeometry args={[0.03, 0]} /><meshStandardMaterial color="#ffffff" transparent opacity={0.35 * (1 - k)} /></mesh>;
        })}
      </group>
      {/* luminária de braço */}
      <group position={[-1.05, 0.9, MESA_Z - 0.1]}>
        <B t={[0.2, 0.04, 0.2]} cor="#e2d6c2" />
        <B t={[0.04, 0.6, 0.04]} p={[0.05, 0.3, 0]} r={[0, 0, -0.3]} cor="#e2d6c2" />
        <mesh position={[0.25, 0.6, 0.05]} rotation={[0.5, 0, -0.9]}><coneGeometry args={[0.13, 0.18, 6, 1, true]} /><Mat cor="#e2d6c2" /></mesh>
        <mesh position={[0.28, 0.55, 0.08]}><icosahedronGeometry args={[0.05, 0]} /><Mat cor="#fff1c0" emissivo="#ffd27a" intensidade={3} /></mesh>
      </group>
      {/* cadeira gamer */}
      <group position={[0.15, 0, MESA_Z + 0.95]} rotation={[0, Math.PI, 0]}>
        <B t={[0.6, 0.12, 0.6]} p={[0, 0.52, 0]} cor="#c2343f" />
        <B t={[0.62, 0.95, 0.12]} p={[0, 1.0, 0.3]} r={[0.1, 0, 0]} cor="#c2343f" />
        <B t={[0.3, 0.2, 0.13]} p={[0, 1.38, 0.33]} r={[0.1, 0, 0]} cor="#1c1c22" />
        <B t={[0.08, 0.45, 0.08]} p={[0, 0.25, 0]} cor="#1c1c22" />
        <B t={[0.6, 0.04, 0.08]} p={[0, 0.04, 0]} cor="#1c1c22" />
        <B t={[0.08, 0.04, 0.6]} p={[0, 0.04, 0]} cor="#1c1c22" />
      </group>
      {/* planta */}
      <group position={[-3.2, 0, -2.4]}>
        <mesh position={[0, 0.25, 0]} castShadow><cylinderGeometry args={[0.24, 0.18, 0.5, 7]} /><Mat cor="#c26a3a" /></mesh>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[Math.sin(i * 1.3) * 0.14, 0.75 + (i % 2) * 0.15, Math.cos(i * 1.3) * 0.14]} rotation={[Math.sin(i) * 0.5, i, Math.cos(i) * 0.5]} castShadow>
            <coneGeometry args={[0.12, 0.6, 4]} /><Mat cor={i % 2 ? '#3f9a5a' : '#2f7a46'} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// luz de clima do escritório (vai junto do cenário)
export function LuzesEscritorio() {
  return (
    <>
      <color attach="background" args={['#17122e']} />
      <fog attach="fog" args={['#17122e', 9, 24]} />
      <hemisphereLight args={['#b9a8ff', '#2a2040', 0.85]} />
      <ambientLight intensity={0.25} color="#b0a8ff" />
      {/* principal: quente, de cima e da frente (luminária/teto) */}
      <directionalLight position={[2.5, 6, 5]} intensity={1.9} color="#ffe2c2" castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} />
      {/* recorte frio da janela (desenha o contorno dos personagens) */}
      <directionalLight position={[-5, 3.5, -4]} intensity={2.6} color="#6fd0ff" />
      {/* contra-luz roxa do outro lado */}
      <directionalLight position={[5, 2.5, -3]} intensity={1.6} color="#c27bff" />
      {/* brilho dos monitores e da luminária */}
      <pointLight position={[0.15, 1.5, -1.5]} intensity={6} distance={4.5} decay={2} color="#7fb2ff" />
      <pointLight position={[-0.75, 1.5, -1.9]} intensity={5} distance={3.5} decay={2} color="#ffd27a" />
      <pointLight position={[0.15, 0.7, -1.3]} intensity={3} distance={3} decay={2} color="#b46bff" />
    </>
  );
}
