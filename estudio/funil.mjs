// Agente de funil do Instagram (v3, sem checagem de follow):
//   1. alguém comenta a palavra-chave num vídeo com funil;
//   2. recebe o material na hora, no primeiro direct (resposta privada), com uma mensagem honesta:
//      a primeira é automática, as respostas quem lê é o dono do perfil; e uma pergunta pra puxar conversa;
//      o comentário ganha uma resposta pública curta;
//   3. se a pessoa RESPONDE o direct, recebe UMA mensagem pessoal oferecendo o e-book
//      (estudio.config.json → funil_oferta.link). Depois disso o robô fica quieto: a conversa é humana.
//
// Sem webhook e sem servidor público: o painel roda isto a cada 20 s e lê comentários e conversas pela API oficial.
//
// Uso:  node estudio/funil.mjs        (o painel roda sozinho)
//       node estudio/funil.mjs --simular   (testa o fluxo inteiro com uma API de mentira, sem tocar no Instagram)
//
// Regras do Instagram: a resposta privada só pode ir até 7 dias depois do comentário e é UMA por comentário;
// depois que a pessoa responde, dá pra mandar mensagem por 24 h.
import fs from 'node:fs';
import { caminho, carregarEnv, lerJson, salvarJson, lerConfig } from './lib/util.mjs';
import * as ig from './lib/instagram-api.mjs';
import { lerEstado, atualizarVideo } from './lib/producao.mjs';

carregarEnv();
const SIMULAR = process.argv.includes('--simular');
const ARQ = SIMULAR ? caminho('producao', 'funil-simulacao.json') : caminho('producao', 'funil.json');

export const TEXTOS_PADRAO = {
  // funil v3: sem checagem de follow. entrega no primeiro direct, conversa honesta, oferta só pra quem responde.
  entrega: 'opa, {nome}! 🐙 aqui o que tu pediu:\n{conteudo}\n\nessa primeira mensagem saiu no automático (sou dev, né), mas se tu responder, quem lê sou eu.\n\nme conta: tu já usa IA pra programar ou tá começando agora?',
  // vai uma vez só, quando a pessoa responde o direct (só com funil_oferta.link configurado)
  oferta: 'valeu por responder, sério 🙏\n\nvou ser sincero contigo: todo vídeo daqui sai de um estúdio que eu montei com IA, sozinho. escrevi um e-book contando o passo a passo, com os prompts e os erros que eu tomei: {link}\n\ncusta R$ 9,90 e tem 7 dias pra devolver se não curtir. e se tiver qualquer dúvida (do e-book ou de código), manda aqui que eu respondo.',
  reenvio: 'de novo aqui, {nome} 👇\n{conteudo}',
  respostas_publicas: ['mandei na DM, olha nas solicitações 👀', 'tá na tua DM, confere as solicitações', 'enviado. se não achar, olha em solicitações', 'chegou no direct, confere 👊', 'olha a DM (ou as solicitações) 📩'],
};

// sem acento, sem espaço e sem pontuação: "Tijolo 🧱!!" conta como "tijolo"
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function bate(texto, palavraBruta) {
  const palavra = semAcento(palavraBruta).replace(/[^a-z0-9]/g, '');
  if (!palavra) return false;
  const palavras = semAcento(texto).split(/[^a-z0-9]+/).filter(Boolean);
  // palavra comprida (6+ letras, tipo MEUSALDO) também vale escrita separada: "quero meu saldo"
  return palavras.some((w) => w === palavra || w === `${palavra}s`) || (palavra.length >= 6 && semAcento(texto).replace(/[^a-z0-9]/g, '').includes(palavra));
}
const normalizarLink = (u) => String(u ?? '').replace(/[?#].*$/, '').replace(/\/$/, '').replace('://instagram.com', '://www.instagram.com');
const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];

// Conteúdo de entrega de um funil: link + texto extra (ou a "mensagem" dos funis antigos).
export function conteudoDoFunil(f) {
  return [f.link, f.texto_extra ?? f.mensagem].map((x) => String(x ?? '').trim()).filter(Boolean).join('\n');
}

// Funis ativos: os de cada vídeo + o padrão (estudio.config.json → funil_padrao) pros vídeos sem funil próprio.
export function funisAtivos(estado = lerEstado(), config = lerConfig()) {
  const padrao = config.funil_padrao;
  const lista = [];
  for (const v of estado.videos) {
    if (!v.postagens?.instagram?.link) continue;
    if (v.funil?.palavra && conteudoDoFunil(v.funil)) lista.push({ id: v.id, video: v, palavra: v.funil.palavra, conteudo: conteudoDoFunil(v.funil) });
    else if (padrao?.palavra && conteudoDoFunil(padrao)) lista.push({ id: 'padrao', video: v, palavra: padrao.palavra, outras: padrao.palavras_antigas ?? [], conteudo: conteudoDoFunil(padrao) });
  }
  return lista;
}

// ---------- o motor (sem saber se a API é de verdade ou de mentira) ----------
export function criarMotor({ api, eu, rotaDM, textos, registro, oferta = null, agora = () => new Date() }) {
  registro.respondidos ??= {};
  registro.pessoas ??= {};
  registro.msgs_vistas ??= {};
  registro.eventos ??= [];
  const evento = (funil, tipo, quem, detalhe = '') => {
    registro.eventos.push({ em: agora().toISOString(), funil, tipo, quem, detalhe: String(detalhe).slice(0, 200) });
    if (registro.eventos.length > 400) registro.eventos.splice(0, registro.eventos.length - 400);
  };
  const preencher = (modelo, { conteudo = '', nome = '' } = {}) => String(modelo)
    .replace('{conteudo}', conteudo).replace('{link}', oferta?.link ?? '').replace('{nome}', nome ? `@${nome}` : 'sobrevivente');
  const mandar = (destino, texto) => api('POST', rotaDM, { json: { recipient: destino, message: { text: texto } } });

  // 1. comentário com a palavra → entrega direto (resposta privada) + resposta pública
  async function comentario(c, funil) {
    if (registro.respondidos[c.id]) return 'repetido';
    if (c.username === eu.username || c.from?.id === eu.user_id) return 'proprio';
    if (![funil.palavra, ...(funil.outras ?? [])].some((p) => bate(c.text, p))) return 'sem_palavra';
    const igsid = c.from?.id ?? null;
    const chave = `${funil.id}|${igsid ?? c.username}`;
    const pessoa = registro.pessoas[chave];
    registro.respondidos[c.id] = { video: funil.video.id, funil: funil.id, em: agora().toISOString(), quem: c.username };
    evento(funil.id, 'comentario', c.username, c.text);
    try {
      const jaRecebeu = pessoa?.estado === 'entregue' || pessoa?.estado === 'conversando';
      await mandar({ comment_id: c.id }, preencher(jaRecebeu ? textos.reenvio : textos.entrega, { conteudo: funil.conteudo, nome: c.username }));
      registro.pessoas[chave] = { ...(pessoa ?? {}), funil: funil.id, igsid, username: c.username, estado: jaRecebeu ? pessoa.estado : 'entregue', entregue_em: agora().toISOString() };
      evento(funil.id, jaRecebeu ? 'reenvio' : 'entrega', c.username);
      registro.respondidos[c.id].dm = true;
    } catch (erro) {
      registro.respondidos[c.id].dm = false;
      registro.respondidos[c.id].erro = erro.message;
      evento(funil.id, 'erro', c.username, `DM: ${erro.message}`);
      return 'erro';
    }
    try {
      await api('POST', `/${c.id}/replies`, { params: { message: sortear(textos.respostas_publicas) } });
    } catch (erro) {
      evento(funil.id, 'erro', c.username, `resposta pública: ${erro.message}`);
    }
    return 'ok';
  }

  // 2. a pessoa respondeu o direct → manda a oferta UMA vez (dentro das 24 h que o Instagram libera).
  //    depois disso o robô fica quieto: a conversa é humana.
  async function mensagem(m) {
    if (registro.msgs_vistas[m.id]) return 'vista';
    registro.msgs_vistas[m.id] = agora().toISOString();
    if (m.from?.id === eu.user_id || m.from?.username === eu.username) return 'propria';
    const igsid = m.from?.id;
    const daPessoa = Object.values(registro.pessoas).filter((p) => (p.igsid && p.igsid === igsid) || (m.from?.username && p.username === m.from.username));
    // quem ficou preso no funil antigo (esperando o botão): entrega agora
    for (const p of daPessoa.filter((x) => x.estado === 'aberto')) {
      const funil = registro.funis?.[p.funil];
      if (!funil) continue;
      await mandar({ id: igsid }, preencher(textos.entrega, { conteudo: funil.conteudo, nome: p.username }));
      Object.assign(p, { igsid, estado: 'entregue', entregue_em: agora().toISOString() });
      evento(p.funil, 'entrega', p.username, 'liberado (funil antigo esperava o botão)');
      return 'entregue';
    }
    const recebeu = daPessoa.find((p) => p.estado === 'entregue' && new Date(m.created_time) >= new Date(p.entregue_em));
    if (!recebeu) return 'ignorada';
    recebeu.igsid ??= igsid;
    recebeu.estado = 'conversando';
    recebeu.respondeu_em = agora().toISOString();
    evento(recebeu.funil, 'respondeu', recebeu.username, m.message ?? '');
    const jaOfereceu = daPessoa.some((p) => p.oferta_em);
    const dentroDaJanela = Date.now() - new Date(m.created_time).getTime() < 23 * 3_600_000;
    if (oferta?.link && oferta.ligada !== false && !jaOfereceu && dentroDaJanela) {
      await mandar({ id: igsid }, preencher(textos.oferta, { nome: recebeu.username }));
      recebeu.oferta_em = agora().toISOString();
      evento(recebeu.funil, 'oferta', recebeu.username);
      return 'oferta';
    }
    return 'conversando';
  }

  return { comentario, mensagem };
}

// Métricas por funil, a partir dos eventos.
export function metricas(registro) {
  const por = {};
  for (const e of registro.eventos ?? []) {
    const m = (por[e.funil] ??= { comentarios: 0, entregas: 0, responderam: 0, ofertas: 0, erros: 0 });
    if (e.tipo === 'comentario') m.comentarios++;
    if (e.tipo === 'entrega') m.entregas++;
    if (e.tipo === 'respondeu') m.responderam++;
    if (e.tipo === 'oferta') m.ofertas++;
    if (e.tipo === 'erro') m.erros++;
  }
  return por;
}

// ---------- rodada de verdade ----------
async function rodada() {
  const config = lerConfig();
  if (config.funil_pausado) return console.log('⏸️  funis pausados no painel');
  if (!ig.temToken()) return;
  const funis = funisAtivos();
  if (!funis.length) return;
  const registro = fs.existsSync(ARQ) ? lerJson(ARQ) : {};
  registro.funis = Object.fromEntries(funis.map((f) => [f.id, { palavra: f.palavra, conteudo: f.conteudo }]));
  const textos = { ...TEXTOS_PADRAO, ...(config.funil_textos ?? {}) };
  try {
    const c = await ig.conexao();
    const eu = { user_id: c.igId, username: c.username };
    const motor = criarMotor({ api: ig.api, eu, rotaDM: await ig.rotaMensagens(), textos, registro, oferta: config.funil_oferta ?? null });

    // comentários dos posts com funil (últimos 7 dias)
    // a lista de posts muda pouco: guarda por 10 min (ou até aparecer um post novo com funil)
    registro.rodadas = (registro.rodadas ?? 0) + 1;
    let posts = registro.cache_posts?.em && Date.now() - registro.cache_posts.em < 10 * 60_000 ? registro.cache_posts.lista : null;
    const acha = (lista, f) => lista?.find((p) => normalizarLink(p.permalink) === normalizarLink(f.video.postagens.instagram.link));
    if (!posts || funis.some((f) => !acha(posts, f))) {
      posts = (await ig.api('GET', `/${c.igId}/media`, { params: { fields: 'id,permalink,timestamp', limit: '40' } })).data ?? [];
      registro.cache_posts = { em: Date.now(), lista: posts.map((p) => ({ id: p.id, permalink: p.permalink, timestamp: p.timestamp })) };
    }
    const limite = Date.now() - 7 * 86_400_000;
    // post das últimas 48 h: toda rodada. de 2 a 7 dias: 1 a cada 6 rodadas. mais velho: não olha
    const alvos = funis.map((f) => ({ f, post: acha(posts, f) })).filter(({ post }) => {
      if (!post) return false;
      const idade = Date.now() - new Date(post.timestamp).getTime();
      return idade < 2 * 86_400_000 || (idade < 7 * 86_400_000 && registro.rodadas % 6 === 0);
    });
    const lotes = await Promise.all(alvos.map(({ f, post }) => ig.api('GET', `/${post.id}/comments`, { params: { fields: 'id,text,username,timestamp,from', limit: '50' } })
      .then((r) => ({ f, comentarios: r.data ?? [] })).catch((erro) => { console.warn(`⚠️  comentários de "${f.video.titulo}": ${erro.message}`); return { f, comentarios: [] }; })));
    let n = 0;
    for (const { f, comentarios } of lotes) {
      for (const cm of comentarios) {
        if (new Date(cm.timestamp).getTime() < limite) continue;
        if ((await motor.comentario(cm, f)) === 'ok') { n++; console.log(`📩 abertura/entrega pra @${cm.username} ("${f.video.titulo}")`); }
      }
    }

    // conversas: quem recebeu nas últimas 24 h e respondeu (oferta) + quem ficou preso no funil antigo
    const esperando = Object.values(registro.pessoas ?? {}).some((p) => p.estado === 'aberto' || (p.estado === 'entregue' && Date.now() - new Date(p.entregue_em ?? 0).getTime() < 86_400_000));
    if (esperando) {
      const rotaConversas = c.tipo === 'facebook' ? `/${c.pageId}/conversations` : '/me/conversations';
      const conv = (await ig.api('GET', rotaConversas, { params: { platform: 'instagram', fields: 'updated_time,messages.limit(5){id,message,from,created_time}', limit: '25' } })).data ?? [];
      for (const cv of conv) {
        for (const m of [...(cv.messages?.data ?? [])].reverse()) {
          const r = await motor.mensagem(m);
          if (r === 'oferta' || r === 'entregue') { n++; console.log(`💬 ${r} pra @${m.from?.username ?? m.from?.id}`); }
          if (r === 'conversando') console.log(`💬 @${m.from?.username ?? m.from?.id} respondeu no direct: responde você`);
        }
      }
    }
    // limpa memória de mensagens vistas há mais de 10 dias
    for (const [mid, em] of Object.entries(registro.msgs_vistas ?? {})) if (Date.now() - new Date(em).getTime() > 10 * 86_400_000) delete registro.msgs_vistas[mid];

    // contador de DMs no card do vídeo
    const met = metricas(registro);
    // (o histórico guarda só os 400 últimos eventos: o contador só sobe, nunca zera porque eventos antigos saíram)
    for (const f of funis) {
      if (f.id === 'padrao') continue;
      const entregas = met[f.id]?.entregas ?? 0;
      if (entregas > (f.video.funil?.leads ?? 0)) atualizarVideo(f.video.id, { funil: { ...f.video.funil, leads: entregas } });
    }
    salvarJson(ARQ, registro);
    if (n) console.log(`✅ funil: ${n} ação(ões) nesta rodada`);
  } catch (erro) {
    salvarJson(ARQ, registro);
    console.error(`❌ funil: ${erro.message}`);
    process.exit(1);
  }
}

// ---------- simulação: o fluxo inteiro contra uma API de mentira ----------
async function simular() {
  const enviados = [];
  const api = async (metodo, rota, { params, json } = {}) => {
    if (rota.endsWith('/replies')) { enviados.push(['público', params.message]); return { id: 'r1' }; }
    if (rota === '/dm') { enviados.push([json.recipient.comment_id ? 'DM (resposta privada)' : 'DM', json.message.text.replace(/\n+/g, ' ⏎ ')]); return { message_id: 'm' }; }
    throw new Error(`rota inesperada ${rota}`);
  };
  const registro = { funis: { v1: { palavra: 'TIJOLO', conteudo: 'https://exemplo.com/material' } } };
  const motor = criarMotor({ api, eu: { user_id: 'eu', username: 'devputo' }, rotaDM: '/dm', textos: TEXTOS_PADRAO, registro, oferta: { link: 'https://exemplo.com/ebook' } });
  const funil = { id: 'v1', video: { id: 'v1' }, palavra: 'TIJOLO', conteudo: 'https://exemplo.com/material' };
  const passo = async (nome, fn) => { enviados.length = 0; const r = await fn(); console.log(`\n▶ ${nome} → ${r}`); for (const e of enviados) console.log('   ', e.filter(Boolean).join(' · ')); };
  const depois = () => new Date(Date.now() + 60_000).toISOString();
  await passo('comentário "Tijolo 🧱!!"', () => motor.comentario({ id: 'c1', text: 'Tijolo 🧱!!', username: 'fulano', from: { id: 'igsid-fulano' } }, funil));
  await passo('mesmo comentário de novo (idempotência)', () => motor.comentario({ id: 'c1', text: 'Tijolo 🧱!!', username: 'fulano', from: { id: 'igsid-fulano' } }, funil));
  await passo('comentário do próprio perfil', () => motor.comentario({ id: 'c3', text: 'TIJOLO', username: 'devputo', from: { id: 'eu' } }, funil));
  await passo('pessoa responde o direct (ganha a oferta)', () => motor.mensagem({ id: 'm1', message: 'tô começando agora', from: { id: 'igsid-fulano', username: 'fulano' }, created_time: depois() }));
  await passo('responde de novo (robô fica quieto)', () => motor.mensagem({ id: 'm2', message: 'quanto custa?', from: { id: 'igsid-fulano', username: 'fulano' }, created_time: depois() }));
  await passo('comenta de novo outro dia (reenvia o material)', () => motor.comentario({ id: 'c2', text: 'tijolo', username: 'fulano', from: { id: 'igsid-fulano' } }, funil));
  registro.pessoas['v1|ciclano'] = { funil: 'v1', username: 'ciclano', estado: 'aberto', aberto_em: new Date().toISOString() };
  await passo('alguém preso no funil antigo responde (libera o material)', () => motor.mensagem({ id: 'm3', message: 'Checar se sigo ✅', from: { id: 'igsid-ciclano', username: 'ciclano' }, created_time: depois() }));
  console.log('\n📊 métricas:', JSON.stringify(metricas(registro).v1));
}

if (process.argv[1]?.endsWith('funil.mjs')) {
  if (SIMULAR) await simular();
  else await rodada();
}
