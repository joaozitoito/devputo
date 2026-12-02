// Agente postador do Instagram: publica um vídeo aprovado como Reel, com capa e legenda.
//
// Uso:  node estudio/instagram.mjs testar     (confere se o token funciona e mostra a conta)
//       node estudio/instagram.mjs <id>       (publica agora)
// O painel chama sozinho no horário da agenda, se INSTAGRAM_TOKEN estiver no .env.
//
// Aceita token do Instagram (IGAA) ou do Facebook com página ligada (EAA): ver lib/instagram-api.mjs.
// Como funciona: o vídeo sobe direto pros servidores da Meta (upload "resumable" em rupload.facebook.com),
// a Meta processa e publica. Só a capa (um jpg pequeno) passa pelo litterbox, que a API pede por link
// público; tenta litterbox, uguu e tmpfiles, e se nenhum funcionar posta sem capa. O token dura 60 dias e é renovado sozinho.
import fs from 'node:fs';
import path from 'node:path';
import { caminho, carregarEnv, lerConfig, hashtagsDe } from './lib/util.mjs';
import { api, conexao, tirarPausa } from './lib/instagram-api.mjs';
import { lerEstado } from './lib/producao.mjs';
import { marcarPostagem } from './lib/agenda.mjs';

carregarEnv();

// ---------- hospedagem temporária (só pra capa: a API pede a capa por link público) ----------
// Tenta um serviço grátis atrás do outro; o primeiro que devolver um link direto ganha.
const HOSPEDAGENS = [
  ['litterbox', async (arq, blob) => {
    const form = new FormData();
    form.set('reqtype', 'fileupload');
    form.set('time', '12h');
    form.set('fileToUpload', blob, path.basename(arq));
    const r = await fetch('https://litterbox.catbox.moe/resources/internals/api.php', { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) });
    return (await r.text()).trim();
  }],
  ['uguu', async (arq, blob) => {
    const form = new FormData();
    form.set('files[]', blob, path.basename(arq));
    const r = await fetch('https://uguu.se/upload', { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) });
    return (await r.json()).files?.[0]?.url;
  }],
  ['tmpfiles', async (arq, blob) => {
    const form = new FormData();
    form.set('file', blob, path.basename(arq));
    const r = await fetch('https://tmpfiles.org/api/v1/upload', { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) });
    // o link que eles devolvem é uma página; o arquivo direto fica em /dl/
    return (await r.json()).data?.url?.replace('://tmpfiles.org/', '://tmpfiles.org/dl/').replace(/^http:/, 'https:');
  }],
];
async function hospedar(arquivo) {
  const blob = new Blob([fs.readFileSync(arquivo)]);
  const falhas = [];
  for (const [nome, subir] of HOSPEDAGENS) {
    try {
      const url = String((await subir(arquivo, blob)) ?? '').trim();
      if (/^https:\/\/\S+$/.test(url)) {
        console.log(`   capa no ${nome}`);
        return url;
      }
      falhas.push(`${nome}: resposta estranha`);
    } catch (erro) {
      falhas.push(`${nome}: ${erro.name === 'TimeoutError' ? 'demorou' : erro.message}`);
    }
  }
  throw new Error(`nenhum serviço aceitou ${path.basename(arquivo)} (${falhas.join('; ')})`);
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function conta() {
  const c = await conexao();
  return { user_id: c.igId, username: c.username, tipo: c.tipo };
}

export async function publicar(id) {
  const v = lerEstado().videos.find((x) => x.id === id);
  if (!v) throw new Error(`vídeo ${id} não existe`);
  if (!v.arquivo || !fs.existsSync(caminho(v.arquivo))) throw new Error('o mp4 desse vídeo não está em out/');
  const eu = await conta();

  let capaUrl = null;
  if (v.capa && fs.existsSync(caminho(v.capa))) {
    capaUrl = await hospedar(caminho(v.capa)).catch((erro) => {
      console.warn(`⚠️  capa não subiu (${erro.message}); posto sem capa`);
      return null;
    });
  }

  const censurar = (t) => t.replace(/\{([^}]+)\}/g, (_, p) => (p.length > 1 ? `${p[0]}*${p.slice(2)}` : p));
  // funil de follow: se o vídeo não tem funil próprio, a legenda chama pra palavra do funil padrão
  const fp = lerConfig().funil_padrao;
  const chamadaFunil = !v.funil?.palavra && fp?.legenda && !String(v.legenda_post ?? '').toUpperCase().includes(String(fp.palavra ?? '').toUpperCase()) ? `\n\n${fp.legenda}` : '';
  const legenda = censurar(`${v.legenda_post ?? ''}${chamadaFunil}\n\n${hashtagsDe(v.hashtags).join(' ')}`).trim().slice(0, 2200);
  const video = fs.readFileSync(caminho(v.arquivo));
  const c = await conexao();
  // "Request processing failed" no upload costuma ser falha passageira da Meta: tenta de novo com um post novo.
  let container;
  let erroUpload = null;
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    if (tentativa > 1) {
      console.log(`🔁 tentando de novo (${tentativa}/3) daqui a 30 s...`);
      await esperar(30_000);
    }
    console.log('📦 criando o post no Instagram...');
    container = await api('POST', `/${eu.user_id}/media`, { params: {
      media_type: 'REELS',
      upload_type: 'resumable',
      caption: legenda,
      share_to_feed: 'true',
      ...(capaUrl ? { cover_url: capaUrl } : {}),
    } });
    console.log(`☁️  subindo o vídeo direto pra Meta (${(video.length / 1_048_576).toFixed(1)} MB)...`);
    // A doc da Meta pede o token de USUÁRIO no upload; se não tiver, tenta com o da página.
    const destino = container.uri ?? `https://rupload.facebook.com/ig-api-upload/v27.0/${container.id}`;
    for (const tok of [c.userToken, c.token].filter(Boolean)) {
      const r = await fetch(destino, {
        method: 'POST',
        headers: { authorization: `OAuth ${tok}`, offset: '0', file_size: String(video.length), 'content-type': 'application/octet-stream' },
        body: video,
        signal: AbortSignal.timeout(5 * 60_000),
      });
      const up = await r.json().catch(() => ({}));
      if (r.ok && up.success !== false) { erroUpload = null; break; }
      erroUpload = up.debug_info?.message ?? up.error?.message ?? `HTTP ${r.status}`;
      console.log(`   upload recusado com o token ${tok === c.userToken ? 'de usuário' : 'da página'} (${erroUpload})`);
    }
    if (!erroUpload) break;
  }
  if (erroUpload) throw new Error(`a Meta recusou o upload do vídeo (${erroUpload})`);

  // A Meta processa o vídeo: confere a cada 20 s, por até 10 min.
  for (let i = 0; i < 30; i++) {
    await esperar(20_000);
    const { status_code: st, status } = await api('GET', `/${container.id}`, { params: { fields: 'status_code,status' } });
    if (st === 'FINISHED') break;
    if (st === 'ERROR' || st === 'EXPIRED') throw new Error(`o Instagram recusou o vídeo (${status ?? st})`);
    console.log(`   processando... (${st})`);
    if (i === 29) throw new Error('o Instagram demorou mais de 10 min pra processar; tente de novo pelo painel');
  }

  const post = await api('POST', `/${eu.user_id}/media_publish`, { params: { creation_id: container.id } });
  const { permalink } = await api('GET', `/${post.id}`, { params: { fields: 'permalink' } }).catch(() => ({}));
  marcarPostagem(id, 'instagram', { feito: true, link: permalink ?? `https://www.instagram.com/${eu.username}/` });
  console.log(`✅ Publicado no Instagram: ${permalink ?? post.id}`);
}

// ---------- linha de comando ----------
const arg = process.argv[2];
if (arg) {
  try {
    if (arg === 'testar') {
      tirarPausa(); // testar na mão sempre tenta de verdade, mesmo com a pausa de bloqueio
      const eu = await conta();
      console.log(`✅ Conectado como @${eu.username} (pelo ${eu.tipo === 'facebook' ? 'Facebook/página' : 'login do Instagram'})`);
      const limite = await api('GET', `/${eu.user_id}/content_publishing_limit`, { params: { fields: 'quota_usage,config' } }).catch(() => null);
      if (limite?.data?.[0]) console.log(`   posts pela API nas últimas 24 h: ${limite.data[0].quota_usage}/${limite.data[0].config?.quota_total ?? '?'}`);
      // o funil (responder comentário + DM) precisa dessas permissões no token
      const c = await conexao();
      if (c.tipo === 'facebook' && c.userToken) {
        const r = await fetch(`https://graph.facebook.com/me/permissions?access_token=${encodeURIComponent(c.userToken)}`).then((x) => x.json()).catch(() => ({}));
        const tem = new Set((r.data ?? []).filter((p) => p.status === 'granted').map((p) => p.permission));
        const funil = ['instagram_manage_comments', 'instagram_manage_messages', 'instagram_manage_insights'];
        const faltam = funil.filter((p) => !tem.has(p));
        console.log(faltam.length ? `⚠️  faltam permissões no token (funil e métricas): ${faltam.join(', ')}. Gere um token novo no Graph API Explorer marcando elas.` : '✅ o token tem as permissões do funil (comentário e DM) e das métricas');
      }
    } else {
      await publicar(arg);
    }
  } catch (erro) {
    console.error(`❌ ${erro.message}`);
    process.exit(1);
  }
}
