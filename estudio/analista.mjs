// Agente analista: junta as métricas dos vídeos postados e descobre o que deu certo e o que não deu.
//
// Uso:  npm run analista            (coleta e, se tiver dados novos, reescreve os aprendizados)
//       npm run analista -- --forcar (reescreve os aprendizados mesmo sem dado novo)
//
// De onde vêm os números (tudo grátis):
//   - YouTube: API do YouTube com a YOUTUBE_API_KEY que você já tem.
//   - Instagram: API oficial (o mesmo token do postador): views, alcance, likes, comentários,
//     salvos e compartilhamentos de cada reel, desde que foi postado.
//   - TikTok: o yt-dlp lê os números públicos do link (se falhar, use os campos manuais do painel).
// O resultado fica em producao/aprendizados.md, que o roteirista e o inventor de pautas leem.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { caminho, carregarEnv, lerConfig, lerJson, salvarJson } from './lib/util.mjs';
import { lerEstado, salvarEstado } from './lib/producao.mjs';
import { perguntarClaude } from './lib/claude.mjs';
import { api, conexao, temToken } from './lib/instagram-api.mjs';

carregarEnv();
const config = lerConfig();
const forcar = process.argv.includes('--forcar');
const ARQ = caminho('producao', 'metricas.json');
const historico = fs.existsSync(ARQ) ? lerJson(ARQ) : {};

// ---------- coleta ----------
function idDoYoutube(url) {
  return url.match(/(?:shorts\/|v=|youtu\.be\/|embed\/)([\w-]{11})/)?.[1] ?? null;
}

async function numerosYoutube(urls) {
  const chave = process.env.YOUTUBE_API_KEY;
  const ids = urls.map(idDoYoutube).filter(Boolean);
  if (!chave || !ids.length) return {};
  const resp = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${ids.join(',')}&key=${chave}`);
  if (!resp.ok) throw new Error(`YouTube API respondeu ${resp.status}`);
  const dados = await resp.json();
  const porId = {};
  for (const item of dados.items ?? []) {
    const s = item.statistics ?? {};
    porId[item.id] = { views: Number(s.viewCount ?? 0), likes: Number(s.likeCount ?? 0), comentarios: Number(s.commentCount ?? 0) };
  }
  return porId;
}

// ---------- instagram pela API ----------
// O link do post tem o "código" (/reel/XXXX ou /p/XXXX); a API devolve o permalink de cada mídia,
// então casamos pelo código. Depois pede os insights de cada reel.
const codigoDoInsta = (url) => String(url ?? '').match(/instagram\.com\/(?:[\w.]+\/)?(?:reels?|p|tv)\/([\w-]+)/)?.[1] ?? null;

async function midiasDoInsta() {
  const { igId } = await conexao();
  const porCodigo = {};
  let depois = null;
  for (let pagina = 0; pagina < 4; pagina++) {
    const params = { fields: 'id,permalink,like_count,comments_count,timestamp', limit: '50' };
    if (depois) params.after = depois;
    const j = await api('GET', `/${igId}/media`, { params });
    for (const m of j.data ?? []) { const c = codigoDoInsta(m.permalink); if (c) porCodigo[c] = m; }
    depois = j.paging?.cursors?.after;
    if (!j.paging?.next) break;
  }
  return porCodigo;
}

async function insightsDoInsta(midia) {
  const valores = {};
  // "views" é a métrica atual; versões antigas da API chamavam de "plays"
  for (const metricas of ['views,reach,saved,shares', 'plays,reach,saved,shares', 'reach,saved,shares']) {
    try {
      const j = await api('GET', `/${midia.id}/insights`, { params: { metric: metricas } });
      for (const d of j.data ?? []) valores[d.name] = d.values?.[0]?.value ?? d.total_value?.value ?? null;
      break;
    } catch (erro) {
      if (!/metric|param/i.test(erro.message)) throw erro;
    }
  }
  // tempo médio assistido (retenção): o que mais ensina sobre gancho e ritmo
  try {
    const j = await api('GET', `/${midia.id}/insights`, { params: { metric: 'ig_reels_avg_watch_time' } });
    const ms = j.data?.[0]?.values?.[0]?.value ?? j.data?.[0]?.total_value?.value;
    if (ms != null) valores.tempo_medio_s = Math.round(ms / 100) / 10;
  } catch { /* métrica não disponível pra esse post */ }
  return {
    tempo_medio_s: valores.tempo_medio_s ?? null,
    views: valores.views ?? valores.plays ?? null,
    alcance: valores.reach ?? null,
    likes: midia.like_count ?? null,
    comentarios: midia.comments_count ?? null,
    salvos: valores.saved ?? null,
    compartilhamentos: valores.shares ?? null,
  };
}

let insta = null; // { codigo: midia }
if (temToken()) {
  try {
    insta = await midiasDoInsta();
  } catch (erro) {
    console.warn(`⚠️  instagram pela API: ${erro.message}`);
  }
}

function acharPython() {
  for (const cmd of [config.python, 'py', 'python', 'python3'].filter(Boolean)) {
    const r = spawnSync(cmd, ['--version'], { shell: process.platform === 'win32' });
    if (r.status === 0) return cmd;
  }
  return null;
}
const PY = acharPython();

function numerosYtDlp(url) {
  if (!PY) return null;
  const r = spawnSync(PY, ['-m', 'yt_dlp', '-J', '--skip-download', '--no-warnings', url], {
    encoding: 'utf8', shell: process.platform === 'win32', timeout: 60_000, maxBuffer: 50 * 1024 * 1024,
  });
  if (r.status !== 0) return null;
  try {
    const j = JSON.parse(r.stdout);
    if (j.view_count == null && j.like_count == null) return null;
    return { views: j.view_count ?? null, likes: j.like_count ?? null, comentarios: j.comment_count ?? null, compartilhamentos: j.repost_count ?? null };
  } catch {
    return null;
  }
}

const estado = lerEstado();
const postados = estado.videos.filter((v) => v.status === 'postado' || Object.values(v.postagens ?? {}).some((p) => p.link));
const agora = new Date().toISOString();
let novos = 0;

const linksYoutube = postados.map((v) => v.postagens?.youtube?.link).filter(Boolean);
let yt = {};
try {
  yt = await numerosYoutube(linksYoutube);
} catch (erro) {
  console.warn(`⚠️  ${erro.message}`);
}

for (const v of postados) {
  const plats = new Set([...Object.keys(v.postagens ?? {}), ...Object.keys(v.metricas_manual ?? {})]);
  for (const plat of plats) {
    const p = v.postagens?.[plat] ?? {};
    let n = null;
    if (p.link) {
      if (plat === 'youtube') n = yt[idDoYoutube(p.link)] ?? null;
      else if (plat === 'instagram' && insta) {
        const midia = insta[codigoDoInsta(p.link)];
        if (midia) {
          try { n = await insightsDoInsta(midia); } catch (erro) { console.warn(`⚠️  insights de "${v.titulo}": ${erro.message}`); }
        }
      } else n = numerosYtDlp(p.link);
      if (!n) console.log(`   · ${plat} de "${v.titulo}": não consegui ler os números${plat === 'instagram' ? (insta ? ' (não achei esse link entre os posts da conta)' : ' (sem token do instagram; anote as views no painel)') : ''}`);
    }
    const manual = v.metricas_manual?.[plat];
    if (!n && manual != null) n = { views: manual, manual: true };
    if (!n) continue;
    historico[v.id] ??= {};
    historico[v.id][plat] ??= [];
    historico[v.id][plat].push({ em: agora, ...n });
    if (historico[v.id][plat].length > 30) historico[v.id][plat].splice(0, historico[v.id][plat].length - 30);
    novos++;
  }
  // resumo no próprio vídeo (o painel e a análise da concorrência usam)
  const ultimo = (plat) => historico[v.id]?.[plat]?.at(-1);
  const resumo = {};
  for (const plat of Object.keys(historico[v.id] ?? {})) resumo[plat] = ultimo(plat)?.views ?? null;
  if (Object.keys(resumo).length) {
    const vv = estado.videos.find((x) => x.id === v.id);
    vv.metricas = { ...resumo, total: Object.values(resumo).reduce((s, x) => s + (x ?? 0), 0), em: agora };
  }
}
salvarJson(ARQ, historico);
salvarEstado(estado);
console.log(`📊 ${novos} leituras novas de métricas`);

// ---------- análise ----------
const comNumeros = estado.videos.filter((v) => v.metricas?.total);
if (comNumeros.length < 3) {
  console.log(`   ainda são ${comNumeros.length} vídeo(s) com números. A análise começa a partir de 3.`);
  process.exit(0);
}
if (!novos && !forcar) process.exit(0);

function duracao(id) {
  const arq = caminho('public', 'render', id, 'tempos.json');
  if (!fs.existsSync(arq)) return null;
  return Math.round(lerJson(arq).reduce((s, f) => s + (f.duracao ?? 0), 0));
}
function roteiroDe(id) {
  const arq = caminho('roteiros', `${id}.json`);
  return fs.existsSync(arq) ? lerJson(arq) : {};
}
const horasDesde = (iso) => (iso ? Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000) : null);
// "2026-11-22T08:00" (agenda) ou ISO (postado_em) -> data/hora local de Brasília
function quando(v) {
  const s = v.postagens?.instagram?.em ?? v.postado_em ?? v.agendado_para;
  if (!s) return {};
  const d = /Z|[+-]\d\d:\d\d$/.test(s) ? new Date(new Date(s).getTime() - 3 * 3_600_000) : new Date(`${s}Z`);
  return { dia: d.toISOString().slice(0, 10), hora: d.toISOString().slice(11, 16), dia_semana: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getUTCDay()] };
}
const postsPorDia = {};
for (const v of comNumeros) { const q = quando(v); if (q.dia) postsPorDia[q.dia] = (postsPorDia[q.dia] ?? 0) + 1; }

// Quando os seguidores do Instagram estão online (por hora). A Meta só libera com 100+ seguidores.
let seguidoresOnline = null;
if (temToken()) {
  try {
    const { igId } = await conexao();
    const j = await api('GET', `/${igId}/insights`, { params: { metric: 'online_followers', period: 'lifetime' } });
    const porHora = j.data?.[0]?.values?.at(-1)?.value;
    if (porHora && Object.keys(porHora).length) {
      // a Meta entrega no horário do Pacífico (UTC-8): +5 h = Brasília
      seguidoresOnline = Object.fromEntries(Object.entries(porHora).map(([h, n]) => [`${String((Number(h) + 5) % 24).padStart(2, '0')}h`, n]));
    }
  } catch (erro) {
    console.log(`   · seguidores online por hora: indisponível (${erro.message.slice(0, 80)})`);
  }
}

const linhas = comNumeros.map((v) => {
  const r = roteiroDe(v.id);
  const falas = r.falas ?? [];
  const pixel = falas.filter((f) => f.cena?.tipo === 'pixel').map((f) => f.cena.modelo);
  return {
    titulo: v.titulo,
    origem: v.origem,
    tendencia: v.tendencia ?? null,
    tipo_historia: v.tipo_historia ?? r.tipo_historia ?? null,
    gancho: r.gancho ?? falas[0]?.texto ?? null,
    ultima_fala: falas.at(-1)?.texto ?? null,
    capa: v.capa_texto ?? null,
    duracao_s: duracao(v.id),
    n_falas: falas.length,
    cenas_pixel: pixel,
    nota_do_critico: v.critica?.nota ?? null,
    teste_de_duracao: v.duracao_alvo ?? null,
    estilo_edicao: v.formato === 'esquete' ? 'esquete 3D' : (v.estilo_edicao ?? (v.origem === 'importado' ? 'importado' : 'classico (antigo)')),
    direcao_de_arte: v.direcao ?? null,
    esquete: v.formato === 'esquete' || v.estilo_edicao === 'esquete 3D' ? {
      cenario: r.cenario ?? null, obra: r.obra ?? null, referencia: r.referencia ?? null,
      etiquetas: falas.map((f) => f.etiqueta).filter(Boolean), numeros: falas.map((f) => f.numero).filter(Boolean),
      punchline: falas.at(-1)?.texto ?? r.resumo ?? null, problemas_do_critico: v.critica?.problemas ?? null,
    } : null,
    postado_em: v.postado_em ?? v.agendado_para ?? null,
    hora_postagem: quando(v).hora ?? null,
    dia_semana: quando(v).dia_semana ?? null,
    posts_no_mesmo_dia: postsPorDia[quando(v).dia] ?? null,
    horas_no_ar: horasDesde(v.postado_em ?? v.agendado_para),
    views: Object.fromEntries(Object.entries(historico[v.id] ?? {}).map(([p, l]) => [p, l.at(-1)])),
  };
});

const sistema = fs.readFileSync(caminho('prompts', 'analista.md'), 'utf8');
console.log('🧠 Analisando o que funcionou...');
try {
  const extras = [
    `HORÁRIOS USADOS HOJE NA AGENDA: ${(config.postagem?.horarios ?? []).join(', ')} (meta ${config.meta_diaria ?? '?'} por dia)`,
    seguidoresOnline ? `SEGUIDORES DO INSTAGRAM ONLINE POR HORA (Brasília): ${JSON.stringify(seguidoresOnline)}` : 'SEGUIDORES ONLINE POR HORA: indisponível (a Meta só libera com 100+ seguidores)',
  ].join('\n');
  const texto = await perguntarClaude(sistema, `${extras}\n\nDADOS DOS VÍDEOS DO DEVPUTO (${linhas.length}):\n\`\`\`json\n${JSON.stringify(linhas, null, 2)}\n\`\`\``);
  let limpo = texto.replace(/^```(?:markdown|md)?\s*/i, '').replace(/```\s*$/, '').trim();
  // as regras em JSON (no fim) viram producao/regras.json, que os agentes aplicam de verdade
  const bloco = limpo.match(/## regras[^\n]*\n[\s\S]*?```json\s*([\s\S]*?)```/i) ?? limpo.match(/```json\s*([\s\S]*?)```\s*$/i);
  if (bloco) {
    try {
      const regras = JSON.parse(bloco[1]);
      salvarJson(caminho('producao', 'regras.json'), { ...regras, atualizado_em: new Date().toISOString(), videos: linhas.length, seguidores_online: seguidoresOnline });
      console.log(`📏 Regras atualizadas: priorizar ${regras.priorizar?.length ?? 0}, evitar ${regras.evitar?.length ?? 0}, horários sugeridos ${(regras.horarios_sugeridos ?? []).join(' ')}`);
    } catch (erro) {
      console.warn(`⚠️  não consegui ler as regras em JSON (${erro.message}); os aprendizados em texto continuam valendo`);
    }
    limpo = limpo.replace(bloco[0], '').trim();
  }
  fs.writeFileSync(caminho('producao', 'aprendizados.md'), `<!-- atualizado em ${new Date().toLocaleString('pt-BR')} com ${linhas.length} vídeos -->\n${limpo}\n`);
  console.log('✅ Aprendizados salvos em producao/aprendizados.md');
} catch (erro) {
  console.error(`❌ ${erro.message}`);
  process.exit(1);
}
