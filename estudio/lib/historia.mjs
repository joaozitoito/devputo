// Roteirista v2: primeiro a HISTÓRIA (esqueleto com causa e consequência), depois as falas.
//
// Por que existe: o roteirista escrevia falas soltas, uma não respondia a outra e a história
// não fechava. Agora:
//   1. esqueleto  — premissa, objetivo, obstáculo e uma corrente de beats ligados por
//                   "então" / "mas" (nunca "e aí"), virada e callback planejados antes;
//   2. referências — as esquetes boas (esquetes/*.json feitas à mão a partir das referências
//                   anotadas em esquetes/REFERENCIAS.md + referencias/aprovadas/*.json, que são
//                   os NOSSOS vídeos que foram bem) entram como exemplo de estrutura;
//   3. aprender   — toda vez que roda, os vídeos acima da mediana de views viram referência.
import fs from 'node:fs';
import path from 'node:path';
import { caminho, lerJson, salvarJson } from './util.mjs';
import { perguntarClaude, extrairJson } from './claude.mjs';
import { lerEstado } from './producao.mjs';

const PASTA_APROVADAS = caminho('referencias', 'aprovadas');
const PASTA_EXTERNAS = caminho('referencias', 'externas');

const palavrasDe = (s) => new Set(String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 3));

// ---------- aprender com os nossos vídeos que foram bem ----------
export function aprenderComOsMelhores({ max = 8 } = {}) {
  const arqMet = caminho('producao', 'metricas.json');
  if (!fs.existsSync(arqMet)) return [];
  const hist = lerJson(arqMet);
  const vids = lerEstado().videos
    .filter((v) => v.formato === 'esquete' || v.estilo_edicao === 'esquete 3D')
    .map((v) => ({ v, views: Number(hist[v.id]?.instagram?.at(-1)?.views ?? 0) }))
    .filter((x) => x.views > 0 && fs.existsSync(caminho('roteiros', `${x.v.id}.json`)));
  if (vids.length < 3) return [];
  const ordenadas = [...vids].sort((a, b) => b.views - a.views);
  const mediana = ordenadas[Math.floor(ordenadas.length / 2)].views;
  fs.mkdirSync(PASTA_APROVADAS, { recursive: true });
  const novas = [];
  for (const { v, views } of ordenadas.filter((x) => x.views > mediana).slice(0, max)) {
    const destino = path.join(PASTA_APROVADAS, `${v.id}.json`);
    if (fs.existsSync(destino)) continue;
    const r = lerJson(caminho('roteiros', `${v.id}.json`));
    salvarJson(destino, { titulo: r.titulo ?? v.titulo, views, por_que: `passou da mediana do perfil (${views} views vs ${mediana})`, falas: r.falas?.map((f) => ({ quem: f.quem, texto: f.texto })) ?? [] });
    novas.push(v.titulo);
  }
  return novas;
}

// ---------- referências: as feitas à mão + as aprovadas + transcrições externas ----------
function carregarReferencias() {
  const refs = [];
  const add = (arq, origem) => {
    try {
      const r = lerJson(arq);
      if (!Array.isArray(r.falas) || r.falas.length < 6) return;
      refs.push({ origem, titulo: r.titulo ?? path.basename(arq, '.json'), falas: r.falas.map((f) => `${f.quem}: ${f.texto}`), palavras: palavrasDe(`${r.titulo} ${r.falas.map((f) => f.texto).join(' ')}`) });
    } catch { /* arquivo quebrado: ignora */ }
  };
  for (const pasta of [[caminho('esquetes'), 'feita à mão a partir de referência viral'], [PASTA_APROVADAS, 'nossa, foi bem nas métricas']]) {
    if (fs.existsSync(pasta[0])) for (const f of fs.readdirSync(pasta[0]).filter((x) => x.endsWith('.json'))) add(path.join(pasta[0], f), pasta[1]);
  }
  // transcrições coladas pelo dono (referencias/externas/*.txt): uma fala por linha, "quem: texto"
  if (fs.existsSync(PASTA_EXTERNAS)) {
    for (const f of fs.readdirSync(PASTA_EXTERNAS).filter((x) => x.endsWith('.txt'))) {
      const linhas = fs.readFileSync(path.join(PASTA_EXTERNAS, f), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (linhas.length >= 6) refs.push({ origem: 'transcrição de vídeo viral (só a estrutura, nunca o texto)', titulo: f.replace(/\.txt$/, ''), falas: linhas.slice(0, 30), palavras: palavrasDe(linhas.join(' ')) });
    }
  }
  return refs;
}

// as 2 referências mais parecidas com o tema (ou as 2 primeiras, variando)
export function referenciasPara(tema, n = 2) {
  const refs = carregarReferencias();
  if (!refs.length) return '';
  const alvo = palavrasDe(tema);
  const nota = (r) => [...alvo].filter((w) => r.palavras.has(w)).length + Math.random() * 0.5;
  const escolhidas = [...refs].sort((a, b) => nota(b) - nota(a)).slice(0, n);
  const estruturas = fs.existsSync(caminho('esquetes', 'REFERENCIAS.md')) ? fs.readFileSync(caminho('esquetes', 'REFERENCIAS.md'), 'utf8').slice(0, 3500) : '';
  return [
    'REFERÊNCIAS DE ESTRUTURA (estude COMO a história anda: cada fala responde a anterior, a tensão sobe, a virada muda o sentido, o final fecha o começo. NUNCA copie frases):',
    ...escolhidas.map((r) => `--- "${r.titulo}" (${r.origem})\n${r.falas.join('\n')}`),
    estruturas ? `--- estruturas anotadas de vídeos virais:\n${estruturas}` : '',
  ].filter(Boolean).join('\n\n');
}

// ---------- 1. esqueleto ----------
const SISTEMA_ESQUELETO = `Você é um roteirista de esquete curta (25 a 45 s) de humor de dev, em português do Brasil.
Antes de qualquer fala, você monta a HISTÓRIA. Responda só com JSON:
{
  "premissa": "uma frase: quem quer o quê e o que atrapalha",
  "protagonista": "quem", "quer": "o objetivo concreto", "obstaculo": "o que impede",
  "beats": [
    {"n": 1, "funcao": "situacao|promessa|pingpong|escalada|prova|virada|callback|chamada", "acontece": "o que acontece, concreto", "liga": "então|mas|porque (como esse beat nasce do anterior)", "quem_fala": ["dev","codex"]}
  ],
  "virada": "a revelação que muda o sentido do que veio antes",
  "callback": "qual elemento do começo volta no final, e com que sentido novo",
  "piada_central": "o mecanismo do humor em uma frase"
}
Regras:
- 6 a 9 beats. O 1º é a situação já no meio do problema, mostrando o momento mais forte. O 2º é a promessa (o que quem assiste ganha se ficar até o fim). Tenha um beat de prova (algo visível que mostra que é real). Os últimos são virada, callback e a chamada.
- Um personagem faz as perguntas curtas que o público faria ("por quê?", "quanto?"); cada resposta abre a próxima dúvida.
- CADA beat nasce do anterior: ligue com "então" (consequência) ou "mas" (complicação). Se a ligação seria "e aí" ou "depois", o beat está solto: troque.
- Um objetivo só, do começo ao fim. Nada de tema novo no meio.
- Tudo concreto e visível (um arquivo, um número, uma tela), nada abstrato.
- A virada tem que estar plantada antes (alguém ou algo citado no começo).`;

export async function escreverEsqueleto({ tema, contexto = '', elenco = 'dev (o dev puto), codex (robozinho azul, apressado), claude (polvinho laranja, pergunta antes), chefe, cliente, colega' }) {
  const pedido = [
    `ELENCO DISPONÍVEL: ${elenco}`,
    referenciasPara(tema),
    contexto,
    `TEMA: ${tema || 'escolha uma situação de dev reconhecível'}`,
    'Monte o esqueleto.',
  ].filter(Boolean).join('\n\n');
  const e = extrairJson(await perguntarClaude(SISTEMA_ESQUELETO, pedido));
  if (!Array.isArray(e?.beats) || e.beats.length < 5) throw new Error('o esqueleto veio sem beats suficientes');
  return e;
}

export function esqueletoEmTexto(e) {
  return [
    'ESQUELETO APROVADO (siga beat por beat; cada beat vira 1 a 3 falas; não invente beat novo):',
    `premissa: ${e.premissa}`,
    `quer: ${e.quer} · obstáculo: ${e.obstaculo}`,
    ...e.beats.map((b) => `${b.n}. [${b.funcao}] (${b.liga ?? '-'}) ${b.acontece}${b.quem_fala ? ` — ${[].concat(b.quem_fala).join(', ')}` : ''}`),
    `virada: ${e.virada}`,
    `callback: ${e.callback}`,
    `piada central: ${e.piada_central}`,
  ].join('\n');
}

// ---------- 3. revisor de coerência e concordância ----------
const SISTEMA_REVISOR = `Você revisa roteiro de esquete em português do Brasil. Recebe o esqueleto e as falas em JSON.
Corrija SÓ o necessário e devolva o MESMO JSON (mesmos campos, mesma quantidade de falas, no máximo ±2):
1. Coerência: cada fala responde, contradiz ou piora a anterior. Se uma fala não tem ligação com a de cima, reescreva pra ter.
2. Lógica: nada acontece sem causa. Se um personagem sabe algo que ninguém disse, conserte.
3. Concordância: verbal e nominal certas ("os arquivos subiram", "a senha vazou"), pronome certo pra quem fala, sem frase cortada pela metade.
4. Fala de gente: português falado, curto, sem "realizei", "basicamente", "em resumo".
5. O final retoma o começo (callback) e a chamada diz a palavra, onde comentar e o que chega no direct.
Não mude campos técnicos (quem, camera, emoji, inserto, etiqueta, evento, pose). Responda só com o JSON.`;

export async function revisarCoerencia(roteiro, esqueleto) {
  const pedido = `${esqueletoEmTexto(esqueleto)}\n\nROTEIRO:\n${JSON.stringify(roteiro)}`;
  const r = extrairJson(await perguntarClaude(SISTEMA_REVISOR, pedido));
  if (!Array.isArray(r?.falas) || Math.abs(r.falas.length - roteiro.falas.length) > 2) return roteiro;
  return { ...roteiro, ...r };
}
