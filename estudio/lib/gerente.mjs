// Agente gerente: vigia o estúdio e te chama no Telegram só quando precisa de você.
// Também manda um resumo do dia (22h) e responde /status e /resumo no chat do bot.
//
// Configuração: TELEGRAM_TOKEN no .env (o painel tem um campo pra isso). Depois de colar,
// mande /start pro seu bot: o estúdio guarda o seu chat e passa a falar só com você.
import fs from 'node:fs';
import { caminho, lerJson, salvarJson, carregarEnv } from './util.mjs';
import { lerEstado } from './producao.mjs';

carregarEnv();
const ARQ = caminho('producao', 'gerente.json');
const ler = () => (fs.existsSync(ARQ) ? lerJson(ARQ) : { avisados: {}, offset: 0 });
const salvar = (d) => salvarJson(ARQ, d);

const token = () => process.env.TELEGRAM_TOKEN?.trim();
async function tg(metodo, corpo) {
  const r = await fetch(`https://api.telegram.org/bot${token()}/${metodo}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo ?? {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`Telegram: ${j.description ?? r.status}`);
  return j.result;
}

export const gerenteLigado = () => Boolean(token());

export async function enviar(texto) {
  if (!token()) return false;
  const d = ler();
  if (!d.chat_id) return false;
  try {
    await tg('sendMessage', { chat_id: d.chat_id, text: texto, parse_mode: 'HTML', disable_web_page_preview: true });
    return true;
  } catch {
    return false;
  }
}

// Avisa uma vez por "chave" (e de novo só depois do intervalo, em horas).
export async function avisar(chave, texto, intervaloHoras = 1e6) {
  const d = ler();
  const ultimo = d.avisados[chave];
  if (ultimo && (Date.now() - new Date(ultimo).getTime()) / 3_600_000 < intervaloHoras) return;
  d.avisados[chave] = new Date().toISOString();
  // limpa avisos com mais de 30 dias
  for (const [k, v] of Object.entries(d.avisados)) if (Date.now() - new Date(v).getTime() > 30 * 86_400_000) delete d.avisados[k];
  salvar(d);
  await enviar(texto);
}

const esc = (s) => String(s ?? '').replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
const hojeISO = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso do PC

export function textoStatus(extra = {}) {
  const e = lerEstado();
  const por = (s) => e.videos.filter((v) => v.status === s);
  const proximos = por('aprovado').filter((v) => v.agendado_para).sort((a, b) => a.agendado_para.localeCompare(b.agendado_para)).slice(0, 3);
  return [
    '<b>📊 devputo agora</b>',
    `pautas: ${por('pauta').length} · produzindo: ${por('roteiro').length + por('renderizando').length + por('roteirizando').length}`,
    `pra aprovar: ${por('pra_aprovar').length} · esperando você: ${por('esperando_voce').length} · com erro: ${por('erro').length}`,
    `aprovados na agenda: ${por('aprovado').length}`,
    proximos.length ? `próximos: ${proximos.map((v) => `${v.agendado_para.slice(11)} ${esc(v.titulo)}`).join(' | ')}` : 'agenda vazia ⚠️',
    extra.piloto !== undefined ? `piloto automático: ${extra.piloto ? 'ligado' : 'desligado'}` : '',
    extra.tarefa ? `fazendo agora: ${esc(extra.tarefa)}` : '',
  ].filter(Boolean).join('\n');
}

export function textoResumo() {
  const e = lerEstado();
  const hoje = hojeISO();
  const doDia = (v, status) => (v.historico ?? []).some((h) => h.status === status && new Date(h.em).toLocaleDateString('sv-SE') === hoje);
  const produzidos = e.videos.filter((v) => doDia(v, 'pra_aprovar'));
  const postados = e.videos.filter((v) => doDia(v, 'postado'));
  const comNumeros = e.videos.filter((v) => v.metricas?.total);
  const views = comNumeros.reduce((s, v) => s + v.metricas.total, 0);
  const top = [...comNumeros].sort((a, b) => b.metricas.total - a.metricas.total).slice(0, 3);
  const dms = e.videos.reduce((s, v) => s + (v.funil?.leads ?? 0), 0);
  const notas = produzidos.map((v) => v.critica?.nota).filter((n) => n != null);
  const amanha = new Date(Date.now() + 86_400_000).toLocaleDateString('sv-SE');
  const agendadosAmanha = e.videos.filter((v) => v.status === 'aprovado' && v.agendado_para?.startsWith(amanha)).length;
  return [
    `<b>🌙 resumo de hoje (${hoje.split('-').reverse().join('/')})</b>`,
    `produzidos: ${produzidos.length}${notas.length ? ` · nota média do crítico: ${(notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1)}` : ''}`,
    `postados: ${postados.length}`,
    `views somadas (todos os vídeos): ${views.toLocaleString('pt-BR')}${dms ? ` · DMs do funil: ${dms}` : ''}`,
    top.length ? `top: ${top.map((v) => `${esc(v.titulo)} (${v.metricas.total.toLocaleString('pt-BR')})`).join(' | ')}` : '',
    `amanhã: ${agendadosAmanha} vídeo(s) na agenda${agendadosAmanha < 3 ? ' ⚠️ pouca coisa' : ''}`,
  ].filter(Boolean).join('\n');
}

// ---------- controle remoto ----------
// Botões: o Telegram só aceita 64 bytes por botão, então guardamos a ação e mandamos um número.
function botao(texto, acao) {
  const d = ler();
  d.botoes ??= {};
  d.prox_botao = (d.prox_botao ?? 0) + 1;
  d.botoes[d.prox_botao] = { ...acao, em: new Date().toISOString() };
  const chaves = Object.keys(d.botoes);
  if (chaves.length > 300) for (const k of chaves.slice(0, chaves.length - 300)) delete d.botoes[k];
  salvar(d);
  return { text: texto, callback_data: `b:${d.prox_botao}` };
}

async function enviarArquivo(metodo, campo, arquivo, legenda, teclado) {
  const d = ler();
  if (!d.chat_id || !fs.existsSync(arquivo)) return false;
  const tamanho = fs.statSync(arquivo).size;
  if (tamanho > 49 * 1024 * 1024) {
    await enviar(`${legenda}\n\n(o arquivo tem ${(tamanho / 1048576).toFixed(0)} MB, maior que o limite de 50 MB do Telegram)`);
    return false;
  }
  const form = new FormData();
  form.set('chat_id', String(d.chat_id));
  form.set(campo, new Blob([fs.readFileSync(arquivo)]), arquivo.split(/[\\/]/).pop());
  form.set('caption', legenda.slice(0, 1024));
  form.set('parse_mode', 'HTML');
  if (campo === 'video') form.set('supports_streaming', 'true');
  if (teclado) form.set('reply_markup', JSON.stringify({ inline_keyboard: teclado }));
  const r = await fetch(`https://api.telegram.org/bot${token()}/${metodo}`, { method: 'POST', body: form });
  return (await r.json().catch(() => ({}))).ok === true;
}

// Vídeo pronto pra aprovar: manda o mp4 com a nota do crítico e os botões.
export async function mandarPraAprovar(v, raiz) {
  const c = v.critica;
  const legenda = [
    `🎬 <b>${esc(v.titulo)}</b>`,
    c ? `crítico: <b>${c.nota}/10</b> · ${esc(c.resumo ?? '')}` : '',
    ...(c?.problemas ?? []).slice(0, 3).map((p) => `• ${esc(p)}`),
    v.funil?.palavra ? `funil: comenta "${esc(v.funil.palavra)}"` : '',
  ].filter(Boolean).join('\n');
  return enviarArquivo('sendVideo', 'video', `${raiz}/${v.arquivo}`, legenda, [
    [botao('✅ aprovar', { tipo: 'aprovar', id: v.id }), botao('🗑 descartar', { tipo: 'descartar', id: v.id })],
    [botao('🔁 refazer roteiro', { tipo: 'refazer_roteiro', id: v.id }), botao('🎬 renderizar de novo', { tipo: 'renderizar_de_novo', id: v.id })],
  ]);
}

// Kit de postagem: vídeo + capa + título + legenda pra postar no TikTok/YouTube pelo celular.
export async function mandarKit(v, raiz, pendentes) {
  const d = ler();
  d.ultimo_kit = v.id;
  salvar(d);
  const titulo = `${String(v.titulo ?? '').replace(/[{}]/g, '').slice(0, 88)} #shorts`;
  await enviarArquivo('sendVideo', 'video', `${raiz}/${v.arquivo}`, `📲 <b>${esc(v.titulo)}</b>\nhorário: <b>${esc(v.agendado_para?.slice(11))}</b> · falta: ${pendentes.join(' e ')}`,
    [pendentes.map((p) => botao(`✅ postei no ${p}`, { tipo: 'postagem', id: v.id, plataforma: p, feito: true }))]);
  if (v.capa) await enviarArquivo('sendDocument', 'document', `${raiz}/${v.capa}`, 'capa (mande como arquivo pra não perder qualidade)');
  const legenda = `${v.legenda_post ?? ''}\n\n${(v.hashtags ?? []).join(' ')}`.replace(/\{([^}]+)\}/g, (_, x) => (x.length > 1 ? `${x[0]}*${x.slice(2)}` : x)).trim();
  await enviar(`título do youtube (toque pra copiar):\n<code>${esc(titulo)}</code>\n\nlegenda:\n<pre>${esc(legenda)}</pre>\n\ndepois de postar, me manda o link do post aqui que eu guardo pro analista.`);
}

const AJUDA = `<b>comandos</b>
/status · o que está acontecendo agora
/resumo · resumo do dia
/fila · reenvia os vídeos esperando aprovação
/agenda · próximos horários
/piloto on|off · liga ou desliga o piloto automático
/sozinho on|off · aprovar sozinho (inventados com nota boa)
/meta 5 · vídeos por dia
/inventar · inventa 3 situações
/garimpar · garimpa ferramentas de IA

qualquer outra mensagem vira pedido pro estúdio (ex.: "faz um vídeo sobre deploy na sexta").
link do tiktok/youtube/instagram: eu guardo no último vídeo que te mandei.`;

// Loop do bot (long polling): responde comandos e botões em segundos.
// executar(corpo) é a mesma função das ações do painel; extra() devolve { piloto, tarefa }.
let botRodando = false;
// Menu de comandos que aparece no "/" do Telegram.
const MENU = [
  ['start', 'conectar este chat ao estúdio'], ['status', 'o que está acontecendo agora'], ['resumo', 'resumo do dia'],
  ['fila', 'vídeos esperando aprovação'], ['agenda', 'próximos horários'], ['piloto', 'on|off: piloto automático'],
  ['sozinho', 'on|off: aprovar sozinho'], ['meta', 'vídeos por dia (ex.: /meta 5)'], ['inventar', 'inventa 3 situações'],
  ['garimpar', 'garimpa ferramentas de IA'], ['ajuda', 'lista de comandos'],
];

export async function iniciarBot(executar, extra, raiz, logar = () => {}) {
  if (botRodando) return;
  botRodando = true;
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  let tokenPronto = null;
  let ultimoErro = '';
  for (;;) {
    if (!token()) { await esperar(30_000); continue; }
    if (tokenPronto !== token()) {
      // token novo: confere, registra o menu de comandos e avisa no log
      try {
        const eu = await tg('getMe');
        await tg('setMyCommands', { commands: MENU.map(([command, description]) => ({ command, description })) }).catch(() => {});
        await tg('deleteWebhook').catch(() => {}); // webhook ligado impede o getUpdates
        logar(`🤖 bot do telegram no ar: @${eu.username}${ler().chat_id ? '' : '. mande /start pra ele'}`);
        tokenPronto = token();
        ultimoErro = '';
      } catch (erro) {
        if (erro.message !== ultimoErro) logar(`⚠️  telegram: ${erro.message} (confira o token do BotFather no painel)`);
        ultimoErro = erro.message;
        await esperar(60_000);
        continue;
      }
    }
    let atualizacoes = [];
    const d = ler();
    try {
      atualizacoes = await tg('getUpdates', { offset: d.offset ?? 0, timeout: 25, allowed_updates: ['message', 'callback_query'] });
      ultimoErro = '';
    } catch (erro) {
      if (erro.message !== ultimoErro) logar(`⚠️  telegram: ${erro.message}`);
      ultimoErro = erro.message;
      await esperar(15_000);
      continue;
    }
    for (const u of atualizacoes) {
      const atual = ler();
      atual.offset = u.update_id + 1;
      salvar(atual);
      try {
        await tratar(u, atual, executar, extra, raiz, logar);
      } catch (erro) {
        await enviar(`⚠️ ${esc(erro.message)}`);
      }
    }
  }
}

async function tratar(u, d, executar, extra, raiz, logar) {
  // botão apertado
  if (u.callback_query) {
    const q = u.callback_query;
    if (q.message?.chat?.id !== d.chat_id) return;
    const acao = d.botoes?.[String(q.data).slice(2)];
    if (!acao) return tg('answerCallbackQuery', { callback_query_id: q.id, text: 'esse botão expirou' });
    const { em, ...corpo } = acao;
    await executar(corpo);
    const feito = { aprovar: '✅ aprovado', descartar: '🗑 descartado', refazer_roteiro: '🔁 refazendo o roteiro', renderizar_de_novo: '🎬 renderizando de novo', postagem: `✅ ${corpo.plataforma} marcado` }[corpo.tipo] ?? 'feito';
    await tg('answerCallbackQuery', { callback_query_id: q.id, text: feito });
    if (corpo.tipo !== 'postagem') await tg('editMessageReplyMarkup', { chat_id: d.chat_id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [[{ text: feito, callback_data: 'x:0' }]] } }).catch(() => {});
    return;
  }
  const msg = u.message;
  if (!msg?.text) return;
  const texto = msg.text.trim();
  if (!d.chat_id && texto.startsWith('/start')) {
    salvar({ ...ler(), chat_id: msg.chat.id }); // o primeiro que mandar /start vira o dono
    logar?.('✅ telegram conectado: o gerente fala só com esse chat');
    return enviar(`✅ fechou. sou o gerente do devputo: te chamo quando o estúdio precisa de você, mando os vídeos pra aprovar e o kit na hora de postar.\n\n${AJUDA}`);
  }
  if (msg.chat.id !== d.chat_id) return; // ignora qualquer outra pessoa
  const [cmd, arg] = texto.split(/\s+/, 2);
  const liga = /^(on|liga|ligar|sim|1)$/i.test(arg ?? '');
  switch (cmd.toLowerCase().replace(/@.*/, '')) {
    case '/start': case '/ajuda': case '/help': return enviar(AJUDA);
    case '/status': return enviar(textoStatus(extra()));
    case '/resumo': return enviar(textoResumo());
    case '/fila': {
      const lista = lerEstado().videos.filter((v) => v.status === 'pra_aprovar');
      if (!lista.length) return enviar('nada esperando aprovação 👌');
      for (const v of lista) await mandarPraAprovar(v, raiz);
      return;
    }
    case '/agenda': {
      const prox = lerEstado().videos.filter((v) => v.status === 'aprovado' && v.agendado_para).sort((a, b) => a.agendado_para.localeCompare(b.agendado_para)).slice(0, 10);
      return enviar(prox.length ? `<b>📅 agenda</b>\n${prox.map((v) => `${v.agendado_para.slice(8, 10)}/${v.agendado_para.slice(5, 7)} ${v.agendado_para.slice(11)} · ${esc(v.titulo)}`).join('\n')}` : 'agenda vazia 📭');
    }
    case '/piloto': await executar({ tipo: 'autopiloto', ligado: liga }); return enviar(liga ? '🤖 piloto ligado' : '✋ piloto desligado');
    case '/sozinho': await executar({ tipo: 'aprovar_sozinho', ligado: liga }); return enviar(liga ? '✅ aprovar sozinho ligado' : '✋ aprovar sozinho desligado');
    case '/meta': await executar({ tipo: 'meta', n: Number(arg) }); return enviar(`🎯 meta: ${Math.max(1, Math.min(10, Number(arg) || 2))} por dia`);
    case '/inventar': await executar({ tipo: 'inventar', n: 3 }); return enviar('💡 inventando 3 situações');
    case '/garimpar': await executar({ tipo: 'garimpar', n: 2 }); return enviar('⛏ garimpando ferramentas de IA');
    default: break;
  }
  // link de post: guarda no último vídeo do kit
  const link = texto.match(/https?:\/\/\S+/)?.[0];
  if (link && /tiktok\.com|youtube\.com|youtu\.be|instagram\.com/.test(link)) {
    const plataforma = /tiktok/.test(link) ? 'tiktok' : /instagram/.test(link) ? 'instagram' : 'youtube';
    if (!d.ultimo_kit) return enviar('não sei de qual vídeo é esse link: espere o kit de postagem chegar.');
    await executar({ tipo: 'postagem', id: d.ultimo_kit, plataforma, link });
    return enviar(`🔗 link do ${plataforma} guardado.`);
  }
  if (cmd.startsWith('/')) return enviar(`não conheço esse comando.\n\n${AJUDA}`);
  await executar({ tipo: 'comando', texto });
  return enviar('📝 pedido mandado pro estúdio. acompanha no /status.');
}

// Olha o estado e avisa o que precisa de você. Roda a cada 30 s (os avisos não repetem).
export async function vigiar({ aprovarSozinho, horaResumo = 22, criticoLigado = true, raiz } = {}) {
  if (!token() || !ler().chat_id) return;
  const e = lerEstado();
  for (const v of e.videos) {
    if (v.status === 'erro') await avisar(`erro:${v.id}:${v.atualizado_em}`, `❌ <b>${esc(v.titulo)}</b> deu erro na produção.\n${esc(String(v.erro ?? '').slice(0, 300))}`);
    if (v.status === 'esperando_voce') await avisar(`esperando:${v.id}`, `✋ <b>${esc(v.titulo)}</b> está esperando você: ${esc((v.pendencias ?? []).join(', ') || 'gravação ou imagem')}`);
    if (v.status === 'pra_aprovar' && v.critica && v.consertado_pelo_critico && v.critica.nota < 7) {
      await avisar(`critico:${v.id}`, `🎬 o crítico deu ${v.critica.nota}/10 pra <b>${esc(v.titulo)}</b> mesmo depois de consertar. Dá uma olhada.`);
    }
    // vídeo pronto: manda pra aprovar pelo celular (depois do crítico, se ele estiver ligado)
    if (v.status === 'pra_aprovar' && v.arquivo && (v.critica || !criticoLigado) && !(aprovarSozinho && v.origem === 'inventada' && v.critica?.nota >= 7)) {
      const chave = `aprovar:${v.id}:${v.arquivo}`;
      const d = ler();
      if (!d.avisados[chave]) {
        d.avisados[chave] = new Date().toISOString();
        salvar(d);
        await mandarPraAprovar(v, raiz);
      }
    }
    // kit de postagem 2 h antes, se ainda faltar TikTok/YouTube (o Instagram posta sozinho)
    if (v.status === 'aprovado' && v.agendado_para) {
      const falta = (new Date(v.agendado_para) - Date.now()) / 3_600_000;
      const pendentes = ['tiktok', 'youtube'].filter((p) => !v.postagens?.[p]?.feito);
      const chave = `kit:${v.id}:${v.agendado_para}`;
      if (falta > 0 && falta < 2 && pendentes.length && !ler().avisados[chave]) {
        const d = ler();
        d.avisados[chave] = new Date().toISOString();
        salvar(d);
        await mandarKit(v, raiz, pendentes);
      }
    }
  }
  const praAprovar = e.videos.filter((v) => v.status === 'pra_aprovar').length;
  if (!aprovarSozinho && praAprovar >= 3) await avisar('acumulando', `📥 tem ${praAprovar} vídeos esperando sua aprovação.`, 12);
  const proximas24h = e.videos.filter((v) => v.status === 'aprovado' && v.agendado_para && new Date(v.agendado_para) - Date.now() < 86_400_000).length;
  if (proximas24h === 0) await avisar('agenda-vazia', '📭 não tem nenhum vídeo agendado pras próximas 24 h.', 12);
  if (new Date().getHours() === horaResumo) await avisar(`resumo:${hojeISO()}`, textoResumo());
}

// Tarefa que falhou (o servidor chama). Limite do Claude e Instagram ganham aviso específico.
export async function tarefaFalhou(rotulo, saida) {
  const texto = String(saida ?? '').slice(-600);
  if (/limit|limite|usage|quota|rate/i.test(texto) && /claude/i.test(texto)) {
    return avisar('limite-claude', '🧠 o Claude bateu no limite da assinatura. O estúdio volta sozinho quando liberar.', 5);
  }
  if (/instagram/i.test(rotulo)) return avisar(`insta:${rotulo}`, `📸 falhou: ${esc(rotulo)}\n${esc(texto.split('\n').filter(Boolean).at(-1) ?? '')}`, 6);
  return avisar(`falha:${rotulo}`, `⚠️ falhou: ${esc(rotulo)}\n${esc(texto.split('\n').filter(Boolean).at(-1) ?? '')}`, 6);
}

// Ao abrir o painel: se ficou muito tempo fora, avisa (PC desligado ou painel fechado).
export async function painelAbriu(ultimoSinal) {
  if (!ultimoSinal) return;
  const horas = (Date.now() - new Date(ultimoSinal).getTime()) / 3_600_000;
  if (horas >= 1) await enviar(`🟢 painel voltou. Ficou fora do ar por ${horas < 48 ? `${horas.toFixed(1)} h` : `${(horas / 24).toFixed(1)} dias`}: posts desse período podem ter atrasado.`);
}
