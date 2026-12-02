// Agente crítico: "assiste" o vídeo pronto antes de você e dá nota.
// Olha 12 frames espalhados pelo vídeo + 6 frames dos 3 primeiros segundos (o gancho),
// lê o roteiro com o tempo de cada fala e avalia com uma régua fixa.
//
// Uso:  node estudio/critico.mjs <id>
// O painel roda sozinho em todo vídeo que chega em "pra aprovar".
import fs from 'node:fs';
import { caminho, lerJson, lerConfig, rodarFfmpeg, rodarFfprobe } from './lib/util.mjs';
import { perguntarClaudeComImagens, extrairJson, lerPlaybook, blocoRegras } from './lib/claude.mjs';
import { acharVideo, atualizarVideo } from './lib/producao.mjs';

const id = process.argv[2];
const v = acharVideo(id);
if (!v?.arquivo || !fs.existsSync(caminho(v.arquivo))) {
  console.error('❌ esse vídeo ainda não tem mp4 pronto');
  process.exit(1);
}
const config = lerConfig();
const pasta = caminho('public', 'render', id, 'critico');
fs.mkdirSync(pasta, { recursive: true });

const roteiro = lerJson(caminho('roteiros', `${id}.json`));
const tempos = fs.existsSync(caminho('public', 'render', id, 'tempos.json')) ? lerJson(caminho('public', 'render', id, 'tempos.json')) : [];
const duracao = tempos.reduce((s, t) => s + (t.duracao ?? 0), 0) + roteiro.falas.reduce((s, f) => s + (f.pausa_antes ?? 0), 0)
  || Number.parseFloat(rodarFfprobe(['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', caminho(v.arquivo)]).stdout) || 40;

// Frames: uma folha com 12 momentos do vídeo e uma tira com o gancho.
console.log('👀 Assistindo o vídeo...');
const folha = `${pasta}/folha.jpg`;
const gancho = `${pasta}/gancho.jpg`;
const passo = Math.max(duracao / 12, 0.5);
const r1 = rodarFfmpeg(['-v', 'error', '-y', '-i', caminho(v.arquivo), '-vf', `fps=1/${passo.toFixed(2)},scale=300:-1,tile=6x2`, '-frames:v', '1', '-q:v', '4', folha]);
const r2 = rodarFfmpeg(['-v', 'error', '-y', '-t', '3', '-i', caminho(v.arquivo), '-vf', 'fps=2,scale=300:-1,tile=6x1', '-frames:v', '1', '-q:v', '4', gancho]);
const imagens = [gancho, folha].filter((f) => fs.existsSync(f));
if (!imagens.length) {
  console.error(`❌ não consegui tirar os frames do vídeo: ${(r1.stderr || r2.stderr || '').slice(0, 200)}`);
  process.exit(1);
}

let t = 0;
const falas = roteiro.falas.map((f, i) => {
  t += f.pausa_antes ?? 0;
  const ini = t;
  t += tempos[i]?.duracao ?? 0;
  const cena = f.cena ?? {};
  return `${i + 1}. [${ini.toFixed(1)}s–${t.toFixed(1)}s | ${f.emocao ?? '?'} | cena: ${cena.tipo ?? 'texto'}${cena.modelo ? `/${cena.modelo}` : ''}${cena.arquivo ? ` ${cena.arquivo}` : ''}] ${f.texto}`;
}).join('\n');

const sistema = fs.readFileSync(caminho('prompts', 'critico.md'), 'utf8');
// O que está bombando AGORA nos perfis do nicho no Instagram (a análise de concorrência guarda isso).
function referenciaInstagram() {
  try {
    const d = lerJson(caminho('producao', 'concorrencia-dados.json'));
    const top = (d.instagram ?? []).filter((p) => p.perfil?.startsWith('@')).slice(0, 8);
    if (!top.length) return '';
    return `\nREFERÊNCIA: OS POSTS QUE MAIS BOMBARAM NOS PERFIS DO NICHO NO INSTAGRAM (compare: esse vídeo competiria com eles no feed?):\n${top
      .map((p) => `- ${p.perfil} · ${p.likes ?? '?'} likes (${p.vezes_a_media}x a média do perfil): ${String(p.legenda ?? '').replace(/\s+/g, ' ').slice(0, 160)}`).join('\n')}`;
  } catch { return ''; }
}
const formatoEsquete = roteiro.formato === 'esquete'
  ? `FORMATO: ESQUETE 3D (animação low-poly: o dev, o Codex robozinho azul e o Claude polvinho laranja; cenário ${roteiro.cenario}, obra "${roteiro.obra}"). Aqui NÃO tem Minecraft nem cartões: a legenda é a fala inteira, colorida por personagem. Julgue a comédia (timing, contraste Codex x Claude, punchline), se as câmeras mostram o que importa e se dá pra entender sem som.\n`
  : roteiro.formato === 'importado'
    ? `FORMATO: VÍDEO IMPORTADO (feito fora da esteira, sem roteiro nosso). Julgue o vídeo como ele é: gancho, ritmo, se dá pra entender sem som, punchline e se combina com o perfil. Em "problemas", diga o que mudar na edição.\n${roteiro.descricao ? `O DONO DESCREVEU: ${roteiro.descricao}\n` : ''}O QUE ACONTECE: ${roteiro.resumo ?? ''}\n`
    : '';
const pedido = `${formatoEsquete}VÍDEO: "${v.titulo}" (${v.origem ?? '?'}${v.tendencia ? `, tendência ${v.tendencia}` : ''}${v.ferramenta ? `, ferramenta ${v.ferramenta}` : ''}), ${duracao.toFixed(0)} s.
IMAGEM 1 (${imagens.length === 2 ? 'gancho' : 'vídeo'}): ${imagens.length === 2 ? 'os 3 primeiros segundos, um frame a cada 0,5 s, da esquerda pra direita.' : '12 momentos do vídeo.'}
${imagens.length === 2 ? 'IMAGEM 2: 12 momentos espalhados pelo vídeo inteiro, em ordem (linha de cima, depois a de baixo).' : ''}

ROTEIRO COM TEMPO:
${falas}

CHECAGEM DO LOOP (última fala + gancho): ${roteiro.checagem_loop ?? '(não informada)'}
LEGENDA DO POST: ${roteiro.legenda_post ?? v.legenda_post ?? ''}
${v.funil?.palavra ? `FUNIL: comenta "${v.funil.palavra}"` : ''}

${blocoRegras('critico')}
O QUE ESTÁ FUNCIONANDO NO PERFIL (use pra calibrar a nota):
${lerPlaybook().slice(-3000)}
${referenciaInstagram()}`;

try {
  const r = extrairJson(await perguntarClaudeComImagens(sistema, pedido, imagens));
  const nota = Math.max(0, Math.min(10, Number(r.nota) || 0));
  atualizarVideo(id, {
    critica: { nota, notas: r.notas ?? {}, resumo: r.resumo ?? '', problemas: (r.problemas ?? []).slice(0, 6), veredito: r.veredito ?? 'revisar', em: new Date().toISOString() },
  });
  console.log(`🎬 Nota ${nota}/10 · ${r.veredito}: ${r.resumo}`);
  for (const p of r.problemas ?? []) console.log(`   - ${p}`);
  if (nota < (config.critico?.nota_minima ?? 7)) console.log('   (abaixo da nota mínima: não é aprovado sozinho)');
} catch (erro) {
  console.error(`❌ crítico: ${erro.message}`);
  process.exit(1);
}
