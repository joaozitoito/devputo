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
import { lerRegras } from './lib/claude.mjs';
import { lerEstado, salvarEstado, atualizarVideo, acharVideo, imagemEntregue, contarProntosHoje } from './lib/producao.mjs';
import * as gerente from './lib/gerente.mjs';
import { organizarAgenda, marcarPostagem, reagendar, configPostagem, dataLocal, PLATAFORMAS, replanejarAgenda, comprimirHoje } from './lib/agenda.mjs';
import { youtubeConectado, trocarCodigo, ESCOPOS } from './youtube.mjs';
import { tiktokConectado, urlDeLogin as loginTiktok, trocarCodigo as codigoTiktok } from './tiktok.mjs';
import { novaPauta as novaPautaEsquete, proximaEsquete } from './esquete-roteiro.mjs';
import { funisAtivos, metricas as metricasFunil, TEXTOS_PADRAO as TEXTOS_FUNIL } from './funil.mjs';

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
  .replace(/\b\d{6,}:[A-Za-z0-9_-]{30,}\b/g, '…(token do telegram escondido)')
  .replace(/GOCSPX-[A-Za-z0-9_-]+/g, 'GOCSPX-…(segredo escondido)')
  .replace(/\b1\/\/[A-Za-z0-9_-]{20,}/g, '…(token do google escondido)');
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

const filhosRodando = new Set();
// Botão cancelar: esvazia a fila, mata o que está rodando e devolve o vídeo pra etapa anterior.
function cancelarTudo() {
  const n = filaTarefas.length;
  filaTarefas.length = 0;
  for (const f of filhosRodando) f.kill();
  const estado = lerEstado();
  for (const v of estado.videos) {
    if (v.status === 'roteirizando') v.status = 'pauta';
    if (v.status === 'renderizando') v.status = 'roteiro';
  }
  salvarEstado(estado);
  log(`🛑 cancelado${tarefaAtual ? `: ${tarefaAtual.rotulo}` : ''}${n ? ` (+${n} na fila)` : ''}`);
}

// Roda um script do estúdio e joga a saída no log.
function rodar(script, args = []) {
  return new Promise((resolve) => {
    const filho = spawn(process.execPath, [caminho('estudio', script), ...args], { cwd: caminho(), env: process.env });
    filhosRodando.add(filho);
    let saida = '';
    const ler = (dado) => {
      saida += dado;
      for (const l of String(dado).split(/\r?\n/)) if (l.trim()) log(`   ${l}`);
    };
    filho.stdout.on('data', ler);
    filho.stderr.on('data', ler);
    filho.on('close', (codigo) => { filhosRodando.delete(filho); resolve({ codigo, saida }); });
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
  // Esquete 3D: o roteiro para e espera o dono aprovar antes de renderizar (render + vozes levam ~15 min)
  if (podeRenderizar && video.formato === 'esquete' && !video.esquete_aprovada && !forcar) {
    const r = lerJson(caminho('roteiros', `${id}.json`));
    atualizarVideo(id, {
      status: 'esperando_voce', aguarda_ok_esquete: true,
      pendencias: [`aprovar o roteiro da esquete 3D: "${r.gancho ?? r.titulo ?? video.titulo}" (leia no painel e aprove pra renderizar)`],
    });
    log(`✋ esquete esperando teu ok: ${r.titulo ?? video.titulo}`);
    return;
  }
  if (podeRenderizar) {
    if (video.formato === 'esquete' && !video.esquete_aprovada) atualizarVideo(id, { esquete_aprovada: true, aguarda_ok_esquete: false, pendencias: [] });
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
  return Boolean(process.env.YOUTUBE_API_KEY) || fs.existsSync(caminho('producao', 'links-virais.txt')) || (lerConfig().concorrencia?.instagram ?? []).length > 0;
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

// TikTok (modo rascunho): no horário, manda o vídeo pra caixa de entrada do app; você posta com um som
// em alta. Postar público direto exige a auditoria do app no TikTok. Tenta no máximo 3 vezes por vídeo.
const tiktokAuto = () => tiktokConectado() && config.postagem?.tiktok_automatico !== false;
function mandarTiktokNaHora() {
  if (!tiktokAuto()) return false;
  const agora = dataLocal(new Date());
  const v = lerEstado().videos.find((x) => x.status === 'aprovado' && x.agendado_para && x.agendado_para <= agora
    && !x.postagens?.tiktok?.feito && !x.tiktok_rascunho && (x.tentativas_tiktok ?? 0) < 3);
  if (!v) return false;
  atualizarVideo(v.id, { tentativas_tiktok: (v.tentativas_tiktok ?? 0) + 1 });
  enfileirar(`mandar pro rascunho do tiktok: "${v.titulo ?? v.id}"`, () => rodar('tiktok.mjs', [v.id]));
  return true;
}

// Aprovar sozinho: vídeo de situação inventada que renderizou sem aviso vai direto pra agenda.
// História real e explicação de clipe continuam esperando você (fatos e pessoas de verdade).
// Com o crítico ligado, só aprova se ele deu nota boa. Nota ruim: tenta consertar UMA vez sozinho
// (refaz o roteiro com os problemas que ele apontou, ou renderiza de novo).
// YouTube automático: todo aprovado com horário sobe JÁ AGENDADO no YouTube Studio (o PC não precisa
// estar ligado na hora de sair, só na hora de subir). Tenta no máximo 3 vezes por vídeo.
const youtubeAuto = () => youtubeConectado() && config.postagem?.youtube_automatico !== false;
function subirYoutube() {
  if (!youtubeAuto()) return false;
  const v = lerEstado().videos.filter((x) => x.status === 'aprovado' && x.agendado_para && !x.postagens?.youtube?.feito && (x.tentativas_youtube ?? 0) < 3)
    .sort((a, b) => a.agendado_para.localeCompare(b.agendado_para))[0];
  if (!v) return false;
  atualizarVideo(v.id, { tentativas_youtube: (v.tentativas_youtube ?? 0) + 1 });
  enfileirar(`subir pro youtube: "${v.titulo ?? v.id}"`, () => rodar('youtube.mjs', [v.id]));
  return true;
}
const temNoYoutube = (v) => /youtube\.com|youtu\.be/.test(v?.postagens?.youtube?.link ?? '');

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
            atualizarVideo(v.id, { status: 'pauta', consertado_pelo_critico: true, critica: null, ultima_critica: v.critica });
          } else {
            // mesmo roteiro, mas com os pontos do crítico aplicados antes do render
            atualizarVideo(v.id, { status: 'roteiro', consertado_pelo_critico: true, critica: null, ultima_critica: v.critica });
            enfileirar(`refazer "${v.titulo ?? v.id}" (aplicando a crítica)`, async () => {
              await rodar('revisar-roteiro.mjs', [v.id]);
              await produzir(v.id);
            });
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

// Funil: confere comentários e respostas no direct a cada 20 s (fora da fila: não usa o Claude e é rápido).
let funilRodando = false;
let ultimoFunil = 0;
function rodarFunil(forcar = false) {
  if (funilRodando || !process.env.INSTAGRAM_TOKEN || (!forcar && Date.now() - ultimoFunil < 18_000)) return;
  if (lerConfig().funil_pausado || !funisAtivos().length) return;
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
  // horário corrigido pela agenda num vídeo que já estava no youtube: muda lá também
  if (youtubeConectado()) {
    for (const v of lerEstado().videos.filter((x) => x.reagendar_youtube && x.agendado_para)) {
      atualizarVideo(v.id, { reagendar_youtube: false });
      enfileirar(`reagendar no youtube: "${v.titulo ?? v.id}"`, () => rodar('youtube.mjs', ['reagendar', v.id]));
    }
  }
  if (!tarefaAtual && !filaTarefas.length && postarInstagramNaHora()) return;
  if (!tarefaAtual && !filaTarefas.length && subirYoutube()) return;
  if (!tarefaAtual && !filaTarefas.length && mandarTiktokNaHora()) return;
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
  // Esquete 3D a cada N vídeos ("esquete": {"a_cada": N}; 0 = só quando você pedir).
  const aCada = Number(config.esquete?.a_cada ?? 0);
  if (aCada > 0 && prontos.length >= aCada - 1) {
    const recentes = prontos.slice(-(aCada - 1));
    const temEsquete = recentes.some((v) => v.formato === 'esquete') || pautas.some((v) => v.formato === 'esquete')
      || estado.videos.some((v) => v.formato === 'esquete' && ['roteiro', 'erro', 'esperando_voce', 'roteirizando', 'renderizando'].includes(v.status));
    if (!temEsquete) {
      const { pauta } = proximaEsquete();
      log(`🎭 vez do esquete 3D: ${pauta.titulo}`);
      return produzirNaFila(pauta.id);
    }
  }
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
  log,
).catch((erro) => log(`⚠️  bot do telegram parou: ${erro.message}`));
setInterval(tickAutopiloto, 30_000);
// funil a cada 20 s (resposta rápida pra quem comenta), separado do resto do piloto
setInterval(() => { try { rodarFunil(); } catch (erro) { log(`⚠️  funil: ${erro.message}`); } }, 20_000);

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
function zerarTentativas() {
  const estado = lerEstado();
  for (const v of estado.videos) if (v.status === 'aprovado' && !v.postagens?.youtube?.feito) v.tentativas_youtube = 0;
  salvarEstado(estado);
}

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
    case 'importar': {
      // vídeo feito fora (já subiu pelo /api/upload?tipo=video): entra na esteira em "pra aprovar"
      const arquivo = String(corpo.arquivo ?? '');
      if (!/^out\/importados\/[a-z0-9._-]+\.mp4$/.test(arquivo) || !fs.existsSync(caminho(arquivo))) throw new Error('arquivo importado não encontrado');
      const d = new Date();
      const carimbo = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
      const novoId = `imp-${carimbo}-${path.basename(arquivo, '.mp4').slice(0, 30)}`;
      atualizarVideo(novoId, {
        status: 'renderizando', origem: 'importado', arquivo,
        titulo: String(corpo.titulo ?? '').trim().slice(0, 120) || null,
        descricao: String(corpo.descricao ?? '').trim().slice(0, 1500) || null,
      });
      log(`📥 vídeo importado: ${arquivo}`);
      return enfileirar(`preparar o vídeo importado "${corpo.titulo || path.basename(arquivo)}"`, () => rodar('importar.mjs', [novoId]));
    }
    case 'esquete': {
      const { pauta } = novaPautaEsquete(String(corpo.tema ?? '').trim().slice(0, 200));
      log(`🎭 esquete 3D na fila${corpo.tema ? `: ${corpo.tema}` : ''}`);
      return produzirNaFila(pauta.id);
    }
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
    case 'renderizar_de_novo': {
      if (acharVideo(id)?.origem === 'importado') throw new Error('vídeo importado não tem roteiro pra renderizar: importe a versão nova');
      // mesmo roteiro, edição atual (layout, voz, efeitos, capa, marca d'água). Antes de renderizar,
      // aplica no roteiro o que o crítico apontou (se quiser) e as suas instruções (opcionais).
      const v = acharVideo(id);
      const instrucoes = String(corpo.instrucoes ?? '').trim().slice(0, 1500);
      const aplicar = corpo.aplicar_critica !== false;
      const critica = v?.critica ?? v?.ultima_critica ?? null;
      const revisar = Boolean(instrucoes) || (aplicar && critica?.problemas?.length > 0);
      atualizarVideo(id, { status: 'roteiro', erro: null, agendado_para: undefined, postagens: undefined, critica: null, ultima_critica: critica ?? undefined, tentativas_critico: 0 });
      return enfileirar(`refazer "${v?.titulo ?? id}"${revisar ? ' (aplicando a crítica/instruções)' : ''}`, async () => {
        if (revisar) await rodar('revisar-roteiro.mjs', [id, ...(instrucoes ? [instrucoes] : []), ...(aplicar ? [] : ['--sem-critica'])]);
        await produzir(id);
      });
    }
    case 'refazer_roteiro': {
      // roteiro novo do zero; leva junto o que o crítico reclamou e as suas instruções
      const v = acharVideo(id);
      const instrucoes = String(corpo.instrucoes ?? '').trim().slice(0, 1500);
      const critica = corpo.aplicar_critica !== false ? (v?.critica ?? v?.ultima_critica) : null;
      const partes = [
        instrucoes,
        critica?.problemas?.length ? `O crítico deu ${critica.nota}/10 na versão anterior. Não repita: ${critica.problemas.join(' / ')}` : '',
      ].filter(Boolean);
      if (partes.length) salvarDirecao(id, partes.join('\n'));
      atualizarVideo(id, { status: 'pauta', erro: null, pergunta: null, pendencias: [], agendado_para: undefined, postagens: undefined, critica: null, ultima_critica: critica ?? undefined, tentativas_critico: 0 });
      return produzirNaFila(id);
    }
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
    case 'desaprovar': {
      // devolve pra "pra aprovar": sai da agenda; se já estava agendado no youtube, fica privado lá
      // (quando aprovar de novo, ganha horário novo e o youtube é reagendado sozinho)
      const v = acharVideo(id);
      if (!v || v.status !== 'aprovado') throw new Error('só dá pra devolver vídeo aprovado que ainda não saiu');
      if (v.postagens?.instagram?.feito) throw new Error('esse já saiu no instagram; não dá pra desfazer daqui');
      atualizarVideo(id, { status: 'pra_aprovar', agendado_para: undefined, horario_manual: undefined, tentativas_instagram: 0, tentativas_youtube: 0, reagendar_youtube: Boolean(v.postagens?.youtube?.link) });
      if (youtubeConectado() && temNoYoutube(v)) enfileirar(`tirar do agendamento do youtube: "${v.titulo ?? id}"`, () => rodar('youtube.mjs', ['tirar', id]));
      log(`↩ "${v.titulo ?? id}" voltou pra aprovação`);
      return;
    }
    case 'postado':
      for (const p of configPostagem().plataformas) marcarPostagem(id, p, { feito: true });
      return;
    case 'postagem': return marcarPostagem(id, corpo.plataforma, { feito: corpo.feito, link: corpo.link });
    case 'reagendar': {
      reagendar(id, corpo.para);
      organizarAgenda();
      const v = acharVideo(id);
      if (youtubeConectado() && temNoYoutube(v) && v.agendado_para) enfileirar(`reagendar no youtube: "${v.titulo ?? id}"`, () => rodar('youtube.mjs', ['reagendar', id]));
      return;
    }
    case 'aplicar_horarios': {
      // usa os horários que o analista sugeriu (sempre dentro da janela 08:00–21:00)
      const r = lerRegras();
      const hs = [...new Set((r?.horarios_sugeridos ?? []).filter((h) => /^\d\d:\d\d$/.test(h) && h >= '08:00' && h <= '21:00'))].sort();
      if (!hs.length) throw new Error('o analista ainda não sugeriu horários (precisa de mais vídeos com números)');
      const arq = caminho('estudio.config.json');
      const c = JSON.parse(fs.readFileSync(arq, 'utf8'));
      c.postagem = { ...(c.postagem ?? {}), horarios: hs };
      c.meta_diaria = hs.length;
      fs.writeFileSync(arq, JSON.stringify(c, null, 2));
      salvarPainel({ meta: hs.length });
      replanejarAgenda();
      return log(`📅 horários do analista aplicados: ${hs.join(', ')} (${hs.length} por dia)`);
    }
    case 'espalhar_hoje': {
      const r = comprimirHoje();
      log(`📅 espalhados no resto de hoje: ${r.horarios.join(', ')}${r.sobrou ? ` (${r.sobrou} ficaram pros próximos dias)` : ''}`);
      for (const vid of r.mudados) {
        const v = acharVideo(vid);
        if (youtubeConectado() && temNoYoutube(v)) enfileirar(`reagendar no youtube: "${v.titulo ?? vid}"`, () => rodar('youtube.mjs', ['reagendar', vid]));
      }
      return;
    }
    case 'cancelar': return cancelarTudo();
    case 'zerar_falhas': {
      const estado = lerEstado();
      for (const v of estado.videos) if (v.status === 'aprovado') { v.tentativas_instagram = 0; v.tentativas_youtube = 0; v.tentativas_tiktok = 0; }
      return salvarEstado(estado);
    }
    case 'instagram_agendar_tudo':
      zerarTentativas();
      organizarAgenda();
      return log('📅 aprovados na agenda. o youtube sobe já agendado; o insta sai na hora (painel aberto)');
    case 'youtube_salvar': {
      const clientId = String(corpo.clientId ?? '').trim();
      const segredo = String(corpo.segredo ?? '').trim();
      if (!/\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error('o ID do cliente termina em .apps.googleusercontent.com');
      if (!/^GOCSPX-/.test(segredo)) throw new Error('a chave secreta do cliente começa com GOCSPX-');
      escreverEnv({ YOUTUBE_CLIENT_ID: clientId, YOUTUBE_CLIENT_SECRET: segredo });
      return log('🔑 cliente do youtube salvo no .env. agora entre com o google');
    }
    case 'youtube_testar': return enfileirar('testar o youtube', () => rodar('youtube.mjs', ['testar']));
    case 'tiktok_salvar': {
      const chave = String(corpo.chave ?? '').trim();
      const segredo = String(corpo.segredo ?? '').trim();
      if (!/^[A-Za-z0-9]{10,40}$/.test(chave)) throw new Error('a client key do tiktok tem só letras e números (copie do app em developers.tiktok.com)');
      if (segredo.length < 16) throw new Error('a client secret do tiktok parece incompleta');
      escreverEnv({ TIKTOK_CLIENT_KEY: chave, TIKTOK_CLIENT_SECRET: segredo });
      return log('🔑 app do tiktok salvo no .env. agora entre com o tiktok');
    }
    case 'tiktok_testar': return enfileirar('testar o tiktok', () => rodar('tiktok.mjs', ['testar']));
    case 'tiktok_agora':
      atualizarVideo(id, { tentativas_tiktok: 0, tiktok_rascunho: undefined });
      return enfileirar(`mandar pro rascunho do tiktok: "${acharVideo(id)?.titulo ?? id}"`, () => rodar('tiktok.mjs', [id]));
    case 'youtube_conferir': return enfileirar('conferir os vídeos no youtube', () => rodar('youtube.mjs', ['conferir']));
    case 'youtube_agora':
      atualizarVideo(id, { tentativas_youtube: 0 });
      return enfileirar(`subir pro youtube: "${acharVideo(id)?.titulo ?? id}"`, () => rodar('youtube.mjs', [id]));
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
      const novo = palavra ? { ...(v?.funil ?? {}), palavra, link: String(corpo.link ?? '').trim(), texto_extra: String(corpo.texto_extra ?? corpo.mensagem ?? '').trim() } : null;
      if (novo) delete novo.mensagem;
      atualizarVideo(id, { funil: novo });
      if (novo) setTimeout(() => rodarFunil(true), 500); // já processa os comentários dos últimos 7 dias
      return;
    }
    case 'funil_textos': {
      const arq = caminho('estudio.config.json');
      const c = JSON.parse(fs.readFileSync(arq, 'utf8'));
      const t = {};
      for (const k of ['entrega', 'oferta', 'reenvio']) if (typeof corpo[k] === 'string' && corpo[k].trim()) t[k] = corpo[k].trim();
      if (typeof corpo.respostas_publicas === 'string') t.respostas_publicas = corpo.respostas_publicas.split('\n').map((x) => x.trim()).filter(Boolean);
      c.funil_textos = t;
      if (typeof corpo.oferta_link === 'string') c.funil_oferta = { ...(c.funil_oferta ?? {}), link: /^https?:\/\//.test(corpo.oferta_link) ? corpo.oferta_link : '' };
      fs.writeFileSync(arq, JSON.stringify(c, null, 2));
      return log('💬 textos do funil salvos');
    }
    case 'funil_pausar': {
      const arq = caminho('estudio.config.json');
      const c = JSON.parse(fs.readFileSync(arq, 'utf8'));
      c.funil_pausado = Boolean(corpo.pausado);
      fs.writeFileSync(arq, JSON.stringify(c, null, 2));
      return log(c.funil_pausado ? '⏸️  funis pausados' : '▶️  funis ligados');
    }
    case 'motor_voz': {
      const arq = caminho('estudio.config.json');
      const c = JSON.parse(fs.readFileSync(arq, 'utf8'));
      c.motor_voz = corpo.motor === 'omnivoice' ? 'omnivoice' : 'chatterbox';
      fs.writeFileSync(arq, JSON.stringify(c, null, 2));
      return log(`🎙️  motor de voz: ${c.motor_voz}`);
    }
    case 'funil_reprocessar':
      log('🔁 reprocessando os comentários dos últimos 7 dias');
      return void rodarFunil(true);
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
    case 'meta':
      salvarPainel({ meta: Math.max(1, Math.min(10, Number(corpo.n) || 2)) });
      return replanejarAgenda();
    case 'salvar_concorrentes': {
      // perfis do Instagram do nicho (um por linha ou separados por vírgula) e hashtags
      const lista = (t) => [...new Set(String(t ?? '').split(/[\s,;]+/).map((x) => x.trim().replace(/^[@#]/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '').toLowerCase()).filter((x) => /^[a-z0-9._]{1,30}$/.test(x)))];
      const arq = caminho('estudio.config.json');
      const c = JSON.parse(fs.readFileSync(arq, 'utf8'));
      c.concorrencia = { ...(c.concorrencia ?? {}), instagram: lista(corpo.perfis), hashtags_instagram: lista(corpo.hashtags).slice(0, 4) };
      fs.writeFileSync(arq, JSON.stringify(c, null, 2));
      return log(`🕵️  concorrência: ${c.concorrencia.instagram.length} perfis do Instagram, ${c.concorrencia.hashtags_instagram.length} hashtags`);
    }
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
  } else if (tipo === 'video') {
    destino = caminho('out', 'importados', `${nome.replace(/\.mp4$/, '')}.mp4`);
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
    } else if (tipo === 'gravacao') {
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
    responder(res, 200, { ok: true, arquivo: path.relative(caminho(), destino).replace(/\\/g, '/') });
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
  // esquete esperando o ok: manda o roteiro inteiro pro painel ler
  if (v.aguarda_ok_esquete && v.status === 'esperando_voce') {
    try {
      const r = lerJson(caminho('roteiros', `${v.id}.json`));
      return { ...v, roteiro_esquete: { titulo: r.titulo, gancho: r.gancho, cenario: r.cenario, obra: r.obra, falas: (r.falas ?? []).map((f) => ({ quem: f.quem, texto: f.texto, etiqueta: f.etiqueta, numero: f.numero })), legenda: r.legenda_post } };
    } catch { return v; }
  }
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
    funil: (() => {
      const reg = fs.existsSync(caminho('producao', 'funil.json')) ? lerJson(caminho('producao', 'funil.json')) : {};
      const met = metricasFunil(reg);
      const cfg = lerConfig();
      const vistos = new Set();
      const funis = funisAtivos(estado, cfg).filter((f) => !vistos.has(f.id) && vistos.add(f.id)).map((f) => ({
        id: f.id, palavra: f.palavra, titulo: f.id === 'padrao' ? 'funil padrão (todo vídeo sem funil próprio)' : f.video.titulo, ...(met[f.id] ?? {}),
      }));
      return { pausado: Boolean(cfg.funil_pausado), textos: { ...TEXTOS_FUNIL, ...(cfg.funil_textos ?? {}) }, oferta_link: cfg.funil_oferta?.link ?? '', funis, eventos: (reg.eventos ?? []).slice(-40).reverse() };
    })(),
    concorrentes_instagram: (() => { try { const c = JSON.parse(fs.readFileSync(caminho('estudio.config.json'), 'utf8')).concorrencia ?? {}; return { perfis: c.instagram ?? [], hashtags: c.hashtags_instagram ?? [] }; } catch { return { perfis: [], hashtags: [] }; } })(),
    voz: { motor: lerConfig().motor_voz ?? 'chatterbox', omnivoice_instalado: ['.venv-omni/Scripts/python.exe', '.venv-omni/bin/python'].some((x) => fs.existsSync(caminho(x))) },
    tem_youtube_api: Boolean(process.env.YOUTUBE_API_KEY),
    tem_twitch_api: Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET),
    clipes: fs.existsSync(caminho('producao', 'clipes.json')) ? lerJson(caminho('producao', 'clipes.json')).slice(0, 60) : [],
    ultima_busca_commits: estado.ultima_busca_commits,
    postagem: { ...configPostagem(), links: Object.fromEntries(Object.entries(PLATAFORMAS).map(([k, p]) => [k, p.abrir])) },
    aprendizados: fs.existsSync(caminho('producao', 'aprendizados.md')) ? fs.readFileSync(caminho('producao', 'aprendizados.md'), 'utf8') : '',
    ultima_analise: painel.ultima_analise ?? null,
    youtube_auto: youtubeAuto(),
    tiktok_auto: tiktokAuto(),
    tiktok_volta: `http://localhost:${PORTA}/tiktok/volta/`,
    critico: { usar: criticoLigado(), nota_minima: notaMinima() },
    regras: lerRegras(),
    horarios_atuais: lerConfig().postagem?.horarios ?? [],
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
    // login do google pro youtube (cliente "app para computador": volta pro localhost)
    const voltaYoutube = `http://localhost:${PORTA}/youtube/volta`;
    if (req.method === 'GET' && url.pathname === '/youtube/conectar') {
      if (!process.env.YOUTUBE_CLIENT_ID) return responder(res, 400, { erro: 'salve o ID do cliente do youtube primeiro' });
      const q = new URLSearchParams({ client_id: process.env.YOUTUBE_CLIENT_ID, redirect_uri: voltaYoutube, response_type: 'code', scope: ESCOPOS, access_type: 'offline', prompt: 'consent' });
      res.writeHead(302, { location: `https://accounts.google.com/o/oauth2/v2/auth?${q}` });
      return res.end();
    }
    if (req.method === 'GET' && url.pathname === '/youtube/volta') {
      const code = url.searchParams.get('code');
      if (!code) throw new Error(`o google não autorizou (${url.searchParams.get('error') ?? 'sem código'})`);
      await trocarCodigo(code, voltaYoutube);
      log('✅ youtube conectado');
      res.writeHead(302, { location: '/' });
      return res.end();
    }
    // login do tiktok (Login Kit desktop: volta pro localhost, com PKCE)
    const voltaTiktok = `http://localhost:${PORTA}/tiktok/volta/`;
    if (req.method === 'GET' && url.pathname === '/tiktok/conectar') {
      if (!process.env.TIKTOK_CLIENT_KEY) return responder(res, 400, { erro: 'salve a client key do tiktok primeiro' });
      res.writeHead(302, { location: loginTiktok(voltaTiktok) });
      return res.end();
    }
    if (req.method === 'GET' && (url.pathname === '/tiktok/volta/' || url.pathname === '/tiktok/volta')) {
      const code = url.searchParams.get('code');
      if (!code) throw new Error(`o tiktok não autorizou (${url.searchParams.get('error_description') ?? url.searchParams.get('error') ?? 'sem código'})`);
      await codigoTiktok(code, url.searchParams.get('state'));
      log('✅ tiktok conectado');
      res.writeHead(302, { location: '/' });
      return res.end();
    }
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
