// Caçador de clipes: acha o que está em alta na Twitch e no YouTube.
//
// Uso:  npm run clipes
//
// Fontes (grátis):
//   - Twitch: TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET no .env (crie um app em dev.twitch.tv/console).
//     Pega os clipes mais vistos das últimas horas dos jogos em "clipes.jogos_twitch".
//   - YouTube: YOUTUBE_API_KEY. Vídeos mais vistos das últimas horas pras buscas em "clipes.buscas_youtube"
//     e os vídeos em alta de jogos no Brasil.
//   - X/Twitter e qualquer outro link: cole no painel (aba clipes).
// Resultado: producao/clipes.json, que aparece na aba clipes do painel.
import fs from 'node:fs';
import { caminho, carregarEnv, lerConfig, lerJson, salvarJson } from './lib/util.mjs';

carregarEnv();
const cfg = lerConfig().clipes ?? {};
const horas = cfg.horas ?? 48;
const desde = new Date(Date.now() - horas * 36e5).toISOString();
const achados = [];

async function twitch() {
  const id = process.env.TWITCH_CLIENT_ID;
  const segredo = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !segredo) return console.warn('⚠️  Sem TWITCH_CLIENT_ID/TWITCH_CLIENT_SECRET no .env: pulando a Twitch.');
  const token = await (await fetch(`https://id.twitch.tv/oauth2/token?client_id=${id}&client_secret=${segredo}&grant_type=client_credentials`, { method: 'POST' })).json();
  if (!token.access_token) return console.warn(`⚠️  Twitch recusou o login: ${JSON.stringify(token).slice(0, 200)}`);
  const cab = { 'Client-Id': id, Authorization: `Bearer ${token.access_token}` };
  for (const nome of cfg.jogos_twitch ?? []) {
    const jogo = (await (await fetch(`https://api.twitch.tv/helix/games?name=${encodeURIComponent(nome)}`, { headers: cab })).json()).data?.[0];
    if (!jogo) { console.warn(`⚠️  Jogo não achado na Twitch: ${nome}`); continue; }
    const r = await (await fetch(`https://api.twitch.tv/helix/clips?game_id=${jogo.id}&started_at=${desde}&first=30`, { headers: cab })).json();
    const clipes = (r.data ?? []).filter((c) => !cfg.idioma || c.language === cfg.idioma || c.language === 'other');
    for (const c of clipes) {
      achados.push({ url: c.url, titulo: c.title, canal: c.broadcaster_name, views: c.view_count, duracao_s: Math.round(c.duration), fonte: `twitch · ${nome}`, em: c.created_at });
    }
    console.log(`   🟣 twitch "${nome}": ${clipes.length} clipes`);
  }
}

async function youtube() {
  const chave = process.env.YOUTUBE_API_KEY;
  if (!chave) return console.warn('⚠️  Sem YOUTUBE_API_KEY no .env: pulando o YouTube.');
  const yt = async (recurso, params) => {
    const url = new URL(`https://www.googleapis.com/youtube/v3/${recurso}`);
    for (const [k, v] of Object.entries({ ...params, key: chave })) url.searchParams.set(k, v);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`YouTube ${recurso}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };
  const ids = new Map();
  for (const termo of cfg.buscas_youtube ?? []) {
    const r = await yt('search', { part: 'id', q: termo, type: 'video', order: 'viewCount', publishedAfter: desde, maxResults: 15, regionCode: 'BR' });
    for (const i of r.items ?? []) ids.set(i.id.videoId, `youtube · "${termo}"`);
    console.log(`   🔴 youtube "${termo}": ${r.items?.length ?? 0} vídeos`);
  }
  if (cfg.em_alta_jogos_br !== false) {
    const r = await yt('videos', { part: 'id', chart: 'mostPopular', regionCode: 'BR', videoCategoryId: '20', maxResults: 15 });
    for (const i of r.items ?? []) if (!ids.has(i.id)) ids.set(i.id, 'youtube · em alta (jogos BR)');
  }
  const lista = [...ids.keys()];
  for (let i = 0; i < lista.length; i += 50) {
    const r = await yt('videos', { part: 'snippet,statistics,contentDetails', id: lista.slice(i, i + 50).join(',') });
    for (const v of r.items ?? []) {
      const m = v.contentDetails.duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) ?? [];
      achados.push({ url: `https://www.youtube.com/watch?v=${v.id}`, titulo: v.snippet.title, canal: v.snippet.channelTitle, views: Number(v.statistics.viewCount ?? 0), duracao_s: (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0)), fonte: ids.get(v.id), em: v.snippet.publishedAt });
    }
  }
}

console.log(`🎯 Caçando clipes das últimas ${horas} h...`);
try { await twitch(); } catch (e) { console.warn(`⚠️  Twitch: ${e.message}`); }
try { await youtube(); } catch (e) { console.warn(`⚠️  YouTube: ${e.message}`); }

// Junta com os que já estavam (mantém os que você colou e os já usados).
const arq = caminho('producao', 'clipes.json');
const antigos = fs.existsSync(arq) ? lerJson(arq) : [];
const mapa = new Map(antigos.map((c) => [c.url, c]));
for (const c of achados) mapa.set(c.url, { ...mapa.get(c.url), ...c });
const limite = Date.now() - 7 * 864e5;
const final = [...mapa.values()]
  .filter((c) => c.manual || c.usado || new Date(c.em ?? Date.now()).getTime() > limite)
  .sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
salvarJson(arq, final);
console.log(`✅ ${achados.length} clipe(s) encontrados. Veja na aba clipes do painel.`);
