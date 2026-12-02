// Agente garimpeiro: acha ferramentas de IA pra dev que estão bombando no GitHub
// (MCP, skills, plugins, agentes, CLIs) e transforma em pauta com funil.
//
// Uso:  npm run garimpo            (2 pautas)
//       npm run garimpo -- 3       (3 pautas)
//
// Grátis: usa a busca pública do GitHub (com GITHUB_TOKEN no .env o limite fica maior, mas não precisa).
// Regra de ouro: tudo que o vídeo diz sobre a ferramenta sai do README. O devputo nunca diz que testou.
import fs from 'node:fs';
import { caminho, carregarEnv, lerConfig, lerJson, salvarJson } from './lib/util.mjs';
import { perguntarClaude, extrairJson, lerPlaybook, blocoRegras } from './lib/claude.mjs';
import { registrarPauta, atualizarVideo } from './lib/producao.mjs';
import { proximoPlanoB } from './lib/plano-b.mjs';

carregarEnv();
const config = lerConfig();
const quantidade = Number(process.argv[2]) || 2;
const cfg = config.garimpo ?? {};
const BUSCAS = cfg.buscas ?? ['mcp server', 'claude code', 'claude skills', 'ai coding agent', 'cursor rules', 'llm cli', 'ai agent framework'];
const DIAS = cfg.dias ?? 45;
const ARQ_VISTOS = caminho('producao', 'ferramentas-vistas.json');
const vistos = fs.existsSync(ARQ_VISTOS) ? lerJson(ARQ_VISTOS) : {};
// as puladas voltam a concorrer depois de 30 dias (as que viraram vídeo nunca voltam)
for (const [repo, quando] of Object.entries(vistos)) {
  if (String(quando).startsWith('pulado-') && Date.now() - new Date(String(quando).slice(7)).getTime() > 30 * 86_400_000) delete vistos[repo];
}

const cabecalho = { accept: 'application/vnd.github+json', 'user-agent': 'devputo-estudio', ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
async function gh(rota) {
  const r = await fetch(`https://api.github.com${rota}`, { headers: cabecalho });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}${r.status === 403 ? ' (limite da busca; tente daqui a 1 min)' : ''}`);
  return r.json();
}

// Repositório suspeito ou fora do nicho não vira vídeo.
const PROIBIDO = /crypto|token sale|airdrop|wallet drain|crack|keygen|bypass|jailbreak|scrap(e|ing) (instagram|linkedin|personal)|ddos|stealer|spam|follow ?bot|nsfw/i;

const desde = new Date(Date.now() - DIAS * 86_400_000).toISOString().slice(0, 10);
const candidatos = new Map();
console.log(`⛏️  Garimpando ferramentas de IA no GitHub (criadas desde ${desde})...`);
for (const busca of BUSCAS) {
  try {
    const q = encodeURIComponent(`${busca} created:>${desde} stars:>150 archived:false`);
    const r = await gh(`/search/repositories?q=${q}&sort=stars&order=desc&per_page=6`);
    for (const repo of r.items ?? []) {
      if (vistos[repo.full_name] || candidatos.has(repo.full_name)) continue;
      if (repo.fork || PROIBIDO.test(`${repo.full_name} ${repo.description ?? ''}`)) continue;
      candidatos.set(repo.full_name, repo);
    }
  } catch (erro) {
    console.warn(`   ⚠️  busca "${busca}": ${erro.message}`);
  }
}
const top = [...candidatos.values()].sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, 8);
if (!top.length) {
  console.log('   nada novo agora. Tente de novo mais tarde.');
  process.exit(0);
}

// README de cada um (só o começo: é onde fica o que promete e como instala).
const fichas = [];
for (const repo of top) {
  let readme = '';
  try {
    const j = await gh(`/repos/${repo.full_name}/readme`);
    readme = Buffer.from(j.content ?? '', 'base64').toString('utf8').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').slice(0, 3500);
  } catch { /* sem README: o Claude decide se descarta */ }
  fichas.push({
    repo: repo.full_name, url: repo.html_url, estrelas: repo.stargazers_count, linguagem: repo.language,
    descricao: repo.description, licenca: repo.license?.spdx_id ?? null, criado_em: repo.created_at?.slice(0, 10), topicos: repo.topics ?? [], readme,
  });
}

const sistema = fs.readFileSync(caminho('prompts', 'garimpeiro.md'), 'utf8');
const pedido = `${blocoRegras('pauta')}\nPLAYBOOK (o que funciona no nicho):\n${lerPlaybook().slice(0, 4000)}\n\nESCOLHA ${quantidade} das ferramentas abaixo e faça uma pauta pra cada.\n\nFERRAMENTAS:\n${JSON.stringify(fichas, null, 2)}`;
console.log(`🧠 Escolhendo ${quantidade} entre ${fichas.length} ferramentas...`);
const { pautas } = extrairJson(await perguntarClaude(sistema, pedido));

const carimbo = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
const ids = [];
for (const p of pautas ?? []) {
  const ficha = fichas.find((f) => f.repo === p.ferramenta?.repo);
  if (!ficha) continue; // nunca aceita repo que não veio da busca
  const id = `fer-${carimbo}-${p.id}`.slice(0, 80);
  const arquivo = `pautas/${id}.json`;
  // números e link sempre do GitHub, não do texto do Claude
  const ferramenta = { ...p.ferramenta, repo: ficha.repo, url: ficha.url, estrelas: ficha.estrelas, linguagem: ficha.linguagem, licenca: ficha.licenca, readme: ficha.readme.slice(0, 2500) };
  // a palavra do funil é o plano B da vez (OVO, TIJOLO...), não o nome da ferramenta
  const planoB = config.funil?.usar_planos_b === false ? null : proximoPlanoB();
  const funil = p.funil?.mensagem ? {
    palavra: planoB?.palavra ?? p.funil.palavra,
    profissao: planoB?.profissao ?? null,
    mensagem: `${p.funil.mensagem}`.includes(ficha.url) ? p.funil.mensagem : `${p.funil.mensagem}\n\n${ficha.url}`.trim(),
  } : null;
  salvarJson(caminho(arquivo), { ...p, id, ferramenta, funil, origem: 'ferramenta', readme_resumo: ficha.readme.slice(0, 1500), anotacoes_do_dev: '' });
  registrarPauta({ ...p, id, origem: 'ferramenta' }, arquivo);
  atualizarVideo(id, { ferramenta: ficha.repo, ...(funil ? { funil } : {}) });
  vistos[ficha.repo] = new Date().toISOString().slice(0, 10);
  ids.push(id);
  console.log(`   • ${p.titulo} (${ficha.repo}, ⭐ ${ficha.estrelas.toLocaleString('pt-BR')}) → ${arquivo}`);
}
// as que ficaram de fora também contam como vistas por 30 dias (não aparece a mesma toda hora)
for (const f of fichas) vistos[f.repo] ??= `pulado-${new Date().toISOString().slice(0, 10)}`;
salvarJson(ARQ_VISTOS, vistos);
console.log(`IDS:${ids.join(',')}`);
