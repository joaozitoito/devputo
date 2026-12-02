// Liga a composição "Teste3D" no Root.jsx — só depois que o three.js foi instalado
// (se ligasse antes, o Remotion quebraria e nenhum vídeo renderizaria).
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const pacote of ['three', '@react-three/fiber', '@remotion/three']) {
  try { require.resolve(pacote, { paths: [process.cwd()] }); } catch { console.error(`❌ falta instalar ${pacote}. nada foi mudado.`); process.exit(1); }
}
const arq = 'remotion/Root.jsx';
let s = fs.readFileSync(arq, 'utf8');
if (s.includes('Teste3D')) {
  fs.writeFileSync(arq, s.replace(/(id="Teste3D"[^>]*durationInFrames=\{)\d+/, (_, a) => a + '1080'));
  console.log('✅ o Teste3D já estava ligado');
  process.exit(0);
}
s = s.replace("import { Capa } from './Capa.jsx';", "import { Capa } from './Capa.jsx';\nimport { Teste3D } from './tres/Teste3D.jsx';");
s = s.replace('  <Still id="Capa"', '  {/* protótipo do formato 3D (devputo low-poly + IAs) */}\n  <Composition id="Teste3D" component={Teste3D} width={1080} height={1920} fps={FPS} durationInFrames={1080} />\n  <Still id="Capa"');
fs.writeFileSync(arq, s);
console.log('✅ Teste3D ligado no Remotion');
