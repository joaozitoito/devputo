// Monta e renderiza um ESQUETE 3D (o video.mjs chama este quando o roteiro é "formato": "esquete").
// 1. narra cada fala com a voz do personagem (dev, codex, claude) pelo voz.py
// 2. calcula a linha do tempo (pausas, tempo pra obra desabar, tempo pro dev atravessar)
// 3. renderiza a composição "Esquete3D" no Remotion e gera a capa
//
// Uso:  node estudio/esquete-video.mjs <id> [--sem-render]
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { caminho, lerJson, salvarJson, lerConfig } from './lib/util.mjs';
import { atualizarVideo } from './lib/producao.mjs';

const id = process.argv[2];
const semRender = process.argv.includes('--sem-render');
const config = lerConfig();
const roteiro = lerJson(caminho('roteiros', `${id}.json`));
const pastaRender = caminho('public', 'render', id);
fs.mkdirSync(pastaRender, { recursive: true });

function falhar(mensagem) {
  console.error(`❌ ${mensagem}`);
  atualizarVideo(id, { status: 'erro', erro: mensagem });
  process.exit(1);
}

// 1. Vozes (cada fala com "quem": o voz.py escolhe a voz do personagem)
atualizarVideo(id, { status: 'renderizando', erro: null });
console.log('🎙️  Narrando o esquete (uma voz por personagem)...');
const ambiente = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
// Vozes novas (Chatterbox, uma por personagem) quando o .venv-voz existe; senão (ou se falhar) as do edge.
// motor_voz = "omnivoice" usa o ambiente separado .venv-omni (instalar-omnivoice.bat), pra não brigar com o torch do Chatterbox
const pyDe = (pasta) => [`${pasta}/Scripts/python.exe`, `${pasta}/bin/python`].map((x) => caminho(x)).find((x) => fs.existsSync(x));
const pyVoz = (lerConfig().motor_voz === 'omnivoice' && pyDe('.venv-omni')) || pyDe('.venv-voz');
let narrou = false;
if (pyVoz && (config.esquete?.voz ?? 'chatterbox') === 'chatterbox') {
  console.log('   (vozes novas: Chatterbox, uns 40 s por fala nova no processador)');
  const r = spawnSync(pyVoz, [caminho('estudio', 'dublagem.py'), caminho('roteiros', `${id}.json`), pastaRender], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8', env: { ...ambiente, HF_HUB_DISABLE_SYMLINKS_WARNING: '1' } });
  if (r.status === 0) narrou = true;
  else console.warn(`⚠️  o Chatterbox falhou, vai com as vozes do edge: ${(r.stderr ?? '').slice(-300)}`);
}
if (!narrou) {
  let py = null;
  for (const cmd of ['py', 'python', 'python3']) {
    const r = spawnSync(cmd, ['-c', 'import edge_tts'], { encoding: 'utf8', env: ambiente });
    if (r.status === 0) { py = cmd; break; }
  }
  if (!py) falhar('não achei um Python com o edge-tts instalado (pip install edge-tts)');
  const voz = spawnSync(py, [caminho('estudio', 'voz.py'), caminho('roteiros', `${id}.json`), pastaRender, config.voz ?? 'pt-BR-AntonioNeural', config.velocidade ?? '+8%', 'edge'], { encoding: 'utf8', env: ambiente });
  process.stdout.write(voz.stdout ?? '');
  if (voz.status !== 0) falhar(`a narração falhou: ${(voz.stderr ?? '').slice(-400)}`);
}
const tempos = lerJson(`${pastaRender}/tempos.json`);

// 2. Linha do tempo (o ritmo de esquete: troca rápida, respiro curto, silêncio só onde é piada)
const RESPIRO = 0.14; // entre uma fala e outra
const REACAO = 0.62; // plano de reação em silêncio (o rosto de quem ouviu)
let t = 0.35;
const n3 = (x) => Number(x.toFixed(3));
const falas = roteiro.falas.map((f, i) => {
  t += f.pausa_antes ?? 0;
  const inicio = t;
  const duracao = tempos[i]?.duracao ?? 1.5;
  let ocupa = duracao;
  if (f.evento === 'obra_cai') ocupa = Math.max(duracao, 1.6); // dá tempo de ver desabar
  if (f.evento === 'obra_claude') ocupa = Math.max(duracao, 2.4); // o Claude montando
  if (f.evento === 'dev_atravessa') ocupa = Math.max(duracao, 3.0);
  // inserto precisa de tempo pra ser lido (checklist item por item, contador subindo)
  if (f.inserto) {
    const itens = f.inserto.itens?.length ?? f.inserto.linhas?.length ?? 0;
    ocupa = Math.max(ocupa, f.inserto.tipo === 'carimbo' ? 1.2 : f.inserto.tipo === 'contador' ? 1.9 : Math.max(1.6, 0.5 + itens * 0.42));
  }
  t = inicio + ocupa + RESPIRO;
  let reacao_de = null;
  if (f.reacao) { reacao_de = t - RESPIRO + 0.05; t += REACAO; }
  return {
    quem: f.quem, texto: f.texto, pose: f.pose, camera: f.camera ?? null, cena: f.cena ?? null, evento: f.evento ?? null,
    etiqueta: f.etiqueta ?? null, numero: f.numero ?? null, emoji: f.emoji ?? null,
    reacao: f.reacao ?? null, reacao_de: reacao_de == null ? null : n3(reacao_de), inserto: f.inserto ?? null,
    pausa_antes: f.pausa_antes ?? 0, inicio: n3(inicio), duracao, ocupa: n3(ocupa),
    audio: `render/${id}/${tempos[i].audio}`,
    velocidade: tempos[i].velocidade ?? 1,
    // tempo de cada palavra (a boca abre nelas e a legenda acende a da vez)
    palavras: (tempos[i]?.palavras ?? []).map((p) => ({ ini: p.ini, fim: p.fim })),
  };
});
const FIM = 2.4; // card final: segue + palavra do funil
const total = t + 0.4 + FIM;

function escolherTrilha() {
  if (config.musica?.usar === false) return null;
  const pasta = caminho('public', 'musica');
  if (!fs.existsSync(pasta)) return null;
  const todas = fs.readdirSync(pasta).filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f));
  if (!todas.length) return null;
  // esquete pede trilha de comédia (as "esquete_*"); sem elas, qualquer uma
  const deEsquete = todas.filter((f) => f.startsWith('esquete_'));
  const lista = deEsquete.length ? deEsquete : todas;
  return { arquivo: `musica/${lista[Math.floor(Math.random() * lista.length)]}`, volume: config.esquete?.volume_musica ?? 0.13 };
}

salvarJson(`${pastaRender}/esquete.json`, {
  id,
  cenario: roteiro.cenario,
  obra: roteiro.obra,
  total: Number(total.toFixed(3)),
  trilha: escolherTrilha(),
  marca: config.marca_dagua?.usar === false ? null : (config.marca_dagua?.texto ?? '@devputo'),
  falas,
  gancho: roteiro.gancho ?? null,
  fim: { inicio: Number((t + 0.4).toFixed(3)), arroba: config.marca_dagua?.texto ?? '@devputo', chamada: roteiro.chamada_follow ?? config.funil_padrao?.chamada ?? 'SEGUE PRA VER O CODEX APANHAR DE NOVO', palavra: roteiro.funil?.palavra ?? config.funil_padrao?.palavra ?? null },
});
const props = `${pastaRender}/props.json`;
salvarJson(props, { id });
console.log(`🧮 ${falas.length} falas, ${total.toFixed(1)} s`);

if (semRender) {
  atualizarVideo(id, { status: 'roteiro' });
  console.log('Pronto pra pré-visualizar no Studio: composição Esquete3D, props {"id": "' + id + '"}');
  process.exit(0);
}

// 3. Render (3D: usa a placa de vídeo pelo ANGLE no Windows)
console.log('🎬 Renderizando o esquete 3D (demora mais que o vídeo normal)...');
fs.mkdirSync(caminho('out'), { recursive: true });
const carimbo = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
const nomeSaida = `${id}-${carimbo}.mp4`;
const render = spawnSync('npx', ['remotion', 'render', 'remotion/index.jsx', 'Esquete3D', caminho('out', nomeSaida), `--props=${props}`, `--crf=${config.qualidade_crf ?? 26}`, '--audio-bitrate=128k', `--gl=${config.esquete?.gl ?? 'angle'}`, `--concurrency=${config.esquete?.concorrencia ?? 2}`], {
  stdio: 'inherit', cwd: caminho(), shell: process.platform === 'win32',
});
if (render.status !== 0) falhar('O render do esquete falhou. Veja o log acima.');
if (!fs.existsSync(caminho('out', nomeSaida))) falhar('O render terminou, mas o vídeo não apareceu em out/.');
for (const f of fs.readdirSync(caminho('out'))) {
  if (f !== nomeSaida && f.startsWith(`${id}`) && f.endsWith('.mp4')) {
    try { fs.unlinkSync(caminho('out', f)); } catch { /* aberto em outro programa */ }
  }
}
atualizarVideo(id, {
  status: 'pra_aprovar',
  arquivo: `out/${nomeSaida}`,
  legenda_post: roteiro.legenda_post ?? '',
  hashtags: roteiro.hashtags ?? [],
  com_avisos: false,
});
console.log(`✅ Esquete pronto: out/${nomeSaida}`);
const capa = spawnSync(process.execPath, [caminho('estudio', 'capa.mjs'), id], { stdio: 'inherit', cwd: caminho() });
if (capa.status !== 0) console.warn('⚠️  A capa falhou; dá pra tentar de novo pelo botão "refazer capa" no painel.');
