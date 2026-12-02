// Agente do TikTok (modo RASCUNHO): no horário agendado, manda o vídeo aprovado pra caixa de
// entrada do seu TikTok pela API oficial (Content Posting API → upload). Você recebe a notificação
// no app, escolhe um som em alta e posta. A legenda vai pelo Telegram, pronta pra copiar.
// (Postar público direto pela API exige a auditoria do app no TikTok; até lá, rascunho é o caminho
// oficial. Nada aqui mexe no site do TikTok.)
//
// Uso:  node estudio/tiktok.mjs testar     (confere o login e mostra o perfil)
//       node estudio/tiktok.mjs <id>       (manda esse vídeo pro rascunho agora)
// O painel chama sozinho no horário de cada aprovado, se o TikTok estiver conectado.
//
// Login: TIKTOK_CLIENT_KEY e TIKTOK_CLIENT_SECRET no .env (app em developers.tiktok.com com
// Login Kit + Content Posting API) + producao/tiktok-token.json (criado pelo "entrar com o tiktok").
import fs from 'node:fs';
import crypto from 'node:crypto';
import { caminho, carregarEnv, lerConfig, lerJson, salvarJson, hashtagsDe } from './lib/util.mjs';
import { lerEstado, atualizarVideo } from './lib/producao.mjs';
import { marcarPostagem } from './lib/agenda.mjs';
import { enviar as avisarTelegram } from './lib/gerente.mjs';

carregarEnv();
export const ARQ_TOKEN = caminho('producao', 'tiktok-token.json');
const ARQ_LOGIN = caminho('producao', 'tiktok-login.json'); // PKCE do login em andamento
export const ESCOPOS = 'user.info.basic,video.upload';
const API = 'https://open.tiktokapis.com';

export const tiktokConectado = () => Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET && fs.existsSync(ARQ_TOKEN));

// ---------- login (Login Kit para desktop: volta pro localhost, com PKCE) ----------
// O TikTok pede o code_challenge como SHA256 em HEX do code_verifier (não base64url).
export function urlDeLogin(redirect) {
  const verificador = crypto.randomBytes(48).toString('base64url').slice(0, 64);
  const estado = crypto.randomBytes(12).toString('hex');
  salvarJson(ARQ_LOGIN, { verificador, estado, redirect, em: new Date().toISOString() });
  const q = new URLSearchParams({
    client_key: process.env.TIKTOK_CLIENT_KEY, response_type: 'code', scope: ESCOPOS, redirect_uri: redirect, state: estado,
    code_challenge: crypto.createHash('sha256').update(verificador).digest('hex'), code_challenge_method: 'S256',
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${q}`;
}

async function pedirToken(campos) {
  const r = await fetch(`${API}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'cache-control': 'no-cache' },
    body: new URLSearchParams({ client_key: process.env.TIKTOK_CLIENT_KEY, client_secret: process.env.TIKTOK_CLIENT_SECRET, ...campos }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error || !j.access_token) throw new Error(`TikTok: ${j.error_description ?? j.error ?? `HTTP ${r.status}`}`);
  return j;
}
function guardarToken(j) {
  salvarJson(ARQ_TOKEN, {
    access_token: j.access_token, expira: Date.now() + (j.expires_in ?? 86400) * 1000 - 5 * 60_000,
    refresh_token: j.refresh_token, open_id: j.open_id, escopos: j.scope, em: new Date().toISOString(),
  });
}

// Volta do TikTok: confere o "state" e troca o código pelo token.
export async function trocarCodigo(code, estado) {
  const login = fs.existsSync(ARQ_LOGIN) ? lerJson(ARQ_LOGIN) : null;
  if (!login || login.estado !== estado) throw new Error('o login do tiktok não bate (state diferente). Clique em "entrar com o tiktok" de novo');
  const j = await pedirToken({ code: decodeURIComponent(code), grant_type: 'authorization_code', redirect_uri: login.redirect, code_verifier: login.verificador });
  guardarToken(j);
  fs.rmSync(ARQ_LOGIN, { force: true });
  if (!String(j.scope ?? '').includes('video.upload')) console.warn('⚠️  o tiktok não liberou o escopo video.upload: ative a Content Posting API no app');
}

async function tokenDeAcesso() {
  if (!tiktokConectado()) throw new Error('tiktok não conectado (painel → agenda → conectar o tiktok)');
  const t = lerJson(ARQ_TOKEN);
  if (t.access_token && t.expira > Date.now()) return t.access_token;
  // o access_token dura 24 h; o refresh dura 1 ano (e pode vir um novo a cada renovação)
  const j = await pedirToken({ grant_type: 'refresh_token', refresh_token: t.refresh_token })
    .catch((erro) => { throw new Error(`login do tiktok expirou ou foi revogado; entre com o tiktok de novo (${erro.message})`); });
  guardarToken({ ...j, open_id: j.open_id ?? t.open_id });
  return j.access_token;
}

async function chamar(caminhoApi, corpo, token) {
  const r = await fetch(`${API}${caminhoApi}`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8' }, body: JSON.stringify(corpo ?? {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.error?.code && j.error.code !== 'ok')) throw new Error(`TikTok: ${j.error?.message || j.error?.code || `HTTP ${r.status}`}`);
  return j.data ?? {};
}

export async function perfil() {
  const token = await tokenDeAcesso();
  const r = await fetch(`${API}/v2/user/info/?fields=display_name,username`, { headers: { authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (j.error?.code && j.error.code !== 'ok') throw new Error(`TikTok: ${j.error.message || j.error.code}`);
  return j.data?.user?.username ? `@${j.data.user.username}` : (j.data?.user?.display_name ?? '?');
}

// legenda igual à do Instagram (com a chamada do funil padrão), sem palavrão aberto
function legendaDo(v) {
  const fp = lerConfig().funil_padrao;
  const temPalavra = fp?.palavra && String(v.legenda_post ?? '').toUpperCase().includes(String(fp.palavra).toUpperCase());
  const chamada = !v.funil?.palavra && fp?.legenda && !temPalavra ? `\n\n${fp.legenda}` : '';
  return `${v.legenda_post ?? ''}${chamada}\n\n${hashtagsDe(v.hashtags).join(' ')}`
    .replace(/\{([^}]+)\}/g, (_, w) => w.replace(/[aeiouáéíóú]/i, '*')).trim().slice(0, 2200);
}
const html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Manda o mp4 pra caixa de entrada do TikTok (upload em partes: até 64 MB vai inteiro).
export async function mandarRascunho(id) {
  const v = lerEstado().videos.find((x) => x.id === id);
  if (!v) throw new Error(`vídeo ${id} não existe`);
  if (!v.arquivo || !fs.existsSync(caminho(v.arquivo))) throw new Error('o mp4 desse vídeo não está em out/');
  const token = await tokenDeAcesso();
  const video = fs.readFileSync(caminho(v.arquivo));
  const tamanho = video.length;
  const PARTE = 10 * 1024 * 1024;
  const inteiro = tamanho <= 64 * 1024 * 1024;
  const parte = inteiro ? tamanho : PARTE;
  const partes = inteiro ? 1 : Math.floor(tamanho / PARTE); // a última leva o resto
  console.log(`📲 mandando pro rascunho do tiktok (${(tamanho / 1_048_576).toFixed(1)} MB, ${partes} parte${partes > 1 ? 's' : ''})...`);
  const ini = await chamar('/v2/post/publish/inbox/video/init/', { source_info: { source: 'FILE_UPLOAD', video_size: tamanho, chunk_size: parte, total_chunk_count: partes } }, token);
  if (!ini.upload_url) throw new Error('o tiktok não devolveu o endereço de upload');
  for (let i = 0; i < partes; i++) {
    const de = i * parte;
    const ate = i === partes - 1 ? tamanho - 1 : de + parte - 1;
    const r = await fetch(ini.upload_url, {
      method: 'PUT',
      headers: { 'content-type': 'video/mp4', 'content-length': String(ate - de + 1), 'content-range': `bytes ${de}-${ate}/${tamanho}` },
      body: video.subarray(de, ate + 1), signal: AbortSignal.timeout(10 * 60_000),
    });
    if (![200, 201, 206].includes(r.status)) throw new Error(`o upload pro tiktok falhou na parte ${i + 1} (HTTP ${r.status})`);
  }
  // espera o tiktok processar e entregar na caixa de entrada
  let status = 'PROCESSING_UPLOAD', motivo = '';
  for (let k = 0; k < 24 && !['SEND_TO_USER_INBOX', 'PUBLISH_COMPLETE', 'FAILED'].includes(status); k++) {
    await new Promise((ok) => setTimeout(ok, 5000));
    const s = await chamar('/v2/post/publish/status/fetch/', { publish_id: ini.publish_id }, token).catch(() => ({}));
    status = s.status ?? status;
    motivo = s.fail_reason ?? '';
  }
  if (status === 'FAILED') throw new Error(`o tiktok recusou o vídeo (${motivo || 'sem motivo'})`);
  marcarPostagem(id, 'tiktok', { feito: false });
  atualizarVideo(id, { tiktok_rascunho: { publish_id: ini.publish_id, status, em: new Date().toISOString() } });
  const legenda = legendaDo(v);
  const avisou = await avisarTelegram(`📲 <b>TikTok: rascunho na sua caixa de entrada</b>\n"${html(v.titulo ?? v.id)}"\n\nabre o app (notificação do TikTok), põe um som em alta baixinho e posta. legenda pra copiar:\n\n<code>${html(legenda)}</code>`);
  console.log(`✅ TikTok: rascunho enviado (${status === 'SEND_TO_USER_INBOX' ? 'já está na caixa de entrada' : 'processando, chega em instantes'})${avisou ? '; legenda mandada no telegram' : ''}`);
  if (!avisou) console.log(`   legenda:\n${legenda}`);
}

// ---------- linha de comando ----------
if (process.argv[1]?.endsWith('tiktok.mjs')) {
  const arg = process.argv[2];
  try {
    if (arg === 'testar') console.log(`✅ tiktok conectado: ${await perfil()}`);
    else if (arg) await mandarRascunho(arg);
    else console.log('uso: node estudio/tiktok.mjs testar | <id do vídeo>');
  } catch (erro) {
    console.error(`❌ ${erro.message}`);
    process.exit(1);
  }
}
