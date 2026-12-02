// Funções compartilhadas pelos scripts do estúdio.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const caminho = (...partes) => path.join(RAIZ, ...partes);

// Lê o .env (formato CHAVE=valor) sem depender de pacote.
export function carregarEnv() {
  const arquivo = caminho('.env');
  if (!fs.existsSync(arquivo)) return;
  for (const linha of fs.readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export function lerConfig() {
  return JSON.parse(fs.readFileSync(caminho('estudio.config.json'), 'utf8'));
}

export function lerJson(arquivo) {
  return JSON.parse(fs.readFileSync(arquivo, 'utf8'));
}

export function salvarJson(arquivo, dados) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, JSON.stringify(dados, null, 2) + '\n');
}

const EXTENSOES_IMAGEM = ['.png', '.jpg', '.jpeg', '.webp'];

// Lista as expressões disponíveis (nome do arquivo sem extensão).
export function listarExpressoes() {
  const pasta = caminho('public', 'expressoes');
  if (!fs.existsSync(pasta)) return [];
  return fs.readdirSync(pasta)
    .filter((f) => EXTENSOES_IMAGEM.includes(path.extname(f).toLowerCase()))
    .map((f) => path.basename(f, path.extname(f)));
}

// Acha o arquivo de uma expressão pelo nome, qualquer que seja a extensão.
export function acharExpressao(nome) {
  for (const ext of EXTENSOES_IMAGEM) {
    const rel = `expressoes/${nome}${ext}`;
    if (fs.existsSync(caminho('public', rel))) return rel;
  }
  return null;
}

export function listarGravacoes() {
  const pasta = caminho('public', 'gravacoes');
  if (!fs.existsSync(pasta)) return [];
  return fs.readdirSync(pasta).filter((f) => !f.startsWith('.') && f !== 'LEIA.txt');
}

// Tira segredos óbvios antes de qualquer texto sair do seu PC ou ir pra um vídeo.
export function censurarSegredos(texto) {
  return texto
    .replace(/((?:api[_-]?key|secret|token|password|senha|passwd|private[_-]?key|DATABASE_URL)\s*[:=]\s*)(["']?)[^\s"']+\2/gi, '$1"[REDACTED]"')
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,})\b/g, '[REDACTED]')
    .replace(/\b[A-Fa-f0-9]{40,}\b/g, '[REDACTED]')
    .replace(/\b[A-Za-z0-9+/]{48,}={0,2}\b/g, '[REDACTED]');
}

// Artes oficiais que você colocou em public/arte (ex.: material promocional de um jogo em alta).
export function listarArtes() {
  const pasta = caminho('public', 'arte');
  if (!fs.existsSync(pasta)) return [];
  return fs.readdirSync(pasta).filter((f) => EXTENSOES_IMAGEM.includes(path.extname(f).toLowerCase()));
}

// ffmpeg/ffprobe: usa o do sistema se existir; senão o que vem junto com o Remotion (npx remotion ffmpeg).
const shellWin = process.platform === 'win32';
function rodarFerramenta(nome, args) {
  const direto = spawnSync(nome, args, { encoding: 'utf8', shell: shellWin, maxBuffer: 64 * 1024 * 1024 });
  if (direto.status === 0 || (direto.status !== null && !/not recognized|não é reconhecido|not found|ENOENT/i.test(`${direto.stderr}${direto.error ?? ''}`))) return direto;
  return spawnSync('npx', ['remotion', nome, ...args], { encoding: 'utf8', cwd: caminho(), shell: shellWin, maxBuffer: 64 * 1024 * 1024 });
}
export const rodarFfmpeg = (args) => rodarFerramenta('ffmpeg', args);
export const rodarFfprobe = (args) => rodarFerramenta('ffprobe', args);

// hashtags sempre com "#" e sem espaço (as esquetes e os importados vinham sem o "#" e saíam como palavra solta)
export function hashtagsDe(lista) {
  return [...new Set((Array.isArray(lista) ? lista : String(lista ?? '').split(/[\s,]+/))
    .map((h) => String(h ?? '').trim().replace(/^#+/, '').replace(/\s+/g, ''))
    .filter((h) => h.length > 1)
    .map((h) => `#${h}`))];
}
