// Agente de pauta: lê os commits dos seus repositórios e acha as histórias que viram vídeo.
//
// Uso:  npm run pautas
//       npm run pautas -- --dias 30
//
// Gera um arquivo por história em pautas/ e mostra um ranking no terminal.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { caminho, lerConfig, salvarJson, censurarSegredos } from './lib/util.mjs';
import { lerEstado, salvarEstado, registrarPauta } from './lib/producao.mjs';

const config = lerConfig();
const argDias = process.argv.indexOf('--dias');
const dias = argDias > -1 ? Number(process.argv[argDias + 1]) : config.dias ?? 14;

// Arquivos que nunca entram no vídeo (segredo ou lixo).
const IGNORAR = /(^|\/)(\.env[^/]*|.*\.pem|.*\.key|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|.*\.min\.js)$/i;

const RE_FIX = /\b(fix|fixes|fixed|bug|corrige|corrigi|arruma|conserta|hotfix|resolve)\b/i;
const RE_FEAT = /\b(feat|feature|adiciona|add|implementa|nova|novo)\b/i;
const RE_IA = /co-authored-by:.*(claude|codex|copilot|gemini|cursor)/i;

function git(repo, args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function lerCommits(repo) {
  const SEP_CAMPO = '\x1f';
  const SEP_COMMIT = '\x1e';
  const saida = git(repo, [
    'log', `--since=${dias}.days`, '--no-merges', '--numstat',
    `--format=${SEP_COMMIT}%H${SEP_CAMPO}%an${SEP_CAMPO}%aI${SEP_CAMPO}%s${SEP_CAMPO}%b${SEP_CAMPO}`,
  ]);
  return saida.split(SEP_COMMIT).filter(Boolean).map((bloco) => {
    const [hash, autor, data, assunto, corpo, resto = ''] = bloco.split(SEP_CAMPO);
    const arquivos = resto.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [add, del, nome] = l.split('\t');
      return { nome, add: Number(add) || 0, del: Number(del) || 0 };
    }).filter((a) => a.nome && !IGNORAR.test(a.nome));
    return { hash, autor, data: new Date(data), assunto: assunto.trim(), corpo: corpo.trim(), arquivos };
  }).reverse(); // do mais antigo pro mais novo
}

function analisar(repoCfg) {
  const commits = lerCommits(repoCfg.caminho);
  const historias = [];

  commits.forEach((c, i) => {
    const linhas = c.arquivos.reduce((s, a) => s + a.add + a.del, 0);
    if (!c.arquivos.length) return;
    const anterior = commits[i - 1];
    const horasDesdeAnterior = anterior ? (c.data - anterior.data) / 36e5 : null;
    const hora = c.data.getHours();
    const madrugada = hora >= 0 && hora < 6;
    const ia = RE_IA.test(c.corpo);
    const fix = RE_FIX.test(c.assunto);
    const feat = RE_FEAT.test(c.assunto);

    // Quantas tentativas de fix nos mesmos arquivos nas 48 h antes deste commit.
    const nomes = new Set(c.arquivos.map((a) => a.nome));
    const tentativas = commits.slice(0, i).filter((p) =>
      (c.data - p.data) / 36e5 <= 48 && RE_FIX.test(p.assunto) && p.arquivos.some((a) => nomes.has(a.nome))).length;

    let tipo = null;
    let pontos = 0;
    const motivos = [];

    if (fix && linhas <= 6) {
      tipo = 'sofrimento';
      pontos += 50;
      motivos.push(`correção de só ${linhas} linha(s)`);
    } else if (fix) {
      tipo = 'sofrimento';
      pontos += 20;
      motivos.push('commit de correção');
    }
    if (ia && (fix || linhas <= 30)) {
      tipo = tipo === 'sofrimento' ? 'sofrimento+alivio' : 'alivio';
      pontos += 30;
      motivos.push('resolvido com IA');
    }
    if (!tipo && feat && linhas >= 150) {
      tipo = 'vitoria';
      pontos += 25;
      motivos.push(`feature grande (${linhas} linhas)`);
    }
    if (!tipo) return;
    if (tentativas > 0) { pontos += 15 * tentativas; motivos.push(`${tentativas} tentativa(s) antes`); }
    if (madrugada) { pontos += 15; motivos.push(`commit às ${String(hora).padStart(2, '0')}h`); }
    if (horasDesdeAnterior !== null && horasDesdeAnterior >= 2 && horasDesdeAnterior <= 24 && fix) {
      pontos += 10;
      motivos.push(`${horasDesdeAnterior.toFixed(1)} h desde o commit anterior`);
    }

    historias.push({ c, tipo, pontos, motivos, linhas, ia, madrugada, tentativas, horasDesdeAnterior, anterior });
  });
  return historias;
}

function diffDoCommit(repo, hash, arquivos) {
  if (!arquivos.length) return '';
  try {
    const diff = git(repo, ['show', '--format=', '--unified=3', hash, '--', ...arquivos.map((a) => a.nome)]);
    const linhas = diff.split('\n');
    const corte = linhas.slice(0, 150).join('\n');
    return censurarSegredos(linhas.length > 150 ? `${corte}\n... (diff cortado)` : corte);
  } catch {
    return '(não consegui ler o diff deste commit)';
  }
}

const todas = [];
for (const repoCfg of config.repos) {
  if (!fs.existsSync(path.join(repoCfg.caminho, '.git'))) {
    console.warn(`⚠️  Pulando "${repoCfg.nome}": não achei um repositório git em ${repoCfg.caminho}`);
    continue;
  }
  for (const h of analisar(repoCfg)) todas.push({ ...h, repoCfg });
}

// Pula commits que já viraram pauta antes.
const jaVistos = new Set(lerEstado().videos.map((v) => v.commit_hash).filter(Boolean));
todas.sort((a, b) => b.pontos - a.pontos);
const escolhidas = todas.filter((h) => !jaVistos.has(h.c.hash.slice(0, 7))).slice(0, config.max_pautas ?? 5);
fs.mkdirSync(caminho('pautas'), { recursive: true });

console.log(`\n🔎 ${todas.length} história(s) nos últimos ${dias} dias. Top ${escolhidas.length}:\n`);
for (const h of escolhidas) {
  const { c, repoCfg } = h;
  const id = `${c.data.toISOString().slice(0, 10)}-${repoCfg.nome.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')}-${c.hash.slice(0, 7)}`;
  const pauta = {
    id,
    origem: 'real',
    projeto: repoCfg.nome,
    tipo_projeto: repoCfg.tipo,
    tipo_historia: h.tipo,
    pontos: h.pontos,
    motivos: h.motivos,
    commit: {
      hash: c.hash.slice(0, 7),
      mensagem: censurarSegredos(c.assunto),
      corpo: censurarSegredos(c.corpo.replace(/^Claude-Session:.*$/gim, '').trim()),
      data: c.data.toISOString(),
      feito_com_ia: h.ia,
      linhas_mudadas: h.linhas,
      arquivos: c.arquivos.map((a) => `${a.nome} (+${a.add} -${a.del})`),
    },
    contexto: {
      commit_anterior: h.anterior ? { mensagem: h.anterior.assunto, data: h.anterior.data.toISOString() } : null,
      horas_desde_commit_anterior: h.horasDesdeAnterior === null ? null : Number(h.horasDesdeAnterior.toFixed(1)),
      tentativas_de_fix_antes: h.tentativas,
      madrugada: h.madrugada,
    },
    diff: repoCfg.pode_mostrar_codigo === false ? '(projeto marcado como privado: não mostrar código)' : diffDoCommit(repoCfg.caminho, c.hash, c.arquivos),
    precisa_gravacao: repoCfg.tipo === 'roblox',
    anotacoes_do_dev: '',
  };
  salvarJson(caminho('pautas', `${id}.json`), pauta);
  registrarPauta({ ...pauta, titulo: `${repoCfg.nome}: ${c.assunto}` }, `pautas/${id}.json`);
  const estado = lerEstado();
  const registrado = estado.videos.find((v) => v.id === id);
  if (registrado) { registrado.commit_hash = c.hash.slice(0, 7); salvarEstado(estado); }
  console.log(`  [${String(h.pontos).padStart(3)}] ${h.tipo.padEnd(18)} ${repoCfg.nome} — ${c.assunto}`);
  console.log(`        ${h.motivos.join(' · ')}`);
  console.log(`        → pautas/${id}.json\n`);
}
const estadoFinal = lerEstado();
estadoFinal.ultima_busca_commits = new Date().toISOString();
salvarEstado(estadoFinal);
console.log('Dica: abra a pauta e escreva em "anotacoes_do_dev" o que você lembra (o que tentou, quanto sofreu).');
console.log('Depois: npm run roteiro -- pautas/<arquivo>.json\n');
