// Agente de concorrência: analisa o nicho, acha o que está funcionando e escreve o playbook.
//
// Uso:  npm run concorrencia
//
// Fontes (todas grátis):
//   - Instagram (a fonte principal): os perfis do nicho que você lista no painel, pela API oficial
//     (business discovery: posts, likes, comentários e capas dos Reels deles) + hashtags do nicho.
//   - API do YouTube Data (YOUTUBE_API_KEY no .env): canais concorrentes e buscas do nicho.
//     Acha os Shorts que performaram muito acima da média do próprio canal.
//   - yt-dlp: baixa a legenda automática dos melhores pra analisar ganchos e estrutura.
//   - producao/links-virais.txt: links de Reels e TikToks que você salvou (um por linha).
//   - As métricas dos seus próprios vídeos (que você anota no painel).
// Resultado: producao/playbook.md, que o roteirista e o agente de pauta seguem.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { caminho, carregarEnv, lerConfig } from './lib/util.mjs';
import { perguntarClaude, perguntarClaudeComImagens, lerPlaybook } from './lib/claude.mjs';
import { api as apiInsta, conexao as conexaoInsta, temToken as temTokenInsta } from './lib/instagram-api.mjs';
import { rodarFfmpeg } from './lib/util.mjs';
import { lerEstado } from './lib/producao.mjs';

carregarEnv();
const config = lerConfig();
const cfg = config.concorrencia ?? {};
const CHAVE = process.env.YOUTUBE_API_KEY;
const API = 'https://www.googleapis.com/youtube/v3';

async function yt(recurso, params) {
  const url = new URL(`${API}/${recurso}`);
  for (const [k, v] of Object.entries({ ...params, key: CHAVE })) url.searchParams.set(k, v);
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`YouTube API (${recurso}) respondeu ${resp.status}: ${(await resp.text()).slice(0, 300)}`);
  return resp.json();
}

// PT1M5S -> 65
function segundos(iso) {
  const m = iso?.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? (Number(m[1] ?? 0) * 3600) + (Number(m[2] ?? 0) * 60) + Number(m[3] ?? 0) : 0;
}

function mediana(nums) {
  const s = [...nums].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

async function detalhes(ids) {
  const videos = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await yt('videos', { part: 'snippet,statistics,contentDetails', id: ids.slice(i, i + 50).join(',') });
    for (const v of r.items ?? []) {
      videos.push({
        id: v.id,
        url: `https://youtube.com/shorts/${v.id}`,
        canal: v.snippet.channelTitle,
        canal_id: v.snippet.channelId,
        titulo: v.snippet.title,
        publicado: v.snippet.publishedAt.slice(0, 10),
        duracao_s: segundos(v.contentDetails.duration),
        views: Number(v.statistics.viewCount ?? 0),
        likes: Number(v.statistics.likeCount ?? 0),
        comentarios: Number(v.statistics.commentCount ?? 0),
      });
    }
  }
  return videos.filter((v) => v.duracao_s > 0 && v.duracao_s <= (cfg.duracao_maxima_s ?? 180));
}

async function videosDosCanais() {
  const todos = [];
  for (const handle of cfg.canais_youtube ?? []) {
    try {
      const canal = await yt('channels', { part: 'contentDetails,snippet', forHandle: handle.replace(/^@?/, '@') });
      const uploads = canal.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
      if (!uploads) { console.warn(`⚠️  Canal não encontrado: ${handle}`); continue; }
      const lista = await yt('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: 50 });
      const vids = await detalhes(lista.items.map((i) => i.contentDetails.videoId));
      const med = mediana(vids.map((v) => v.views)) || 1;
      for (const v of vids) todos.push({ ...v, fonte: `canal ${handle}`, vezes_a_media: Number((v.views / med).toFixed(1)) });
      console.log(`   📺 ${handle}: ${vids.length} shorts (mediana ${med.toLocaleString('pt-BR')} views)`);
    } catch (erro) {
      console.warn(`⚠️  ${handle}: ${erro.message}`);
    }
  }
  return todos;
}

async function videosDasBuscas() {
  const todos = [];
  const desde = new Date(Date.now() - (cfg.dias_busca ?? 30) * 864e5).toISOString();
  for (const termo of cfg.buscas ?? []) {
    try {
      // Cada busca custa 100 da cota diária grátis de 10.000.
      const r = await yt('search', { part: 'id', q: termo, type: 'video', videoDuration: 'short', order: 'viewCount', publishedAfter: desde, maxResults: 25, regionCode: cfg.regiao ?? 'BR', relevanceLanguage: 'pt' });
      const vids = await detalhes(r.items.map((i) => i.id.videoId));
      for (const v of vids) todos.push({ ...v, fonte: `busca "${termo}"` });
      console.log(`   🔎 "${termo}": ${vids.length} shorts`);
    } catch (erro) {
      console.warn(`⚠️  busca "${termo}": ${erro.message}`);
    }
  }
  return todos;
}

// Só serve o que é do nicho: dev, programação, TI, faculdade de TI, IA. O resto (humor genérico) é lixo pra nós.
const NICHO = new RegExp(cfg.regex_nicho ?? '(program|dev\\b|devs\\b|desenvolv|c[oó]dig|\\bbug|deploy|commit|\\bgit|github|java|python|javascript|\\bjs\\b|react|node|\\bsql|banco de dados|backend|front.?end|full.?stack|\\bti\\b|\\btech|tecnologia|software|computa|faculdade de|\\bads\\b|est[aá]gio|\\bia\\b|intelig[eê]ncia artificial|chatgpt|claude|copilot|codex|gemini|\\bapi\\b|linux|servidor|hacker|startup|\\bjunior|j[uú]nior|s[eê]nior|\\bpleno|vibe ?cod)', 'i');
const doNicho = (...textos) => NICHO.test(textos.filter(Boolean).join(' '));

// ---------- Instagram ----------
const CAMPOS_POST = 'caption,like_count,comments_count,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url';
async function perfisDoInstagram() {
  const perfis = (cfg.instagram ?? []).map((h) => String(h).trim().replace(/^@/, '')).filter(Boolean);
  if (!perfis.length) return [];
  const { igId } = await conexaoInsta();
  const todos = [];
  for (const user of perfis) {
    try {
      const r = await apiInsta('GET', `/${igId}`, { params: { fields: `business_discovery.username(${user}){username,followers_count,media_count,media.limit(30){${CAMPOS_POST}}}` } });
      const bd = r.business_discovery;
      const posts = (bd?.media?.data ?? []).map((m) => ({
        perfil: `@${bd.username}`, seguidores: bd.followers_count, tipo: m.media_product_type === 'REELS' ? 'reel' : (m.media_type ?? '').toLowerCase(),
        legenda: (m.caption ?? '').slice(0, 400), likes: m.like_count ?? null, comentarios: m.comments_count ?? 0,
        data: m.timestamp?.slice(0, 10), link: m.permalink, capa: m.thumbnail_url ?? (m.media_type === 'IMAGE' ? m.media_url : null),
      }));
      const med = mediana(posts.map((p) => p.likes ?? 0)) || 1;
      for (const p of posts) todos.push({ ...p, vezes_a_media: Number(((p.likes ?? 0) / med).toFixed(1)), likes_por_mil_seguidores: bd.followers_count ? Number((((p.likes ?? 0) / bd.followers_count) * 1000).toFixed(1)) : null });
      console.log(`   📸 @${bd.username}: ${posts.length} posts, ${bd.followers_count?.toLocaleString('pt-BR')} seguidores (mediana ${med} likes)`);
    } catch (erro) {
      console.warn(`⚠️  @${user}: ${erro.message.includes('Invalid user') || erro.message.includes('Cannot find') ? 'perfil não encontrado ou não é conta profissional (pessoal não aparece na API)' : erro.message}`);
    }
  }
  return todos;
}

// Hashtags do nicho: os posts que estão no topo agora (a Meta limita a 30 hashtags diferentes por semana).
async function hashtagsDoInstagram() {
  const tags = (cfg.hashtags_instagram ?? []).slice(0, 4);
  if (!tags.length) return [];
  const { igId } = await conexaoInsta();
  const todos = [];
  for (const tag of tags) {
    try {
      const busca = await apiInsta('GET', '/ig_hashtag_search', { params: { user_id: igId, q: tag.replace(/^#/, '') } });
      const hid = busca.data?.[0]?.id;
      if (!hid) continue;
      const r = await apiInsta('GET', `/${hid}/top_media`, { params: { user_id: igId, fields: 'caption,like_count,comments_count,media_type,permalink,timestamp', limit: 30 } });
      const posts = (r.data ?? []).filter((m) => doNicho(m.caption)).map((m) => ({
        perfil: `#${tag}`, tipo: (m.media_type ?? '').toLowerCase(), legenda: (m.caption ?? '').slice(0, 400),
        likes: m.like_count ?? null, comentarios: m.comments_count ?? 0, data: m.timestamp?.slice(0, 10), link: m.permalink,
      }));
      todos.push(...posts);
      console.log(`   #️⃣  #${tag}: ${posts.length} posts do nicho no topo`);
    } catch (erro) {
      console.warn(`⚠️  #${tag}: ${erro.message} (a busca por hashtag pode precisar de aprovação da Meta; os perfis continuam funcionando)`);
      break;
    }
  }
  return todos;
}

// Monta uma folha com as capas dos melhores Reels, pro Claude VER o que funciona (não só ler).
async function folhaDeCapas(posts) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'devputo-capas-'));
  let n = 0;
  for (const p of posts) {
    if (!p.capa || n >= 12) continue;
    try {
      const r = await fetch(p.capa);
      if (!r.ok) continue;
      n += 1;
      fs.writeFileSync(path.join(pasta, `${String(n).padStart(2, '0')}.jpg`), Buffer.from(await r.arrayBuffer()));
      p.n_capa = n;
    } catch { /* capa expirada: segue */ }
  }
  if (!n) return null;
  const saida = caminho('producao', 'concorrencia-capas.jpg');
  rodarFfmpeg(['-v', 'error', '-y', '-framerate', '1', '-i', path.join(pasta, '%02d.jpg'), '-vf', 'scale=270:480:force_original_aspect_ratio=decrease,pad=270:480:(ow-iw)/2:(oh-ih)/2,tile=6x2', '-frames:v', '1', '-q:v', '4', saida]);
  fs.rmSync(pasta, { recursive: true, force: true });
  return fs.existsSync(saida) ? saida : null;
}

function temYtDlp() {
  return spawnSync('yt-dlp', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' }).status === 0;
}

// Baixa a legenda (manual ou automática) e devolve só o texto.
function transcricao(url) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'devputo-'));
  spawnSync('yt-dlp', ['--skip-download', '--write-subs', '--write-auto-subs', '--sub-langs', 'pt.*,en.*', '--sub-format', 'vtt', '-o', path.join(pasta, 'v.%(ext)s'), url], { encoding: 'utf8', shell: process.platform === 'win32', timeout: 60000 });
  const vtt = fs.readdirSync(pasta).find((f) => f.endsWith('.vtt'));
  if (!vtt) return '';
  const linhas = fs.readFileSync(path.join(pasta, vtt), 'utf8').split('\n')
    .filter((l) => l && !l.includes('-->') && !/^(WEBVTT|Kind:|Language:|\d+$)/.test(l))
    .map((l) => l.replace(/<[^>]+>/g, '').trim());
  fs.rmSync(pasta, { recursive: true, force: true });
  return [...new Set(linhas)].join(' ').slice(0, 1500);
}

// Links que você salvou na mão (Reels, TikTok, Shorts). O yt-dlp tenta ler os dados públicos.
function linksManuais(comYtDlp) {
  const arquivo = caminho('producao', 'links-virais.txt');
  if (!fs.existsSync(arquivo)) return [];
  return fs.readFileSync(arquivo, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((linha) => {
    const [url, ...nota] = linha.split(/\s+/);
    const item = { url, nota_do_dev: nota.join(' '), fonte: 'link salvo' };
    if (!comYtDlp) return item;
    const r = spawnSync('yt-dlp', ['--dump-json', '--skip-download', url], { encoding: 'utf8', shell: process.platform === 'win32', timeout: 60000 });
    if (r.status === 0) {
      try {
        const d = JSON.parse(r.stdout);
        Object.assign(item, { titulo: d.title, canal: d.uploader, views: d.view_count, likes: d.like_count, duracao_s: d.duration, descricao: (d.description ?? '').slice(0, 300) });
      } catch { /* fica só com o link */ }
    }
    return item;
  });
}

console.log('🕵️  Analisando a concorrência...');
const comYtDlp = temYtDlp();
if (!comYtDlp) console.warn('⚠️  yt-dlp não instalado (pip install yt-dlp): vou analisar sem as falas dos vídeos.');

let instagram = [];
if (temTokenInsta() && ((cfg.instagram ?? []).length || (cfg.hashtags_instagram ?? []).length)) {
  try {
    instagram = [...await perfisDoInstagram(), ...await hashtagsDoInstagram()];
  } catch (erro) {
    console.warn(`⚠️  Instagram: ${erro.message}`);
  }
} else {
  console.warn('⚠️  Sem perfis do Instagram na lista: adicione os @ do nicho na aba "concorrência" do painel.');
}
// os que mais passaram da média do próprio perfil, depois os com mais likes por seguidor
instagram.sort((a, b) => (b.vezes_a_media ?? 0) - (a.vezes_a_media ?? 0) || (b.likes ?? 0) - (a.likes ?? 0));
const instaTop = instagram.slice(0, cfg.analisar_top_instagram ?? 25);
const capas = await folhaDeCapas(instaTop.filter((p) => p.tipo === 'reel' || p.capa));

let youtube = [];
if (CHAVE) {
  const brutos = [...await videosDosCanais(), ...await videosDasBuscas()];
  youtube = brutos.filter((v) => v.fonte.startsWith('canal') || doNicho(v.titulo));
  if (brutos.length > youtube.length) console.log(`   🧹 ${brutos.length - youtube.length} vídeos do YouTube fora do nicho jogados fora`);
} else {
  console.warn('⚠️  Sem YOUTUBE_API_KEY no .env: pulando a busca no YouTube (só links salvos e suas métricas).');
}

// Remove repetidos e pega os melhores: primeiro os que mais passaram da média do canal, depois por views.
const unicos = [...new Map(youtube.map((v) => [v.id, v])).values()];
unicos.sort((a, b) => (b.vezes_a_media ?? 0) - (a.vezes_a_media ?? 0) || b.views - a.views);
const destaques = unicos.slice(0, cfg.analisar_top ?? 15);
if (comYtDlp) {
  for (const v of destaques) {
    v.fala = transcricao(v.url);
    if (v.fonte.startsWith('busca') && !doNicho(v.titulo, v.fala)) v.fora_do_nicho = true;
    console.log(`   📝 ${v.titulo.slice(0, 60)}${v.fala ? '' : ' (sem legenda)'}`);
  }
}
const destaquesNicho = destaques.filter((v) => !v.fora_do_nicho);
const manuais = linksManuais(comYtDlp);

// Seus próprios resultados, pra comparar com o que funciona lá fora.
const meus = lerEstado().videos.filter((v) => v.metricas && Object.keys(v.metricas).length)
  .map((v) => ({ titulo: v.titulo, tipo: v.tipo, origem: v.origem, metricas: v.metricas }));

if (!instaTop.length && !destaquesNicho.length && !manuais.length && !meus.length) {
  console.error('❌ Sem dados pra analisar. Adicione perfis do Instagram do nicho na aba "concorrência" do painel (ou links salvos).');
  process.exit(1);
}

const sistema = `Você é o analista de conteúdo do perfil "devputo" (Shorts, Reels e TikTok sem rosto, humor de dev desnaturado com narração TTS e legenda palavra por palavra, ilustrações em mangá P&B).
O perfil vive no INSTAGRAM: os dados do Instagram mandam; o YouTube é só complemento. Ignore qualquer coisa fora do nicho (dev, programação, TI, faculdade de TI, IA), mesmo que tenha muitas views.
Sua função: estudar o que está funcionando no nicho e transformar isso em regras práticas pro roteirista e pro agente de pauta. Seja específico e baseado nos dados: cite exemplos (título, views, quantas vezes acima da média). Não invente números. Escreva em português, direto, em markdown.`;

const pedido = `PLAYBOOK ANTERIOR (atualize, não jogue fora o que ainda vale):
${lerPlaybook() || '(nenhum ainda)'}

INSTAGRAM, PERFIS E HASHTAGS DO NICHO (vezes_a_media = likes do post / mediana do perfil; likes_por_mil_seguidores compara perfis de tamanhos diferentes; n_capa = posição na imagem das capas):
${JSON.stringify(instaTop.map(({ capa, ...p }) => p), null, 1)}
${capas ? '\nA IMAGEM anexa mostra as capas dos melhores Reels (1–6 em cima, 7–12 embaixo, pelo n_capa). Diga o que as capas que bombam têm em comum (texto, rosto/personagem, cor, quantas palavras).\n' : ''}
YOUTUBE (complemento, só do nicho; vezes_a_media = views / mediana do canal):
${JSON.stringify(destaquesNicho, null, 1)}

LINKS SALVOS PELO DEV (Reels/TikTok/Shorts):
${JSON.stringify(manuais, null, 1)}

MÉTRICAS DOS VÍDEOS DO PRÓPRIO DEVPUTO:
${JSON.stringify(meus, null, 1)}

Escreva o playbook com estas seções:
# playbook do devputo (atualizado em ${new Date().toLocaleDateString('pt-BR')})
## o que está funcionando no nicho no Instagram (padrões com exemplos, @ e números)\n## capas que funcionam
## ganchos que mais seguram (modelos de frase pra copiar a estrutura, nunca o texto)
## duração e ritmo ideais
## temas quentes agora
## formatos pra testar
## o que evitar
## o que os dados do devputo dizem (se houver métricas)
## regras pro roteirista (lista curta e objetiva, ex.: "gancho com pergunta nos 2 primeiros segundos")
## 10 ideias de pauta (uma linha cada, adaptadas à persona)`;

const playbook = capas ? await perguntarClaudeComImagens(sistema, pedido, [capas]) : await perguntarClaude(sistema, pedido);
fs.mkdirSync(caminho('producao'), { recursive: true });
fs.writeFileSync(caminho('producao', 'playbook.md'), playbook.trim() + '\n');
fs.writeFileSync(caminho('producao', 'concorrencia-dados.json'), JSON.stringify({ em: new Date().toISOString(), instagram: instaTop, destaques: destaquesNicho, manuais }, null, 2));
console.log('✅ Playbook atualizado: producao/playbook.md');
