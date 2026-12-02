// Conexão com o Instagram, pelos dois caminhos que a Meta oferece:
//  - token do Instagram (começa com IGAA): graph.instagram.com, renova sozinho a cada 20 dias.
//  - token do Facebook (começa com EAA), com o Instagram ligado a uma página: graph.facebook.com.
//    O estúdio acha a página, pega o token DELA (que não expira se vier de um token de longa duração)
//    e o ID da conta do Instagram ligada. Com FACEBOOK_APP_ID e FACEBOOK_APP_SECRET no .env,
//    ele troca sozinho um token curto (1 a 2 h, do Graph API Explorer) por um de 60 dias antes disso.
import fs from 'node:fs';
import { caminho, carregarEnv, lerConfig, lerJson, salvarJson } from './util.mjs';

carregarEnv();
const config = lerConfig();
const VERSAO = config.instagram_api_versao ?? 'v27.0';
const ARQ = caminho('producao', 'instagram-token.json');

export const temToken = () => Boolean(process.env.INSTAGRAM_TOKEN?.trim());

async function pegarJson(url, opcoes) {
  const r = await fetch(url, opcoes);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Instagram: ${j.error?.message ?? `HTTP ${r.status}`}`);
  return j;
}

// Conecta pelo Facebook: troca por token longo, acha a página com Instagram e guarda os tokens.
async function conectarFacebook(doEnv) {
  const fb = `https://graph.facebook.com/${VERSAO}`;
  let userToken = doEnv;
  const { FACEBOOK_APP_ID: appId, FACEBOOK_APP_SECRET: segredo } = process.env;
  if (appId && segredo) {
    try {
      const longo = await pegarJson(`${fb}/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${encodeURIComponent(segredo)}&fb_exchange_token=${encodeURIComponent(doEnv)}`);
      userToken = longo.access_token;
      console.log('🔑 token do Facebook trocado por um de longa duração');
    } catch (erro) {
      console.warn(`⚠️  não consegui trocar por token longo (${erro.message}); sigo com o atual`);
    }
  }
  let pagina = null;
  try {
    const contas = await pegarJson(`${fb}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&access_token=${encodeURIComponent(userToken)}`);
    pagina = (contas.data ?? []).find((p) => p.instagram_business_account);
  } catch {
    // pode ser que o token já seja de página
    const eu = await pegarJson(`${fb}/me?fields=id,name,instagram_business_account{id,username}&access_token=${encodeURIComponent(userToken)}`);
    if (eu.instagram_business_account) pagina = { ...eu, access_token: userToken };
  }
  if (!pagina) throw new Error('não achei nenhuma página do Facebook com Instagram ligado nesse token. Confira se a página do devputo está ligada ao Instagram e se o token tem as permissões pages_show_list e instagram_basic.');
  const salvo = {
    origem: doEnv, tipo: 'facebook', pageId: pagina.id, pageToken: pagina.access_token,
    igId: pagina.instagram_business_account.id, username: pagina.instagram_business_account.username,
    userToken, em: new Date().toISOString(),
  };
  salvarJson(ARQ, salvo);
  console.log(`🔗 conectado pela página "${pagina.name}" → @${salvo.username}`);
  return salvo;
}

let conexaoCache = null;
// Devolve { tipo, host, token, igId, username, pageId }
export async function conexao() {
  if (conexaoCache) return conexaoCache;
  const doEnv = process.env.INSTAGRAM_TOKEN?.trim();
  if (!doEnv) throw new Error('falta INSTAGRAM_TOKEN no .env');
  let salvo = fs.existsSync(ARQ) ? lerJson(ARQ) : null;
  if (salvo?.origem !== doEnv) salvo = null; // token novo no .env: começa do zero

  if (doEnv.startsWith('EAA')) {
    if (!salvo?.pageToken) salvo = await conectarFacebook(doEnv);
    else if (!salvo.userToken) {
      // conexão antiga, sem o token de usuário (o upload direto de vídeo precisa dele): refaz
      try { salvo = await conectarFacebook(doEnv); } catch (erro) { console.warn(`⚠️  não consegui pegar o token de usuário (${erro.message})`); }
    }
    conexaoCache = { tipo: 'facebook', host: `https://graph.facebook.com/${VERSAO}`, token: salvo.pageToken, userToken: salvo.userToken ?? null, igId: salvo.igId, username: salvo.username, pageId: salvo.pageId };
    return conexaoCache;
  }

  // token do Instagram (IGAA...)
  if (!salvo) salvo = { origem: doEnv, tipo: 'instagram', token: doEnv, renovado_em: new Date().toISOString() };
  const dias = (Date.now() - new Date(salvo.renovado_em).getTime()) / 86_400_000;
  if (dias > 20) {
    try {
      const j = await pegarJson(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(salvo.token)}`);
      salvo = { ...salvo, token: j.access_token, renovado_em: new Date().toISOString() };
      console.log('🔑 token do Instagram renovado por mais 60 dias');
    } catch (erro) {
      console.warn(`⚠️  não consegui renovar o token: ${erro.message}`);
    }
  }
  const host = `https://graph.instagram.com/${VERSAO}`;
  if (!salvo.igId) {
    const eu = await pegarJson(`${host}/me?fields=user_id,username&access_token=${encodeURIComponent(salvo.token)}`);
    salvo = { ...salvo, igId: eu.user_id, username: eu.username };
  }
  salvarJson(ARQ, salvo);
  conexaoCache = { tipo: 'instagram', host, token: salvo.token, igId: salvo.igId, username: salvo.username };
  return conexaoCache;
}

// Chamada genérica: GET com params na URL; POST com form (params) ou JSON (json).
// Quando a Meta bloqueia o app ("API access blocked", app restrito), insistir a cada 5 min só piora.
// Aí o estúdio para TODAS as chamadas do Instagram por 6 h (funil, postagem, métricas) e tenta de novo depois.
const ARQ_PAUSA = caminho('producao', 'instagram-pausa.json');
const BLOQUEIO = /access blocked|restricted|enforcement|temporarily blocked|spam|checkpoint/i;
export function pausaDoInstagram() {
  try {
    const p = JSON.parse(fs.readFileSync(ARQ_PAUSA, 'utf8'));
    return p.ate > Date.now() ? p : null;
  } catch { return null; }
}
export function tirarPausa() {
  try { fs.writeFileSync(ARQ_PAUSA, JSON.stringify({ ate: 0 })); } catch {}
}

export async function api(metodo, rota, opcoes) {
  const pausa = pausaDoInstagram();
  if (pausa) throw new Error(`instagram pausado até ${new Date(pausa.ate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} (a Meta bloqueou: ${pausa.motivo})`);
  try {
    return await chamar(metodo, rota, opcoes);
  } catch (erro) {
    if (BLOQUEIO.test(erro.message)) {
      fs.writeFileSync(ARQ_PAUSA, JSON.stringify({ ate: Date.now() + 6 * 3600_000, motivo: erro.message.slice(0, 200), em: new Date().toISOString() }));
    }
    throw erro;
  }
}

async function chamar(metodo, rota, { params = {}, json } = {}) {
  const c = await conexao();
  const url = new URL(`${c.host}${rota}`);
  const opcoes = { method: metodo, headers: { authorization: `Bearer ${c.token}` } };
  if (metodo === 'GET' || (!json && !Object.keys(params).length)) {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  } else if (json) {
    opcoes.headers['content-type'] = 'application/json';
    opcoes.body = JSON.stringify(json);
  } else {
    opcoes.headers['content-type'] = 'application/x-www-form-urlencoded';
    opcoes.body = new URLSearchParams(params);
  }
  url.searchParams.set('access_token', c.token);
  return pegarJson(url, opcoes);
}

// Onde mandar a DM de resposta a um comentário: no caminho do Facebook é pela página.
export async function rotaMensagens() {
  const c = await conexao();
  return c.tipo === 'facebook' ? `/${c.pageId}/messages` : `/${c.igId}/messages`;
}
