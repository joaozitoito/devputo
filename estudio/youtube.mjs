// Agente postador do YouTube: sobe o vídeo aprovado JÁ AGENDADO no YouTube Studio (status.publishAt).
// Como o agendamento fica no próprio YouTube, o PC não precisa estar ligado na hora: só quando sobe.
//
// Uso:  node estudio/youtube.mjs testar     (confere o login e mostra o canal)
//       node estudio/youtube.mjs <id>       (sobe esse vídeo agora, agendado pro horário da agenda)
// O painel chama sozinho pra todo aprovado que tem horário, se o YouTube estiver conectado.
//
// Login: YOUTUBE_CLIENT_ID e YOUTUBE_CLIENT_SECRET no .env (cliente OAuth "App para computador")
// + producao/youtube-token.json (refresh_token, criado pelo botão "entrar com o google" do painel).
// Atenção: até o Google aprovar a auditoria do projeto, todo vídeo enviado pela API fica privado.
import fs from 'node:fs';
import { caminho, carregarEnv, lerJson, salvarJson, hashtagsDe } from './lib/util.mjs';
import { lerEstado, atualizarVideo } from './lib/producao.mjs';
import { marcarPostagem } from './lib/agenda.mjs';

carregarEnv();
export const ARQ_TOKEN = caminho('producao', 'youtube-token.json');
// youtube (completo) é o que deixa mudar o horário de um vídeo que já subiu
export const ESCOPOS = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube';

export const youtubeConectado = () => Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET && fs.existsSync(ARQ_TOKEN));

async function pegarJson(url, opcoes) {
  const r = await fetch(url, opcoes);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`YouTube: ${j.error?.message ?? j.error_description ?? j.error ?? `HTTP ${r.status}`}`);
  return j;
}

// Troca o código do login (volta do Google) pelo refresh_token e guarda.
export async function trocarCodigo(code, redirect) {
  const j = await pegarJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ code, client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: process.env.YOUTUBE_CLIENT_SECRET, redirect_uri: redirect, grant_type: 'authorization_code' }),
  });
  if (!j.refresh_token) throw new Error('o Google não mandou o refresh_token. Tente "entrar com o google" de novo');
  salvarJson(ARQ_TOKEN, { refresh_token: j.refresh_token, em: new Date().toISOString() });
}

async function tokenDeAcesso() {
  if (!youtubeConectado()) throw new Error('youtube não conectado (painel → agenda → conectar o youtube)');
  const { refresh_token } = lerJson(ARQ_TOKEN);
  const j = await pegarJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ refresh_token, client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: process.env.YOUTUBE_CLIENT_SECRET, grant_type: 'refresh_token' }),
  }).catch((erro) => { throw new Error(`login do youtube expirou ou foi revogado; entre com o google de novo (${erro.message})`); });
  return j.access_token;
}

export async function canal() {
  const token = await tokenDeAcesso();
  const j = await pegarJson('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { authorization: `Bearer ${token}` } });
  return j.items?.[0]?.snippet?.title ?? '?';
}

export async function publicar(id) {
  const v = lerEstado().videos.find((x) => x.id === id);
  if (!v) throw new Error(`vídeo ${id} não existe`);
  if (!v.arquivo || !fs.existsSync(caminho(v.arquivo))) throw new Error('o mp4 desse vídeo não está em out/');
  const token = await tokenDeAcesso();

  const limpar = (t) => String(t ?? '').replace(/[{}]/g, '').replace(/[<>]/g, '').trim();
  const titulo = `${limpar(v.titulo ?? v.capa_texto ?? v.id).slice(0, 88)} #shorts`;
  const descricao = limpar(`${v.legenda_post ?? ''}\n\n${hashtagsDe(v.hashtags).join(' ')}`).slice(0, 4900);
  // agenda no YouTube se o horário estiver pelo menos 15 min no futuro; senão, sai público na hora
  const quando = v.agendado_para ? new Date(v.agendado_para) : null;
  const agendar = quando && quando.getTime() > Date.now() + 15 * 60_000;
  const status = agendar
    ? { privacyStatus: 'private', publishAt: quando.toISOString(), selfDeclaredMadeForKids: false }
    : { privacyStatus: 'public', selfDeclaredMadeForKids: false };

  const video = fs.readFileSync(caminho(v.arquivo));
  console.log(`☁️  subindo pro youtube (${(video.length / 1_048_576).toFixed(1)} MB)${agendar ? `, agendado pra ${v.agendado_para.replace('T', ' ')}` : ', público agora'}...`);
  const inicio = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-length': String(video.length), 'x-upload-content-type': 'video/mp4' },
    body: JSON.stringify({ snippet: { title: titulo, description: descricao, categoryId: '28', defaultLanguage: 'pt-BR' }, status }),
  });
  if (!inicio.ok) {
    const j = await inicio.json().catch(() => ({}));
    throw new Error(`o youtube recusou o envio (${j.error?.message ?? `HTTP ${inicio.status}`})`);
  }
  const envio = await fetch(inicio.headers.get('location'), {
    method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: video, signal: AbortSignal.timeout(10 * 60_000),
  });
  const subido = await envio.json().catch(() => ({}));
  if (!envio.ok || !subido.id) throw new Error(`o upload pro youtube falhou (${subido.error?.message ?? `HTTP ${envio.status}`})`);

  // thumbnail: precisa do canal verificado por telefone. Se falhar, o vídeo continua valendo.
  if (v.capa && fs.existsSync(caminho(v.capa))) {
    try {
      await pegarJson(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${subido.id}`, {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' }, body: fs.readFileSync(caminho(v.capa)),
      });
      console.log('   thumbnail ok');
    } catch (erro) {
      console.warn(`⚠️  thumbnail não foi (${erro.message}). Canal verificado em youtube.com/verify?`);
    }
  }

  const link = `https://www.youtube.com/shorts/${subido.id}`;
  marcarPostagem(id, 'youtube', { feito: true, link });
  atualizarVideo(id, { youtube_status: { privacidade: subido.status?.privacyStatus ?? null, publica_em: subido.status?.publishAt ?? null, conferido_em: new Date().toISOString() } });
  if (subido.status?.privacyStatus === 'private' && !agendar) console.warn('⚠️  o youtube deixou privado: o projeto ainda não passou na auditoria');
  console.log(`✅ YouTube: ${link}${agendar ? ` (agendado pra ${v.agendado_para.replace('T', ' ')})` : ''}`);
}

// Pergunta pro YouTube como está cada vídeo que já subiu (agendado, público, privado travado...).
export async function conferir() {
  const token = await tokenDeAcesso();
  const comLink = lerEstado().videos.map((v) => [v, v.postagens?.youtube?.link?.match(/(?:shorts\/|v=|youtu\.be\/)([\w-]{11})/)?.[1]]).filter(([, yt]) => yt);
  for (let i = 0; i < comLink.length; i += 50) {
    const lote = comLink.slice(i, i + 50);
    const j = await pegarJson(`https://www.googleapis.com/youtube/v3/videos?part=status&id=${lote.map(([, yt]) => yt).join(',')}`, { headers: { authorization: `Bearer ${token}` } });
    const porId = Object.fromEntries((j.items ?? []).map((it) => [it.id, it.status]));
    for (const [v, yt] of lote) {
      const st = porId[yt];
      atualizarVideo(v.id, { youtube_status: st
        ? { privacidade: st.privacyStatus, publica_em: st.publishAt ?? null, conferido_em: new Date().toISOString() }
        : { privacidade: 'sumiu', conferido_em: new Date().toISOString() } });
    }
  }
  console.log(`✅ youtube conferido: ${comLink.length} vídeo(s)`);
}

// Muda no YouTube o horário de um vídeo que já subiu, pro agendado_para atual do painel.
export async function reagendar(id) {
  const v = lerEstado().videos.find((x) => x.id === id);
  const yt = v?.postagens?.youtube?.link?.match(/(?:shorts\/|v=|youtu\.be\/)([\w-]{11})/)?.[1];
  if (!yt || !v.agendado_para) throw new Error('esse vídeo não está no youtube ou não tem horário');
  const token = await tokenDeAcesso();
  const quando = new Date(v.agendado_para);
  const agendar = quando.getTime() > Date.now() + 15 * 60_000;
  const status = agendar ? { privacyStatus: 'private', publishAt: quando.toISOString(), selfDeclaredMadeForKids: false } : { privacyStatus: 'public', selfDeclaredMadeForKids: false };
  const r = await fetch('https://www.googleapis.com/youtube/v3/videos?part=status', {
    method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ id: yt, status }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const semPermissao = r.status === 403 && /insufficient|permission|scope/i.test(JSON.stringify(j));
    throw new Error(semPermissao ? 'o login do youtube não tem permissão pra mudar horário. reconecte o youtube no postador (entrar com o google de novo)' : `youtube recusou (${j.error?.message ?? r.status})`);
  }
  atualizarVideo(id, { youtube_status: { privacidade: j.status?.privacyStatus ?? status.privacyStatus, publica_em: j.status?.publishAt ?? null, conferido_em: new Date().toISOString() } });
  console.log(`✅ YouTube reagendado: "${v.titulo}" → ${agendar ? v.agendado_para.replace('T', ' ') : 'público agora'}`);
}

// Tira do agendamento: o vídeo fica privado no YouTube, sem data pra sair (painel: "voltar pra aprovação").
export async function tirar(id) {
  const v = lerEstado().videos.find((x) => x.id === id);
  const yt = v?.postagens?.youtube?.link?.match(/(?:shorts\/|v=|youtu\.be\/)([\w-]{11})/)?.[1];
  if (!yt) throw new Error('esse vídeo não está no youtube');
  const token = await tokenDeAcesso();
  const r = await fetch('https://www.googleapis.com/youtube/v3/videos?part=status', {
    method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ id: yt, status: { privacyStatus: 'private', selfDeclaredMadeForKids: false } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`youtube recusou (${j.error?.message ?? r.status})`);
  atualizarVideo(id, { youtube_status: { privacidade: 'private', publica_em: null, conferido_em: new Date().toISOString() } });
  console.log(`✅ YouTube: "${v.titulo}" saiu do agendamento (privado até aprovar de novo)`);
}

// ---------- linha de comando ----------
const arg = process.argv[2];
if (arg && process.argv[1]?.endsWith('youtube.mjs')) {
  try {
    if (arg === 'testar') console.log(`✅ YouTube conectado no canal "${await canal()}"`);
    else if (arg === 'conferir') await conferir();
    else if (arg === 'reagendar') await reagendar(process.argv[3]);
    else if (arg === 'tirar') await tirar(process.argv[3]);
    else await publicar(arg);
  } catch (erro) {
    console.error(`❌ ${erro.message}`);
    process.exit(1);
  }
}
