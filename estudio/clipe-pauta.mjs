// Transforma um clipe escolhido por você em pauta "explicando o clipe".
//
// Uso:  node estudio/clipe-pauta.mjs <url> ["o que acontece no clipe"]
// (o painel chama isto quando você clica em "fazer vídeo" num clipe)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { caminho, lerJson, salvarJson } from './lib/util.mjs';
import { registrarPauta, atualizarVideo } from './lib/producao.mjs';

const [url, ...resto] = process.argv.slice(2);
const nota = resto.join(' ').trim();
if (!url) {
  console.error('Uso: node estudio/clipe-pauta.mjs <url> ["o que acontece no clipe"]');
  process.exit(1);
}
const shell = process.platform === 'win32';

// Metadados públicos do clipe.
const info = spawnSync('yt-dlp', ['--dump-json', '--skip-download', '--no-playlist', url], { encoding: 'utf8', shell, timeout: 90000 });
if (info.status !== 0) {
  console.error(`❌ O yt-dlp não conseguiu ler esse link. Instale com: py -m pip install yt-dlp\n${(info.stderr ?? '').slice(-300)}`);
  process.exit(1);
}
const d = JSON.parse(info.stdout);

// Falas do clipe com o tempo de cada uma (pra o roteirista escolher o trecho certo).
function transcricaoComTempo() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'devputo-clipe-'));
  spawnSync('yt-dlp', ['--skip-download', '--write-subs', '--write-auto-subs', '--sub-langs', 'pt.*,en.*', '--sub-format', 'vtt', '--no-playlist', '-o', path.join(pasta, 'c.%(ext)s'), url], { encoding: 'utf8', shell, timeout: 90000 });
  const vtt = fs.readdirSync(pasta).find((f) => f.endsWith('.vtt'));
  if (!vtt) return [];
  const blocos = fs.readFileSync(path.join(pasta, vtt), 'utf8').split(/\r?\n\r?\n/);
  const linhas = [];
  for (const b of blocos) {
    const m = b.match(/(\d+):(\d+):(\d+)\.(\d+)\s+-->/);
    if (!m) continue;
    const t = (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]);
    const texto = b.split(/\r?\n/).filter((l) => l && !l.includes('-->')).join(' ').replace(/<[^>]+>/g, '').trim();
    if (texto && linhas.at(-1)?.texto !== texto) linhas.push({ t, texto });
  }
  fs.rmSync(pasta, { recursive: true, force: true });
  return linhas.slice(0, 120);
}

const canal = d.uploader ?? d.channel ?? d.creator ?? 'autor desconhecido';
const slug = (d.title ?? 'clipe').toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const id = `clipe-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}-${slug}`;
const pauta = {
  id,
  origem: 'clipe',
  titulo: `explicando: ${d.title}`,
  tipo_historia: 'clipe',
  clipe: {
    url,
    titulo: d.title,
    canal,
    plataforma: d.extractor_key,
    duracao_s: Math.round(d.duration ?? 0),
    views: d.view_count ?? null,
    descricao: (d.description ?? '').slice(0, 500),
    transcricao: transcricaoComTempo(),
  },
  anotacoes_do_dev: nota ? `O que acontece no clipe: ${nota}` : '',
};
const arquivo = `pautas/${id}.json`;
salvarJson(caminho(arquivo), pauta);
registrarPauta(pauta, arquivo);
atualizarVideo(id, { clipe_url: url, clipe_canal: canal });

// Marca o clipe como usado na lista.
const arqClipes = caminho('producao', 'clipes.json');
if (fs.existsSync(arqClipes)) {
  const lista = lerJson(arqClipes).map((c) => (c.url === url ? { ...c, usado: true, titulo: d.title ?? c.titulo, canal, views: d.view_count ?? c.views, duracao_s: Math.round(d.duration ?? 0) || c.duracao_s } : c));
  salvarJson(arqClipes, lista);
}
console.log(`✅ Pauta criada: ${pauta.titulo} (${pauta.clipe.transcricao.length} falas transcritas)`);
console.log(`IDS:${id}`);
