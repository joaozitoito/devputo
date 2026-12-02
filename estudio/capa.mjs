// Agente de capa: gera a thumbnail vertical (1080x1920) de um vídeo já renderizado.
// Usa o devputo (uma expressão que já existe), o texto da capa e um frame do jogo de fundo.
//
// Uso:  node estudio/capa.mjs <id> ["texto da capa"]
// O "npm run video" chama sozinho no fim do render; o painel tem o botão "refazer capa".
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { caminho, lerConfig, lerJson, salvarJson, acharExpressao } from './lib/util.mjs';
import { atualizarVideo, acharVideo, lerEstado } from './lib/producao.mjs';

const id = process.argv[2];
const textoManual = process.argv[3];
if (!id) {
  console.error('Uso: node estudio/capa.mjs <id> ["texto da capa"]');
  process.exit(1);
}
const config = lerConfig();
const roteiro = lerJson(caminho('roteiros', `${id}.json`));
const pastaRender = caminho('public', 'render', id);
const video = fs.existsSync(`${pastaRender}/video.json`) ? lerJson(`${pastaRender}/video.json`) : {};

// Texto: o que você escreveu no painel > o que o roteirista sugeriu > o gancho encurtado.
const censurar = (t) => t.replace(/\{([^}]+)\}/g, (_, p) => (p.length > 1 ? `${p[0]}*${p.slice(2)}` : p));
function textoDaCapa() {
  if (textoManual?.trim()) return textoManual.trim();
  if (roteiro.capa?.texto) return censurar(roteiro.capa.texto);
  if (roteiro.gancho) return censurar(roteiro.gancho); // esquete 3D: o gancho da tela vira a capa
  const gancho = censurar(roteiro.falas?.[0]?.texto ?? roteiro.titulo ?? id).replace(/[.,!?…]+$/g, '');
  return gancho.split(/\s+/).slice(0, 7).join(' ');
}

// Expressão: a que o roteirista pediu > a primeira cara de surto/raiva do vídeo > a base.
function imagemDaCapa() {
  if (roteiro.capa?.imagem && fs.existsSync(caminho('public', roteiro.capa.imagem))) return roteiro.capa.imagem; // vídeo importado: frame do próprio vídeo
  const pedida = roteiro.capa?.expressao && acharExpressao(roteiro.capa.expressao);
  if (pedida) return pedida;
  const cenas = (video.falas ?? []).map((f) => f.cena).filter((c) => c?.tipo === 'expressao' && c.src);
  const brava = (video.falas ?? []).find((f) => f.cena?.tipo === 'expressao' && f.cena.src && ['surtando', 'puto'].includes(f.emocao));
  return brava?.cena.src ?? cenas[0]?.src ?? acharExpressao('surtando') ?? acharExpressao(config.imagem_base ?? 'puto');
}

// Direção de arte da capa: mesma paleta do vídeo; layout varia (não repete o da capa anterior).
const v = acharVideo(id) ?? {};
const repoCena = (roteiro.falas ?? []).map((f) => f.cena).find((c) => c?.tipo === 'repo');
// número da capa: o que o roteirista mandou ou o primeiro número do texto (ex.: "212 GB", "R$ 50", "47")
function numeroDaCapa(texto) {
  if (roteiro.capa?.numero) return String(roteiro.capa.numero);
  const m = String(texto).match(/(R\$\s?)?\d[\d.,]*\s?(%|GB|MB|TB|h|min|k|mil)?/i);
  return m ? m[0].trim() : null;
}
function layoutDaCapa(numero) {
  if (repoCena?.repo) return 'repo';
  if (Array.isArray(roteiro.capa?.versus) && roteiro.capa.versus.length === 2) return 'versus';
  const anterior = lerEstado().videos.filter((x) => x.capa_layout && x.id !== id)
    .sort((a, b) => (b.atualizado_em ?? '').localeCompare(a.atualizado_em ?? ''))[0]?.capa_layout;
  // padrão: OBJETO (o formato das capas que viralizam no nicho); a cada 3, uma "choque" (rosto gigante) pra variar o grid
  const ultimas = lerEstado().videos.filter((x) => x.capa_layout && x.id !== id)
    .sort((a, b) => (b.atualizado_em ?? '').localeCompare(a.atualizado_em ?? '')).slice(0, 2).map((x) => x.capa_layout);
  if (ultimas.length === 2 && ultimas.every((l) => l === 'objeto')) return 'choque';
  return anterior === 'objeto' && numero && Math.random() < 0.3 ? 'numero' : 'objeto';
}
// objeto-herói: o roteirista manda; senão adivinha pelo assunto
const OBJETOS = [
  [/wi-?fi|internet|roteador/i, '📶'], [/deploy|produ[çc][ãa]o|servidor|cloud|nuvem/i, '🚀'], [/bug|erro|crash/i, '🐛'],
  [/banco|sql|tabela|dados/i, '🗄️'], [/senha|login|hack|seguran/i, '🔑'], [/gta|jogo|game|roblox|minecraft/i, '🎮'],
  [/planilha|excel|word|office/i, '📊'], [/celular|android|iphone|app/i, '📱'], [/dinheiro|r\$|sal[áa]rio|pix|freela|cobr/i, '💸'],
  [/caf[ée]/i, '☕'], [/prazo|sexta|madrugada|noite|hora/i, '⏰'], [/notebook|pc|computador|ssd|gb|placa|gpu/i, '💻'],
  [/ia|gpt|claude|codex|copilot|gemini|rob[ôo]/i, '🤖'], [/tcc|faculdade|professor|prova|trabalho em grupo/i, '🎓'], [/chefe|reuni[ãa]o|cliente/i, '👔'],
];
function objetoDaCapa(texto) {
  if (roteiro.capa?.objeto) return roteiro.capa.objeto;
  const base = `${texto} ${roteiro.titulo ?? ''}`;
  return OBJETOS.find(([re]) => re.test(base))?.[1] ?? '💻';
}
const emocaoForte = (video.falas ?? []).find((f) => f.emocao === 'surtando') ? '🤬' : (video.falas ?? []).find((f) => f.emocao === 'puto') ? '😤' : '💀';

const textoCapa = textoDaCapa();
const numeroCapa = numeroDaCapa(textoCapa);
const capa = {
  paleta: video.estilo?.paleta ?? v.direcao?.paleta ?? 'noite',
  layout: layoutDaCapa(numeroCapa),
  numero: numeroCapa,
  objeto: objetoDaCapa(textoCapa),
  selo: roteiro.capa?.selo ?? numeroCapa,
  rodape: roteiro.capa?.rodape ?? null,
  particulas: Array.isArray(roteiro.capa?.particulas) ? roteiro.capa.particulas.slice(0, 4) : null,
  versus: Array.isArray(roteiro.capa?.versus) ? roteiro.capa.versus.slice(0, 2) : null,
  emoji: emocaoForte,
  repo: repoCena?.repo ? { nome: repoCena.repo, estrelas: repoCena.estrelas } : null,
  texto: textoCapa,
  destaque: roteiro.capa?.destaque ? [].concat(roteiro.capa.destaque) : [],
  imagem: imagemDaCapa(),
  fundo: video.fundo ?? null,
  fundo_imagem: roteiro.capa?.fundo_imagem ?? null,
  tendencia: roteiro.tendencia ?? lerJsonSeguro(roteiro.pauta)?.tendencia ?? null,
};
function lerJsonSeguro(nome) {
  try { return nome ? lerJson(caminho('pautas', nome)) : null; } catch { return null; }
}

fs.mkdirSync(pastaRender, { recursive: true });
salvarJson(`${pastaRender}/capa.json`, capa);
salvarJson(`${pastaRender}/props-capa.json`, { id });

console.log(`🖼️  Capa (${capa.layout}, paleta ${capa.paleta}): "${capa.texto}"`);
const carimbo = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
const nome = `${id}-capa-${carimbo}.jpg`;
fs.mkdirSync(caminho('out'), { recursive: true });
const r = spawnSync('npx', ['remotion', 'still', 'remotion/index.jsx', 'Capa', caminho('out', nome), `--props=${pastaRender}/props-capa.json`, '--image-format=jpeg', '--jpeg-quality=90', `--gl=${config.esquete?.gl ?? 'angle'}`], {
  stdio: 'inherit', cwd: caminho(), shell: process.platform === 'win32',
});
if (r.status !== 0 || !fs.existsSync(caminho('out', nome))) {
  console.error('❌ A capa não foi gerada. Veja o log acima.');
  process.exit(1);
}
// apaga capas antigas desse vídeo (se não estiverem abertas)
for (const f of fs.readdirSync(caminho('out'))) {
  if (f !== nome && f.startsWith(`${id}-capa-`)) {
    try { fs.unlinkSync(caminho('out', f)); } catch { /* aberta em outro programa */ }
  }
}
atualizarVideo(id, { capa: `out/${nome}`, capa_texto: capa.texto, capa_layout: capa.layout });
console.log(`✅ Capa pronta: out/${nome}`);
