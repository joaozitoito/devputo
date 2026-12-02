// Painel do estúdio: você comanda, o estúdio produz.
//
// Uso:  npm run painel   →  abra http://localhost:4321
//
// Roda uma tarefa por vez (pra respeitar os limites do Claude Code) e, com o piloto automático
// ligado, mantém a meta de vídeos por dia sozinho.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { caminho, carregarEnv, lerConfig, lerJson, salvarJson, acharExpressao } from './lib/util.mjs';
import { lerEstado, salvarEstado, atualizarVideo, acharVideo, imagemEntregue, contarProntosHoje } from './lib/producao.mjs';
import * as gerente from './lib/gerente.mjs';
import { organizarAgenda, marcarPostagem, reagendar, configPostagem, dataLocal, PLATAFORMAS } from './lib/agenda.mjs';

carregarEnv();
const config = lerConfig();
const PORTA = config.painel?.porta ?? 4321;
const HOST = config.painel?.acesso_pela_rede_local ? '0.0.0.0' : '127.0.0.1';
const ARQ_PAINEL = caminho('producao', 'painel.json');

// ---------- preferências do painel ----------
function lerPainel() {
  const padrao = { autopiloto: false, meta: config.meta_diaria ?? 2, ultima_tentativa_concorrencia: null };
  return fs.existsSync(ARQ_PAINEL) ? { ...padrao, ...lerJson(ARQ_PAINEL) } : padrao;
}
function salvarPainel(mudancas) {
  salvarJson(ARQ_PAINEL, { ...lerPainel(), ...mudancas });
}

// ---------- log ao vivo ----------
const linhasLog = [];
const ouvintes = new Set();
// Nunca mostra token ou segredo no log (a Meta repete o token inteiro nas mensagens de erro).
const esconderSegredos = (t) => String(t)
  .replace(/\b(EAA|IGAA|IGQ)[A-Za-z0-9_-]{12,}/g, (m) => `${m.slice(0, 6)}…(token escondido)`)
  .replace(/\b[0-9a-f]{32}\b/g, '…(segredo escondido)')
  .replace(/\b\d{6,}:[A-Za-z0-9_-]{30,}\b/g, '…(token do telegram escondido)');
function log(texto) {
  const linha = `${new Date().toLocaleTimeString('pt-BR')}  ${esconderSegredos(texto)}`;
  linhasLog.push(linha);
  if (linhasLog.length > 600) linhasLog.shift();
  for (const res of ouvintes) res.write(`data: ${JSON.stringify(linha)}\n\n`);
  process.stdout.write(`${linha}\n`);
}

// ---------- fila de tarefas (uma por vez) ----------
const filaTarefas = [];
let tarefaAtual = null;

function enfileirar(rotulo, executar) {
  filaTarefas.push({ rotulo, executar });
  log(`➕ na fila: ${rotulo}`);
  processarFila();
}

async function processarFila() {
  if (tarefaAtual || !filaTarefas.length) return;
  tarefaAtual = filaTarefas.shift();
  log(`▶️  ${tarefaAtual.rotulo}`);
  try {
    const r = await tarefaAtual.executar();
    if (r && typeof r.codigo === 'number' && r.codigo !== 0) gerente.tarefaFalhou(tarefaAtual.rotulo, r.saida).catch(() => {});
  } catch (erro) {
    log(`❌ ${erro.message}`);
    gerente.tarefaFalhou(tarefaAtual.rotulo, erro.message).catch(() => {});
  }
  tarefaAtual = null;
  setImmediate(processarFila);
}

// Roda um script do estúdio e joga a saída no log.
function rodar(script, args = []) {
  return new Promise((resolve) => {
    const filho = spawn(process.execPath, [caminho('estudio', script), ...args], { cwd: caminho(), env: process.env });
    let saida = '';
    const ler = (dado) => {
      saida += dado;
      for (const l of String(dado).split(/\r?\n/)) if (l.trim()) log(`   ${l}`);
    };
    filho.stdout.on('data', ler);
    filho.stderr.on('data', ler);
    filho.on('close', (codigo) => resolve({ codigo, saida }));
  });
}

// Leva um vídeo da etapa em que está até "pra aprovar" (ou até travar esperando você).
async function produzir(id, { forcar = false } = {}) {
  let video = acharVideo(id);
  if (!video) throw new Error(`vídeo ${id} não existe`);
  const temRoteiro = () => fs.existsSync(caminho('roteiros', `${id}.json`));
  if ((video.status === 'pauta' || (video.status === 'erro' && !temRoteiro())) && video.pauta_arquivo) {
    await rodar('roteiro.mjs', [video.pauta_arquivo]);
    video = acharVideo(id);
    // Trava: se o script morreu no meio, não deixa o vídeo preso (nem o piloto tentando pra sempre).
    if (['pauta', 'roteirizando'].includes(video.status)) {
      video = atualizarVideo(id, { status: 'erro', erro: 'o roteirista parou sem terminar. veja o log.' });
    }
  }
  const podeRenderizar = video.status === 'roteiro' || (video.status === 'erro' && temRoteiro()) || (forcar && video.status === 'esperando_voce');
  if (podeRenderizar && !temRoteiro()) {
    atualizarVideo(id, { status: video.pauta_arquivo ? 'pauta' : 'erro', erro: 'roteiro sumiu; refaça o roteiro.' });
    return;
  }
  if (podeRenderizar) {
    await rodar('video.mjs', forcar ? [id, '--forcar'] : [id]);
    video = acharVideo(id);
    if (['roteiro', 'renderizando'].includes(video.status)) {
      atualizarVideo(id, { status: 'erro', erro: 'o render parou sem terminar. veja o log.' });
    }
  }
}

function produzirNaFila(id, opcoes) {
  const video = acharVideo(id);
  enfileirar(`produzir "${video?.titulo ?? id}"`, () => produzir(id, opcoes));
}

// ---------- piloto automático ----------
const EM_ANDAMENTO = ['roteirizando', 'renderizando'];

function diasDesde(iso) {
  return iso ? (Date.now() - new Date(iso).getTime()) / 864e5 : Infinity;
}

function playbookEm() {
  const arq = caminho('producao', 'playbook.md');
  return fs.existsSync(arq) ? fs.statSync(arq).mtime.toISOString() : null;
}

function temFonteDeConcorrencia() {
  return Boolean(process.env.YOUTUBE_API_KEY) || fs.existsSync(caminho('producao', 'links-virais.txt'));
}

function temLinksPostados() {
  return lerEstado().videos.some((v) => Object.values(v.postagens ?? {}).some((p) => p.link) || v.metricas_manual);
}

// Instagram automático: chegou o horário de um vídeo aprovado e ele ainda não foi pro Insta? Publica.
// (Funciona com o painel aberto e o PC ligado. Tenta no máximo 3 vezes por vídeo.)
const instagramAuto = () => Boolean(process.env.INSTAGRAM_TOKEN) && config.postagem?.instagram_automatico !== false;
function postarInstagramNaHora() {
  if (!instagramAuto()) return false;
  const agora = dataLocal(new Date());
  const v = lerEstado().videos.find((x) => x.status === 'aprovado' && x.agendado_para && x.agendado_para <= agora
    && !x.postagens?.instagram?.feito && (x.tentativas_instagram ?? 0) < 3);
  if (!v) return false;
  atualizarVideo(v.id, { tentativas_instagram: (v.tentativas_instagram ?? 0) + 1 });
  enfileirar(`postar no instagram: "${v.titulo ?? v.id}"`, () => rodar('instagram.mjs', [v.id]));
  return true;
}

// Aprovar sozinho: vídeo de situação inventada que renderizou sem aviso vai direto pra agenda.
// História real e explicação de clipe continuam esperando você (fatos e pessoas de verdade).
// Com o crítico ligado, só aprova se ele deu nota boa. Nota ruim: tenta consertar UMA vez sozinho
// (refaz o roteiro com os problemas que ele apontou, ou renderiza de novo).
const criticoLigado = () => config.critico?.usar !== false;
const notaMinima = () => config.critico?.nota_minima ?? 7;
function aprovarSozinho() {
  if (!lerPainel().aprovar_sozinho) return;
  for (const v of lerEstado().videos) {
    if (v.status !== 'pra_aprovar' || v.origem !== 'inventada' || v.com_avisos) continue;
    if (criticoLigado()) {
      if (!v.critica) continue; // espera o crítico assistir
      if (v.critica.nota < notaMinima() || v.critica.veredito !== 'aprovar') {
        if (!v.consertado_pelo_critico && ['refazer_roteiro', 'renderizar_de_novo'].includes(v.critica.veredito)) {
          const problemas = (v.critica.problemas ?? []).join(' / ');
          if (v.critica.veredito === 'refazer_roteiro') {
            salvarDirecao(v.id, `O crítico deu ${v.critica.nota}/10. Conserte: ${problemas}`);
            atualizarVideo(v.id, { status: 'pauta', consertado_pelo_critico: true, critica: null });
          } else {
            atualizarVideo(v.id, { status: 'roteiro', consertado_pelo_critico: true, critica: null });
          }
          log(`🔁 crítico deu ${v.critica.nota}/10 pra "${v.titulo}": ${v.critica.veredito.replace('_', ' ')} sozinho`);
        }
        continue; // fica esperando você
      }
    }
    atualizarVideo(v.id, { status: 'aprovado', aprovado_sozinho: true });
    log(`✅ aprovado sozinho: "${v.titulo ?? v.id}"${v.critica ? ` (crítico ${v.critica.nota}/10)` : ''}`);
  }
}

// Crítico: assiste todo vídeo que chega em "pra aprovar" (no máximo 2 tentativas por vídeo).
function criticarPendentes() {
  if (!criticoLigado()) return false;
  const v = lerEstado().videos.find((x) => x.status === 'pra_aprovar' && !x.critica && (x.tentativas_critico ?? 0) < 2);
  if (!v) return false;
  atualizarVideo(v.id, { tentativas_critico: (v.tentativas_critico ?? 0) + 1 });
  enfileirar(`crítico assistindo "${v.titulo ?? v.id}"`, () => rodar('critico.mjs', [v.id]));
  return true;
}

// Funil: confere os comentários a cada 5 min (fora da fila: não usa o Claude e é rápido).
let funilRodando = false;
let ultimoFunil = 0;
function rodarFunil() {
  if (funilRodando || !process.env.INSTAGRAM_TOKEN || Date.now() - ultimoFunil < 5 * 60_000) return;
  if (!lerEstado().videos.some((v) => v.funil?.palavra && v.postagens?.instagram?.link)) return;
  funilRodando = true;
  ultimoFunil = Date.now();
  rodar('funil.mjs').finally(() => { funilRodando = false; });
}

// Gerente: lê as mensagens do bot, vigia o estúdio e marca que o painel está vivo.
let gerenteRodando = false;
async function tickGerente() {
  if (gerenteRodando) return;
  gerenteRodando = true;
  try {
    salvarPainel({ ultimo_sinal: new Date().toISOString() });
    if (gerente.gerenteLigado()) {
      const painel = lerPainel();
      await gerente.vigiar({ aprovarSozinho: painel.aprovar_sozinho, criticoLigado: criticoLigado(), raiz: caminho() });
    }
  } catch (erro) {
    log(`⚠️  gerente: ${erro.message}`);
  } finally {
    gerenteRodando = false;
  }
}

function tickAutopiloto() {
  tickGerente();
  try { aprovarSozinho(); organizarAgenda(); rodarFunil(); } catch (erro) { log(`⚠️  agenda: ${erro.message}`); }
  if (!tarefaAtual && !filaTarefas.length && postarInstagramNaHora()) return;
  if (!tarefaAtual && !filaTarefas.length && criticarPendentes()) return;
  const painel = lerPainel();
  if (!painel.autopiloto || tarefaAtual || filaTarefas.length) return;
  const estado = lerEstado();

  // 1. Playbook velho: atualiza a análise da concorrência (no máximo uma tentativa por dia).
  if (temFonteDeConcorrencia() && diasDesde(playbookEm()) >= (config.concorrencia?.atualizar_a_cada_dias ?? 7)
      && diasDesde(painel.ultima_tentativa_concorrencia) >= 1) {
    salvarPainel({ ultima_tentativa_concorrencia: new Date().toISOString() });
    enfileirar('analisar a concorrência (playbook vencido)', () => rodar('concorrencia.mjs'));
    return;
  }

  // 1b. Métricas: o analista lê os números a cada 12 h (só se já tiver link de vídeo postado).
  if (temLinksPostados() && diasDesde(painel.ultima_analise) >= 0.5) {
    salvarPainel({ ultima_analise: new Date().toISOString() });
    enfileirar('analista: ler métricas', () => rodar('analista.mjs'));
    return;
  }

  // 2. Meta do dia batida: descansa.
  if (contarProntosHoje() >= painel.meta) return;
  if (estado.videos.some((v) => EM_ANDAMENTO.includes(v.status))) return;

  // 3. Tem roteiro pronto: renderiza.
  const comRoteiro = estado.videos.find((v) => v.status === 'roteiro');
  if (comRoteiro) return produzirNaFila(comRoteiro.id);

  // 4. Escolhe a melhor pauta: real que não precisa gravar > inventada > real de jogo (vai pedir gravação).
  const pautas = estado.videos.filter((v) => v.status === 'pauta');
  // Intercala: se o último vídeo pronto foi de tendência, agora vai um geral, e vice-versa.
  const prontos = estado.videos.filter((v) => (v.historico ?? []).some((h) => h.status === 'pra_aprovar'))
    .sort((a, b) => (a.atualizado_em ?? '').localeCompare(b.atualizado_em ?? ''));
  const ultimoFoiTendencia = Boolean(prontos.at(-1)?.tendencia);
  const bonusTendencia = (v) => (Boolean(v.tendencia) !== ultimoFoiTendencia ? 2000 : 0);
  // Intercala ferramenta de IA com o resto (se o último foi ferramenta, agora vai outra coisa).
  const ultimoFoiFerramenta = prontos.at(-1)?.origem === 'ferramenta';
  const bonusFerramenta = (v) => ((v.origem === 'ferramenta') !== ultimoFoiFerramenta ? 1500 : 0);
  const pontuar = (v) => bonusTendencia(v) + bonusFerramenta(v) + (v.origem === 'real' && !v.precisa_gravacao ? 1000 + (v.pontos ?? 0) : v.origem === 'inventada' || v.origem === 'ferramenta' ? 500 : v.pontos ?? 0);
  pautas.sort((a, b) => pontuar(b) - pontuar(a));
  if (pautas.length) return produzirNaFila(pautas[0].id);

  // 5. Sem pauta: busca nos commits (a cada 12 h), garimpa ferramentas de IA (a cada 6 h) ou inventa.
  const temFerramentaNaFila = pautas.some((v) => v.origem === 'ferramenta');
  if (diasDesde(estado.ultima_busca_commits) >= 0.5) {
    enfileirar('buscar histórias nos seus commits', () => rodar('ler-repos.mjs'));
  } else if (config.garimpo?.usar !== false && !temFerramentaNaFila && diasDesde(lerPainel().ultimo_garimpo) >= 0.25) {
    salvarPainel({ ultimo_garimpo: new Date().toISOString() });
    enfileirar('garimpar ferramentas de IA no GitHub', () => rodar('garimpo.mjs', [String(config.garimpo?.por_rodada ?? 2)]));
  } else {
    enfileirar('inventar 3 situações', () => rodar('inventar.mjs', ['3']));
  }
}
gerente.painelAbriu(lerPainel().ultimo_sinal).catch(() => {});
// Controle remoto pelo Telegram (responde comandos e botões em segundos).
gerente.iniciarBot(
  (corpo) => acao(corpo),
  () => ({ piloto: lerPainel().autopiloto, tarefa: tarefaAtual?.rotulo }),
  caminho(),
).catch((erro) => log(`⚠️  bot do telegram parou: ${erro.message}`));
setInterval(tickAutopiloto, 30_000);

// ---------- voz: testar pronúncia e editar o dicionário ----------
let pythonAchado = null;
function acharPython() {
  if (pythonAchado) return pythonAchado;
  for (const cmd of [config.python, 'py', 'python', 'python3'].filter(Boolean)) {
    try {
      const r = spawnSync(cmd, ['--version'], { shell: process.platform === 'win32' });
      if (r.status === 0) return (pythonAchado = cmd);
    } catch { /* tenta o próximo */ }
  }
  throw new Error('não achei o Python. Rode o abrir-painel.bat, que instala.');
}

function falarTeste(texto, emocao) {
  return new Promise((ok, falha) => {
    const filho = spawn(acharPython(), [caminho('estudio', 'falar.py'), texto, emocao], {
      cwd: caminho(), shell: process.platform === 'win32', env: { ...process.env, PYTHONUTF8: '1' },
    });
    let saida = '';
    let erro = '';
    filho.stdout.on('data', (d) => { saida += d; });
    filho.stderr.on('data', (d) => { erro += d; });
    filho.on('close', (codigo) => (codigo === 0
      ? ok({ arquivo: `out/teste-voz.mp3`, falado: saida.match(/FALADO:(.*)/)?.[1]?.trim() ?? '' })
      : falha(new Error(erro.trim().split('\n').at(-1) || 'a voz falhou'))));
  });
}

const ARQ_PRONUNCIA = caminho('prompts', 'pronuncia.json');
function pronunciaComoTexto() {
  const d = fs.existsSync(ARQ_PRONUNCIA) ? lerJson(ARQ_PRONUNCIA) : {};
  return Object.entries(d).filter(([k]) => !k.startsWith('_')).map(([k, v]) => `${k} = ${v}`).join('\n');
}
function salvarPronuncia(texto) {
  const antigo = fs.existsSync(ARQ_PRONUNCIA) ? lerJson(ARQ_PRONUNCIA) : {};
  const novo = Object.fromEntries(Object.entries(antigo).filter(([k]) => k.startsWith('_')));
  for (const linha of String(texto).split(/\r?\n/)) {
    const m = linha.match(/^\s*(.+?)\s*=\s*(.+?)\s*$/);
    if (m) novo[m[1]] = m[2];
  }
  salvarJson(ARQ_PRONUNCIA, novo);
  log(`🗣️  dicionário de pronúncia salvo (${Object.keys(novo).length - 1} palavras)`);
}

// Grava chaves no .env sem você precisar editar o arquivo (troca a linha se já existir, inclusive comentada).
function escreverEnv(chaves) {
  const arq = caminho('.env');
  const linhas = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8').split(/\r?\n/) : [];
  const nomes = Object.keys(chaves);
  const mantidas = linhas.filter((l) => !nomes.some((n) => new RegExp(`^\\s*#?\\s*${n}\\s*=`).test(l)));
  while (mantidas.length && !mantidas.at(-1).trim()) mantidas.pop();
  for (const [n, v] of Object.entries(chaves)) {
    mantidas.push(`${n}=${v}`);
    process.env[n] = v;
  }
  fs.writeFileSync(arq, `${mantidas.join('\n')}\n`);
}

function conectarInstagram({ token, appId, segredo }) {
  const t = String(token ?? '').trim();
  const id = String(appId ?? '').trim();
  const s = String(segredo ?? '').trim();
  const chaves = {};
  if (t) {
    if (!/^(EAA|IGAA)[A-Za-z0-9_-]{40,}$/.test(t)) throw new Error('o token tem que começar com EAA (Facebook) ou IGAA (Instagram), sem espaço e sem nada grudado depois');
    if ((t.match(/EAA|IGAA/g) ?? []).length > 1) throw new Error('parece que tem dois tokens colados juntos. Cole só um');
    chaves.INSTAGRAM_TOKEN = t;
  }
  if (id) {
    if (!/^\d{8,20}$/.test(id)) throw new Error('o ID do app é só número');
    chaves.FACEBOOK_APP_ID = id;
  }
  if (s) {
    if (!/^[0-9a-f]{32}$/.test(s)) throw new Error('a chave secreta do app tem 32 letras e números (em Configurações do app → Básico → Mostrar). Não é o token');
    chaves.FACEBOOK_APP_SECRET = s;
  }
  if (!Object.keys(chaves).length) throw new Error('cole pelo menos o token');
  escreverEnv(chaves);
  fs.rmSync(caminho('producao', 'instagram-token.json'), { force: true }); // força refazer a conexão
  log(`🔑 credenciais do instagram salvas no .env (${Object.keys(chaves).join(', ')})`);
  enfileirar('testar a conexão com o instagram', () => rodar('instagram.mjs', ['testar']));
}

// ---------- ações do painel ----------
async function acao(corpo) {
  const { tipo, id } = corpo;
  switch (tipo) {
    case 'comando': {
      const texto = String(corpo.texto ?? '').trim();
      if (!texto) throw new Error('escreva o que você quer');
      enfileirar(`comando: "${texto}"`, async () => {
        const { saida } = await rodar('inventar.mjs', ['1', texto]);
        const ids = (saida.match(/IDS:(.*)/)?.[1] ?? '').split(',').filter(Boolean);
        for (const novo of ids) await produzir(novo);
      });
      return;
    }
    case 'buscar_pautas': return enfileirar('buscar histórias nos seus commits', () => rodar('ler-repos.mjs'));
    case 'buscar_clipes': return enfileirar('caçar clipes em alta', () => rodar('clipes.mjs'));
    case 'adicionar_clipe': {
      const url = String(corpo.url ?? '').trim();
      if (!/^https?:\/\//.test(url)) throw new Error('cole um link começando com http');
      const arq = caminho('producao', 'clipes.json');
      const lista = fs.existsSync(arq) ? lerJson(arq) : [];
      if (!lista.some((c) => c.url === url)) lista.unshift({ url, titulo: url, canal: '?', fonte: 'link colado', manual: true, em: new Date().toISOString() });
      return salvarJson(arq, lista);
    }
    case 'clipe_video': {
      const url = String(corpo.url ?? '').trim();
      const nota = String(corpo.nota ?? '').trim();
      return enfileirar(`explicar clipe: ${url}`, async () => {
        const { saida } = await rodar('clipe-pauta.mjs', nota ? [url, nota] : [url]);
        const novo = saida.match(/IDS:(.*)/)?.[1]?.trim();
        if (novo) await produzir(novo);
      });
    }
    case 'garimpar':
      salvarPainel({ ultimo_garimpo: new Date().toISOString() });
      return enfileirar('garimpar ferramentas de IA no GitHub', () => rodar('garimpo.mjs', [String(corpo.n ?? 2)]));
    case 'inventar': return enfileirar(`inventar ${corpo.n ?? 3} situações`, () => rodar('inventar.mjs', [String(corpo.n ?? 3)]));
    case 'concorrencia': return enfileirar('analisar a concorrência', () => rodar('concorrencia.mjs'));
    case 'produzir':
      salvarDirecao(id, corpo.direcao);
      return produzirNaFila(id);
    case 'direcao': return salvarDirecao(id, corpo.direcao);
    case 'refazer_capa': {
      const texto = String(corpo.texto ?? '').trim();
      return enfileirar(`capa de "${acharVideo(id)?.titulo ?? id}"`, () => rodar('capa.mjs', texto ? [id, texto] : [id]));
    }
    case 'forcar': return produzirNaFila(id, { forcar: true });
    case 'renderizar_de_novo':
      // mesmo roteiro, edição atual (layout, voz, efeitos, capa, marca d'água)
      atualizarVideo(id, { status: 'roteiro', erro: null, agendado_para: undefined, postagens: undefined, critica: null, tentativas_critico: 0 });
      return produzirNaFila(id);
    case 'refazer_roteiro':
      atualizarVideo(id, { status: 'pauta', erro: null, pergunta: null, pendencias: [], agendado_para: undefined, postagens: undefined, critica: null, tentativas_critico: 0 });
      return produzirNaFila(id);
    case 'responder': {
      const video = acharVideo(id);
      const arq = caminho(video.pauta_arquivo);
      const pauta = lerJson(arq);
      pauta.anotacoes_do_dev = `${pauta.anotacoes_do_dev ?? ''}\nPergunta: ${video.pergunta}\nResposta: ${corpo.resposta}`.trim();
      salvarJson(arq, pauta);
      atualizarVideo(id, { status: 'pauta', pergunta: null, pendencias: [] });
      return produzirNaFila(id);
    }
    case 'aprovar':
      atualizarVideo(id, { status: 'aprovado' });
      return organizarAgenda();
    case 'postado':
      for (const p of configPostagem().plataformas) marcarPostagem(id, p, { feito: true });
      return;
    case 'postagem': return marcarPostagem(id, corpo.plataforma, { feito: corpo.feito, link: corpo.link });
    case 'reagendar':
      reagendar(id, corpo.para);
      return organizarAgenda();
    case 'instagram_agora':
      atualizarVideo(id, { tentativas_instagram: 0 });
      return enfileirar(`postar no instagram: "${acharVideo(id)?.titulo ?? id}"`, () => rodar('instagram.mjs', [id]));
    case 'instagram_conectar': return conectarInstagram(corpo);
    case 'telegram_conectar': {
      const t = String(corpo.token ?? '').trim();
      if (!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(t)) throw new Error('o token do bot tem o formato 123456789:ABC... (copie inteiro da mensagem do BotFather)');
      escreverEnv({ TELEGRAM_TOKEN: t });
      log('🤖 token do telegram salvo. Agora mande /start pro seu bot no Telegram.');
      return;
    }
    case 'telegram_testar':
      return gerente.enviar(gerente.textoStatus({ piloto: lerPainel().autopiloto, tarefa: tarefaAtual?.rotulo })).then((ok) => {
        log(ok ? '🤖 mandei o status no telegram' : '🤖 não consegui mandar: confira o token e se você mandou /start pro bot');
      });
    case 'instagram_testar': return enfileirar('testar a conexão com o instagram', () => rodar('instagram.mjs', ['testar']));
    case 'pronuncia': return salvarPronuncia(corpo.texto);
    case 'criticar':
      atualizarVideo(id, { critica: null, tentativas_critico: 0 });
      return enfileirar(`crítico assistindo "${acharVideo(id)?.titulo ?? id}"`, () => rodar('critico.mjs', [id]));
    case 'funil': {
      const palavra = String(corpo.palavra ?? '').trim();
      const v = acharVideo(id);
      return void atualizarVideo(id, { funil: palavra ? { ...(v?.funil ?? {}), palavra, mensagem: String(corpo.mensagem ?? '').trim() } : null });
    }
    case 'analista':
      salvarPainel({ ultima_analise: new Date().toISOString() });
      return enfileirar('analista: ler métricas e tirar conclusões', () => rodar('analista.mjs', ['--forcar']));
    case 'descartar': return void atualizarVideo(id, { status: 'descartado' });
    case 'metricas': return void atualizarVideo(id, { metricas_manual: corpo.metricas });
    case 'autopiloto':
      salvarPainel({ autopiloto: Boolean(corpo.ligado) });
      log(corpo.ligado ? '🤖 piloto automático LIGADO' : '✋ piloto automático desligado');
      return setTimeout(tickAutopiloto, 500);
    case 'aprovar_sozinho':
      salvarPainel({ aprovar_sozinho: Boolean(corpo.ligado) });
      log(corpo.ligado ? '✅ aprovar sozinho LIGADO (só situações inventadas)' : '✋ aprovar sozinho desligado');
      return;
    case 'meta': return salvarPainel({ meta: Math.max(1, Math.min(10, Number(corpo.n) || 2)) });
    case 'salvar_links':
      fs.mkdirSync(caminho('producao'), { recursive: true });
      return fs.writeFileSync(caminho('producao', 'links-virais.txt'), String(corpo.texto ?? ''));
    case 'limpar_descartados': {
      const estado = lerEstado();
      estado.videos = estado.videos.filter((v) => v.status !== 'descartado');
      return salvarEstado(estado);
    }
    default: throw new Error(`ação desconhecida: ${tipo}`);
  }
}

// ---------- uploads (imagens do Gemini e gravações) ----------
const nomeSeguro = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9._-]/g, '-').replace(/^\.+/, '');
const EXT_IMAGEM = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };

function receberUpload(req, res, url) {
  const tipo = url.searchParams.get('tipo');
  const nome = nomeSeguro(url.searchParams.get('nome'));
  if (!nome) return responder(res, 400, { erro: 'nome inválido' });

  let destino;
  if (tipo === 'imagem') {
    const ext = EXT_IMAGEM[req.headers['content-type']] ?? '.png';
    for (const e of Object.values(EXT_IMAGEM)) fs.rmSync(caminho('public', 'expressoes', `${nome}${e}`), { force: true });
    destino = caminho('public', 'expressoes', `${nome}${ext}`);
  } else if (tipo === 'gravacao') {
    destino = caminho('public', 'gravacoes', /\.(mp4|png|jpe?g|webp)$/.test(nome) ? nome : `${nome}.mp4`);
  } else {
    return responder(res, 400, { erro: 'tipo inválido' });
  }

  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const arquivo = fs.createWriteStream(destino);
  req.pipe(arquivo);
  arquivo.on('finish', () => {
    log(`📥 recebido: ${path.relative(caminho(), destino)}`);
    if (tipo === 'imagem') {
      const antes = lerEstado().fila_imagens.find((i) => i.nome === nome)?.videos ?? [];
      imagemEntregue(nome);
      for (const vid of antes) if (acharVideo(vid)?.status === 'roteiro') produzirNaFila(vid);
    } else {
      const estado = lerEstado();
      for (const v of estado.videos.filter((x) => (x.gravacoes_faltando ?? []).some((g) => g.arquivo === path.basename(destino)))) {
        const restantes = v.gravacoes_faltando.filter((g) => g.arquivo !== path.basename(destino));
        const imagensPendentes = estado.fila_imagens.some((i) => i.videos.includes(v.id));
        atualizarVideo(v.id, {
          gravacoes_faltando: restantes,
          pendencias: (v.pendencias ?? []).filter((p) => !p.includes(path.basename(destino))),
          ...(restantes.length || imagensPendentes ? {} : { status: 'roteiro' }),
        });
        if (!restantes.length && !imagensPendentes) produzirNaFila(v.id);
      }
    }
    responder(res, 200, { ok: true });
  });
  arquivo.on('error', (e) => responder(res, 500, { erro: e.message }));
}

// ---------- arquivos (vídeos prontos e imagens), com suporte a Range pro player ----------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

function servirArquivo(req, res, arquivo, baixar = false) {
  if (!fs.existsSync(arquivo) || !fs.statSync(arquivo).isFile()) return responder(res, 404, { erro: 'não encontrado' });
  const tamanho = fs.statSync(arquivo).size;
  const cabecalhos = { 'content-type': TIPOS[path.extname(arquivo).toLowerCase()] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
  if (baixar) cabecalhos['content-disposition'] = `attachment; filename="${path.basename(arquivo)}"`;
  const intervalo = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (intervalo) {
    const ini = intervalo[1] ? Number(intervalo[1]) : 0;
    const fim = intervalo[2] ? Math.min(Number(intervalo[2]), tamanho - 1) : tamanho - 1;
    res.writeHead(206, { ...cabecalhos, 'content-range': `bytes ${ini}-${fim}/${tamanho}`, 'content-length': fim - ini + 1 });
    return fs.createReadStream(arquivo, { start: ini, end: fim }).pipe(res);
  }
  res.writeHead(200, { ...cabecalhos, 'content-length': tamanho });
  fs.createReadStream(arquivo).pipe(res);
}

function responder(res, codigo, dados) {
  res.writeHead(codigo, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(dados));
}

function lerCorpo(req) {
  return new Promise((resolve) => {
    let dados = '';
    req.on('data', (d) => { dados += d; });
    req.on('end', () => { try { resolve(JSON.parse(dados || '{}')); } catch { resolve({}); } });
  });
}

// O cartão da pauta mostra a história inteira antes de produzir.
function comResumoDaPauta(v) {
  if (v.status !== 'pauta' || !v.pauta_arquivo) return v;
  try {
    const p = lerJson(caminho(v.pauta_arquivo));
    const commit = p.commit ? `${p.projeto ?? ''}: ${p.commit.mensagem ?? ''}`.trim() : null;
    return {
      ...v,
      pauta: {
        situacao: p.situacao ?? p.resumo ?? commit,
        tentativas: p.tentativas ?? [],
        culpado: p.culpado ?? null,
        analogia: p.analogia ?? null,
        dica: p.dica_real ?? null,
        tendencia: p.tendencia ?? null,
        clipe: p.clipe?.titulo ?? p.clipe?.url ?? null,
        ferramenta: p.ferramenta ?? null,
        veredito: p.veredito ?? null,
        funil: p.funil ?? null,
        direcao: p.direcao_do_dev ?? '',
      },
    };
  } catch {
    return v;
  }
}

function salvarDirecao(id, texto) {
  const video = acharVideo(id);
  if (!video?.pauta_arquivo || typeof texto !== 'string') return;
  const arq = caminho(video.pauta_arquivo);
  const pauta = lerJson(arq);
  pauta.direcao_do_dev = texto.trim();
  salvarJson(arq, pauta);
}

function montarEstado() {
  const estado = lerEstado();
  const painel = lerPainel();
  const estilo = fs.readFileSync(caminho('prompts', 'estilo-personagem.md'), 'utf8').trim();
  const playbookArq = caminho('producao', 'playbook.md');
  const linksArq = caminho('producao', 'links-virais.txt');
  return {
    videos: estado.videos.filter((v) => v.status !== 'descartado').map(comResumoDaPauta),
    descartados: estado.videos.filter((v) => v.status === 'descartado').length,
    fila_imagens: estado.fila_imagens.map((i) => ({ ...i, prompt: `${estilo}\n\n${i.descricao}` })),
    imagem_base: acharExpressao(config.imagem_base ?? 'puto'),
    autopiloto: painel.autopiloto,
    meta: painel.meta,
    aprovar_sozinho: Boolean(painel.aprovar_sozinho),
    prontos_hoje: contarProntosHoje(),
    tarefa_atual: tarefaAtual?.rotulo ?? null,
    fila_tarefas: filaTarefas.map((t) => t.rotulo),
    playbook: fs.existsSync(playbookArq) ? fs.readFileSync(playbookArq, 'utf8') : '',
    playbook_em: playbookEm(),
    links_virais: fs.existsSync(linksArq) ? fs.readFileSync(linksArq, 'utf8') : '',
    tem_youtube_api: Boolean(process.env.YOUTUBE_API_KEY),
    tem_twitch_api: Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET),
    clipes: fs.existsSync(caminho('producao', 'clipes.json')) ? lerJson(caminho('producao', 'clipes.json')).slice(0, 60) : [],
    ultima_busca_commits: estado.ultima_busca_commits,
    postagem: { ...configPostagem(), links: Object.fromEntries(Object.entries(PLATAFORMAS).map(([k, p]) => [k, p.abrir])) },
    aprendizados: fs.existsSync(caminho('producao', 'aprendizados.md')) ? fs.readFileSync(caminho('producao', 'aprendizados.md'), 'utf8') : '',
    ultima_analise: painel.ultima_analise ?? null,
    instagram_auto: instagramAuto(),
    telegram: { ligado: gerente.gerenteLigado(), conectado: fs.existsSync(caminho('producao', 'gerente.json')) && Boolean(lerJson(caminho('producao', 'gerente.json')).chat_id) },
    pronuncia: pronunciaComoTexto(),
  };
}

// ---------- rotas ----------
const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (req.method === 'GET' && url.pathname === '/api/estado') return responder(res, 200, montarEstado());
    if (req.method === 'GET' && url.pathname === '/api/eventos') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      for (const l of linhasLog.slice(-200)) res.write(`data: ${JSON.stringify(l)}\n\n`);
      ouvintes.add(res);
      req.on('close', () => ouvintes.delete(res));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/acao') {
      await acao(await lerCorpo(req));
      return responder(res, 200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname === '/api/falar') {
      const { texto, emocao } = await lerCorpo(req);
      if (!String(texto ?? '').trim()) return responder(res, 400, { erro: 'escreva uma frase' });
      return responder(res, 200, await falarTeste(String(texto).slice(0, 400), String(emocao ?? 'puto')));
    }
    if (req.method === 'POST' && url.pathname === '/api/upload') return receberUpload(req, res, url);
    if (req.method === 'GET' && url.pathname.startsWith('/arquivo/')) {
      const rel = path.normalize(decodeURIComponent(url.pathname.slice('/arquivo/'.length)));
      if (!/^(out|public)[\\/]/.test(rel) || rel.includes('..')) return responder(res, 403, { erro: 'proibido' });
      return servirArquivo(req, res, caminho(rel), url.searchParams.has('baixar'));
    }
    if (req.method === 'GET') {
      const nome = url.pathname === '/' ? 'index.html' : path.basename(url.pathname);
      return servirArquivo(req, res, caminho('painel', nome));
    }
    responder(res, 404, { erro: 'não encontrado' });
  } catch (erro) {
    log(`❌ ${erro.message}`);
    responder(res, 500, { erro: erro.message });
  }
});

// Vídeo que ficou "no meio" quando o painel fechou volta pra etapa anterior.
const estadoInicial = lerEstado();
for (const v of estadoInicial.videos) {
  if (v.status === 'roteirizando') v.status = 'pauta';
  if (v.status === 'renderizando') v.status = 'roteiro';
}
salvarEstado(estadoInicial);
organizarAgenda();

servidor.on('error', (erro) => {
  if (erro.code === 'EADDRINUSE') {
    console.log(`\n  O painel já está aberto em outra janela (porta ${PORTA}). Use aquele, ou feche ele e abra de novo.\n`);
    process.exit(0);
  }
  throw erro;
});

servidor.listen(PORTA, HOST, () => {
  log(`🟢 painel no ar: http://localhost:${PORTA}${HOST === '0.0.0.0' ? ' (também acessível pela rede local)' : ''}`);
  if (lerPainel().autopiloto) log('🤖 piloto automático ligado');
});
