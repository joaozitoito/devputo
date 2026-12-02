// Monta o vídeo: confere imagens e gravações → narra → renderiza no Remotion.
//
// Uso:  npm run video -- <id>
//       npm run video -- <id> --forcar       (renderiza mesmo faltando coisa, com aviso na tela)
//       npm run video -- <id> --sem-render   (prepara e abre no "npm run studio")
//
// Se faltar imagem ou gravação, o vídeo vai pra "esperando você" no painel e as imagens
// entram na fila pra você gerar no app do Gemini.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { caminho, carregarEnv, lerConfig, lerJson, salvarJson, acharExpressao, rodarFfprobe } from './lib/util.mjs';
import { atualizarVideo, pedirImagem, acharVideo, lerEstado } from './lib/producao.mjs';
import { gerarExpressao } from './imagens.mjs';
import { perguntarClaude, extrairJson, lerRegras } from './lib/claude.mjs';

carregarEnv();
const config = lerConfig();
const id = process.argv[2];
const forcar = process.argv.includes('--forcar');
const semRender = process.argv.includes('--sem-render');
if (!id) {
  console.error('Uso: npm run video -- <id do roteiro>');
  process.exit(1);
}
const arquivoRoteiro = caminho('roteiros', `${id}.json`);
if (!fs.existsSync(arquivoRoteiro)) {
  console.error(`Não achei roteiros/${id}.json`);
  process.exit(1);
}
const roteiro = lerJson(arquivoRoteiro);
// Esquete 3D (dev x Codex x Claude) tem montagem própria.
if (roteiro.formato === 'esquete') {
  const r = spawnSync(process.execPath, [caminho('estudio', 'esquete-video.mjs'), id, ...(semRender ? ['--sem-render'] : [])], { stdio: 'inherit', cwd: caminho() });
  process.exit(r.status ?? 1);
}

// Funil (comenta a palavra que eu mando na DM): vem da pauta; o que você editar no painel vale mais.
const pautaDoVideo = roteiro.pauta && fs.existsSync(caminho('pautas', roteiro.pauta)) ? lerJson(caminho('pautas', roteiro.pauta)) : {};
const funilAtual = acharVideo(id)?.funil;
const funil = funilAtual?.palavra ? funilAtual : (pautaDoVideo.funil?.palavra ? { palavra: pautaDoVideo.funil.palavra, mensagem: pautaDoVideo.funil.mensagem ?? '' } : null);
if (funil && !funilAtual) atualizarVideo(id, { funil });
if (!acharVideo(id)) atualizarVideo(id, { status: 'roteiro', titulo: roteiro.titulo, origem: 'manual' });

function falhar(mensagem) {
  atualizarVideo(id, { status: 'erro', erro: mensagem });
  console.error(`❌ ${mensagem}`);
  process.exit(1);
}

// 1. Expressões. Por padrão o estúdio NÃO gera imagem nova: se o roteiro pedir uma expressão que não existe,
// troca pela expressão da emoção da fala (as situações são mostradas com as cenas "pixel").
// Pra voltar a gerar/pedir imagens novas: "expressoes_novas": true no estudio.config.json.
const POR_EMOCAO = { puto: 'puto', surtando: 'surtando', cansado: 'cansado', aliviado: 'prantos', desconfiado: 'desconfiado', normal: 'soisso' };
const imagensFaltando = [];
let anterior = null;
for (const fala of roteiro.falas) {
  const cena = fala.cena ?? { tipo: 'texto' };
  if (cena.tipo !== 'expressao') { anterior = null; continue; }
  if (!acharExpressao(cena.arquivo) && !config.expressoes_novas) {
    const existentes = Object.values(POR_EMOCAO).filter((n) => acharExpressao(n));
    let troca = POR_EMOCAO[fala.emocao] ?? 'puto';
    if (!acharExpressao(troca) || troca === anterior) troca = existentes.find((n) => n !== anterior) ?? existentes[0];
    if (troca) {
      console.log(`   🔁 expressão "${cena.arquivo}" não existe: usando "${troca}"`);
      cena.arquivo = troca;
      delete cena.descricao;
    }
  }
  anterior = cena.arquivo;
  if (acharExpressao(cena.arquivo)) continue;
  if (cena.descricao && process.env.GEMINI_API_KEY) {
    try {
      await gerarExpressao(cena.arquivo, cena.descricao);
      continue;
    } catch (erro) {
      console.warn(`⚠️  A API do Gemini não gerou "${cena.arquivo}": ${erro.message}`);
    }
  }
  if (!imagensFaltando.includes(cena.arquivo)) {
    imagensFaltando.push(cena.arquivo);
    pedirImagem(cena.arquivo, cena.descricao ?? `New scene: the character as "${cena.arquivo}".`, id);
  }
}

// 2. Gravações que faltam.
const gravacoesFaltando = [];
for (const fala of roteiro.falas) {
  const cena = fala.cena ?? {};
  if ((cena.tipo === 'gravacao' || cena.tipo === 'print') && !fs.existsSync(caminho('public', 'gravacoes', cena.arquivo))) {
    gravacoesFaltando.push({ arquivo: cena.arquivo, descricao: cena.descricao ?? '' });
  }
  if (cena.tipo === 'gravar') {
    const nome = `${id}-${gravacoesFaltando.length + 1}.mp4`;
    gravacoesFaltando.push({ arquivo: nome, descricao: cena.descricao ?? '' });
    cena.tipo = 'gravacao';
    cena.arquivo = nome;
  }
}
salvarJson(arquivoRoteiro, roteiro); // guarda os nomes das gravações pedidas

if ((imagensFaltando.length || gravacoesFaltando.length) && !forcar && !semRender) {
  const pendencias = [
    ...imagensFaltando.map((n) => `imagem: ${n} (está na fila de imagens)`),
    ...gravacoesFaltando.map((g) => `gravar: ${g.arquivo}: ${g.descricao}`),
  ];
  atualizarVideo(id, { status: 'esperando_voce', pendencias, gravacoes_faltando: gravacoesFaltando });
  console.log('⏸️  Esperando você:');
  for (const p of pendencias) console.log(`   - ${p}`);
  process.exit(0);
}

// 2b. Trechos de clipe (pautas de clipe): baixa só o pedaço escolhido, curto e com crédito.
const regrasClipe = config.clipes ?? {};
const cenasClipe = roteiro.falas.map((f) => f.cena).filter((c) => c?.tipo === 'clipe');
if (cenasClipe.length) {
  const arqPauta = caminho('pautas', roteiro.pauta ?? '');
  const clipe = fs.existsSync(arqPauta) ? lerJson(arqPauta).clipe : null;
  const maxTrechos = regrasClipe.max_trechos ?? 2;
  const maxSeg = regrasClipe.max_segundos_trecho ?? 6;
  fs.mkdirSync(caminho('public', 'clipes'), { recursive: true });
  cenasClipe.forEach((cena, n) => {
    if (!clipe || n >= maxTrechos) {
      cena.tipo = 'texto'; // passou do limite de trechos: vira só legenda
      return;
    }
    const inicio = Math.max(0, Number(cena.inicio) || 0);
    const fim = Math.min(inicio + maxSeg, Number(cena.fim) || inicio + maxSeg);
    const nome = `${id}-${n + 1}.mp4`;
    const destino = caminho('public', 'clipes', nome);
    if (!fs.existsSync(destino)) {
      console.log(`✂️  Trecho ${n + 1}: ${inicio.toFixed(1)}s a ${fim.toFixed(1)}s de ${clipe.canal}`);
      const r = spawnSync('yt-dlp', ['--no-playlist', '-f', 'mp4/bestvideo*+bestaudio/best', '--download-sections', `*${inicio}-${fim}`, '--force-keyframes-at-cuts', '--merge-output-format', 'mp4', '-o', destino, clipe.url], { encoding: 'utf8', shell: process.platform === 'win32', timeout: 180000 });
      if (r.status !== 0 || !fs.existsSync(destino)) console.warn(`⚠️  Não consegui baixar o trecho ${n + 1}: ${(r.stderr ?? '').slice(-200)}`);
    }
    cena.arquivo = nome;
    cena.credito = `clipe: @${clipe.canal}`;
  });
}

// Lê largura e altura de um PNG ou JPEG direto do cabeçalho (sem biblioteca).
function tamanhoDaImagem(arquivo) {
  const b = fs.readFileSync(arquivo);
  if (b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

// 3. Resolve os arquivos de cada cena. O que faltar vira aviso na tela.
const cenas = roteiro.falas.map((fala) => {
  const cena = { ...(fala.cena ?? { tipo: 'texto' }) };
  if (cena.tipo === 'expressao') {
    const achado = acharExpressao(cena.arquivo);
    return achado ? { ...cena, src: achado } : { tipo: 'aviso', descricao: `expressão "${cena.arquivo}"` };
  }
  if (cena.tipo === 'clipe') {
    const rel = `clipes/${cena.arquivo}`;
    return fs.existsSync(caminho('public', rel)) ? { ...cena, src: rel } : { tipo: 'aviso', descricao: 'trecho do clipe não baixou (veja o log)' };
  }
  if (cena.tipo === 'print') {
    const rel = `gravacoes/${cena.arquivo}`;
    if (!fs.existsSync(caminho('public', rel))) return { tipo: 'aviso', descricao: cena.descricao || cena.arquivo };
    const tam = tamanhoDaImagem(caminho('public', rel));
    return { ...cena, src: rel, ...(tam ? { largura: tam.w, altura: tam.h } : {}) };
  }
  if (cena.tipo === 'arte') {
    const rel = `arte/${cena.arquivo}`;
    return fs.existsSync(caminho('public', rel)) ? { ...cena, src: rel } : { tipo: 'aviso', descricao: `arte "${cena.arquivo}" (coloque em public/arte)` };
  }
  if (cena.tipo === 'gravacao') {
    const rel = `gravacoes/${cena.arquivo}`;
    return fs.existsSync(caminho('public', rel)) ? { ...cena, src: rel } : { tipo: 'aviso', descricao: cena.descricao || cena.arquivo };
  }
  return cena;
});

// 4. Voz.
atualizarVideo(id, { status: 'renderizando', pendencias: [], gravacoes_faltando: [], erro: null });
console.log('🎙️  Narrando...');
const pastaRender = caminho('public', 'render', id);
fs.mkdirSync(pastaRender, { recursive: true });
const ambientePython = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
// Acha um Python que tenha o edge-tts (no Windows, "python" às vezes é o atalho da Microsoft Store).
function acharPython() {
  const candidatos = [...new Set([config.python, 'py', 'python', 'python3'].filter(Boolean))];
  const semModulo = [];
  for (const cmd of candidatos) {
    const r = spawnSync(cmd, ['-c', 'import edge_tts'], { encoding: 'utf8', env: ambientePython });
    if (r.status === 0) return { cmd };
    if (!r.error && /edge_tts/.test(r.stderr ?? '')) semModulo.push(cmd);
  }
  return { semModulo };
}
const py = acharPython();
if (!py.cmd) {
  falhar(py.semModulo.length
    ? `O Python foi encontrado, mas sem o edge-tts. No terminal, rode: ${py.semModulo[0]} -m pip install edge-tts`
    : 'Não achei o Python. Instale pelo python.org marcando "Add python.exe to PATH" e depois rode: py -m pip install edge-tts');
}
const voz = spawnSync(py.cmd, [caminho('estudio', 'voz.py'), arquivoRoteiro, pastaRender, config.voz ?? 'pt-BR-AntonioNeural', config.velocidade ?? '+20%', config.voz_motor ?? 'edge'], { encoding: 'utf8', env: ambientePython });
if (voz.stdout) process.stdout.write(voz.stdout);
if (voz.status !== 0) {
  const detalhe = (voz.stderr ?? '').trim().split(/\r?\n/).slice(-3).join(' | ');
  falhar(`A narração falhou (${py.cmd}). ${detalhe || 'Confira se está com internet.'}`);
}
const tempos = lerJson(`${pastaRender}/tempos.json`);

// 4b. Tela de texto nunca fica preta: usa a última expressão (ou a base) escurecida por trás.
let ultimaExpressao = acharExpressao(config.imagem_base ?? 'puto');
cenas.forEach((cena) => {
  if (cena.tipo === 'expressao' && cena.src) ultimaExpressao = cena.src;
  if (cena.tipo === 'texto' && ultimaExpressao) cena.imagem = ultimaExpressao;
});

// 5. Fundo de gameplay (tela dividida) pros vídeos sem gravação própria.
function duracaoDoClipe(arquivo) {
  const r = rodarFfprobe(['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arquivo]);
  return r.status === 0 ? Number(String(r.stdout).trim().split(/\s+/).pop()) || 0 : 0;
}
function escolherFundo() {
  const modo = config.fundos?.usar ?? 'sem_gravacao'; // "sem_gravacao", "sempre" ou "nunca"
  if (modo === 'nunca') return null;
  if (modo === 'sem_gravacao' && cenas.some((c) => c.tipo === 'gravacao' || c.tipo === 'clipe')) return null;
  const pasta = caminho('public', 'fundos');
  if (!fs.existsSync(pasta)) return null;
  const clipes = fs.readdirSync(pasta).filter((f) => /\.(mp4|webm|mov)$/i.test(f));
  if (!clipes.length) return null;
  const escolhido = clipes[Math.floor(Math.random() * clipes.length)];
  const totalVideo = tempos.reduce((s, t) => s + t.duracao, 0) + roteiro.falas.reduce((s, f) => s + (f.pausa_antes ?? 0), 0) + 2;
  const duracao = duracaoDoClipe(caminho('public', 'fundos', escolhido));
  const inicio = duracao > totalVideo + 2 ? Math.random() * (duracao - totalVideo - 1) : 0;
  console.log(`🎮 Fundo: ${escolhido} a partir de ${Math.round(inicio)} s`);
  return { src: `fundos/${escolhido}`, inicio: Number(inicio.toFixed(2)) };
}
const fundo = escolherFundo();

// 5b. Trilha: sorteia uma música de public/musica (as suas têm prioridade sobre as do estúdio).
function escolherTrilha() {
  if (roteiro.trilha) return roteiro.trilha;
  if (config.musica?.usar === false) return null;
  const pasta = caminho('public', 'musica');
  if (!fs.existsSync(pasta)) return null;
  const todas = fs.readdirSync(pasta).filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f));
  const suas = todas.filter((f) => !f.startsWith('devputo_'));
  const opcoes = suas.length ? suas : todas;
  if (!opcoes.length) return null;
  const escolhida = opcoes[Math.floor(Math.random() * opcoes.length)];
  console.log(`🎵 Trilha: ${escolhida}`);
  return { arquivo: `musica/${escolhida}`, volume: config.musica?.volume ?? 0.13 };
}
const trilha = escolherTrilha();

// Estilo de edição: cada vídeo sai diferente dos 2 últimos (legenda, entrada dos cartões, moldura,
// tratamento do fundo e layout). O analista compara qual estilo rende mais.
const ESTILOS = {
  classico: { legenda: 'blocos', entrada: 'soco', moldura: 'papel', fundo: 'normal' },
  karaoke: { legenda: 'karaoke', entrada: 'desliza', moldura: 'arredondada', fundo: 'escuro', barra: true },
  impacto: { legenda: 'palavra', entrada: 'zoom', moldura: 'sem', fundo: 'tint' },
  split: { legenda: 'caixa', entrada: 'giro', moldura: 'papel', fundo: 'zoom', layout: 'split' },
  // editorial: fundo liso escuro, cartões creme, mascote pixel do devputo e legenda em pílula (estilo explicador)
  editorial: { legenda: 'pill', entrada: 'pop', moldura: 'creme', fundo: 'liso', mascote: true, titulo: true, barra: true },
};
function escolherEstilo() {
  const pedido = roteiro.estilo_edicao ?? acharVideo(id)?.estilo_edicao ?? config.edicao?.estilo;
  if (pedido && ESTILOS[pedido]) return pedido;
  const permitidos = (config.edicao?.estilos ?? Object.keys(ESTILOS)).filter((n) => ESTILOS[n]);
  const recentes = lerEstado().videos.filter((v) => v.estilo_edicao && v.id !== id)
    .sort((a, b) => (b.atualizado_em ?? '').localeCompare(a.atualizado_em ?? '')).slice(0, 2).map((v) => v.estilo_edicao);
  const opcoes = permitidos.filter((n) => !recentes.includes(n));
  const lista = opcoes.length ? opcoes : permitidos;
  return lista[Math.floor(Math.random() * lista.length)] ?? 'classico';
}
// DIRETOR DE ARTE: cada vídeo ganha uma direção própria (paleta, fundo, legenda, entrada dos cartões,
// visual da conversa) escolhida pelo clima da história, sem repetir os últimos vídeos. O DNA do devputo
// não muda: mascote pixel, fonte Anton, marca d'água, voz e humor. ("edicao": {"modo": "estilos"} volta
// pros 5 estilos fixos.)
const MENU = {
  paleta: ['noite', 'terminal', 'madrugada', 'surto', 'kraft', 'neon'],
  fundo: ['liso', 'grade', 'jogo'],
  legenda: ['pill', 'karaoke', 'palavra', 'caixa', 'blocos'],
  entrada: ['pop', 'desliza', 'giro', 'zoom', 'soco'],
  moldura: ['creme', 'arredondada', 'papel', 'sem'],
  conversa: ['claro', 'terminal', 'notificacao'],
};
const sorteia = (lista, evitar = []) => { const ok = lista.filter((x) => !evitar.includes(x)); const l = ok.length ? ok : lista; return l[Math.floor(Math.random() * l.length)]; };
async function dirigir() {
  const anteriores = lerEstado().videos.filter((v) => v.direcao && v.id !== id)
    .sort((a, b) => (b.atualizado_em ?? '').localeCompare(a.atualizado_em ?? '')).slice(0, 5).map((v) => v.direcao);
  const usado = (k) => anteriores.slice(0, 2).map((d) => d[k]);
  let d = null;
  try {
    const regras = lerRegras();
    const resumo = roteiro.falas.slice(0, 12).map((f) => `- [${f.emocao ?? 'normal'}] ${f.texto} (cena: ${f.cena?.tipo}${f.cena?.modelo ? `/${f.cena.modelo}` : ''})`).join('\n');
    const sistema = `Você é o diretor de arte do @devputo (perfil de humor de dev, persona dev puto, sem rosto). Cada vídeo precisa de uma cara própria, bonita e coerente com o CLIMA da história, sem parecer template. O DNA não muda (mascote pixel do devputo, fonte Anton, marca d'água, humor); você escolhe o resto. Responda SÓ com JSON.`;
    const pedido = `HISTÓRIA: ${roteiro.titulo}\n${resumo}\n\nOPÇÕES:\n- paleta: noite (roxo escuro + laranja, padrão do perfil), terminal (verde de terminal, bom pra código/hacker/deploy), madrugada (azul + amarelo, bom pra virar noite/prazo), surto (vermelho, bom pra desastre/raiva/prod caiu), kraft (papel claro de caderno, bom pra faculdade/estudo/lista), neon (roxo + rosa, bom pra IA/hype/tecnologia nova)\n- fundo: liso (degradê), grade (papel quadriculado se mexendo), jogo (gameplay escurecido atrás, o visual antigo do perfil: use raramente)\n- legenda: pill (linha numa pílula, palavra atual colorida), karaoke (frase com a palavra atual em caixa), palavra (uma palavra gigante por vez, ritmo rápido), caixa (faixa branca estilo TikTok), blocos (3 palavras, branco e vermelho)\n- entrada (dos cartões): pop, desliza, giro, zoom, soco\n- moldura: creme (cartão claro arredondado), arredondada (borda branca com brilho), papel (borda grossa + sombra dura), sem\n- conversa (se tiver chat): claro (app de mensagem), terminal, notificacao (tela de bloqueio)\n- mascote: true/false (o rosto pixel do devputo no meio da tela; use na maioria)\n- titulo: true/false (título grande no topo nos 2 primeiros segundos)\n\nÚLTIMOS VÍDEOS (não repita a mesma paleta nem a mesma legenda dos 2 últimos; varie):\n${anteriores.map((x) => JSON.stringify(x)).join('\n') || 'nenhum ainda'}\n${regras?.estilo_edicao_favorito ? `O ANALISTA VIU QUE RENDE MAIS: ${regras.estilo_edicao_favorito}\n` : ''}\nResponda: {"paleta":"...","fundo":"...","legenda":"...","entrada":"...","moldura":"...","conversa":"...","mascote":true,"titulo":true,"motivo":"1 frase: por que essa cara combina com a história"}`;
    d = extrairJson(await perguntarClaude(sistema, pedido));
  } catch (erro) {
    console.warn(`⚠️  diretor de arte sem resposta (${erro.message}); sorteando a direção`);
  }
  d ??= {};
  for (const [k, ops] of Object.entries(MENU)) if (!ops.includes(d[k])) d[k] = sorteia(ops, usado(k));
  // trava anti-template: se repetiu paleta E legenda do último, troca a legenda
  if (anteriores[0] && anteriores[0].paleta === d.paleta && anteriores[0].legenda === d.legenda) d.legenda = sorteia(MENU.legenda, [d.legenda]);
  d.mascote = d.mascote !== false;
  d.titulo = d.titulo !== false;
  return d;
}
let estiloFinal;
let estiloEdicao;
if ((config.edicao?.modo ?? 'diretor') === 'diretor' && !roteiro.estilo_edicao) {
  const d = await dirigir();
  estiloEdicao = `direcao:${d.paleta}`;
  estiloFinal = {
    legenda: d.legenda, entrada: d.entrada, moldura: d.moldura, paleta: d.paleta, conversa: d.conversa,
    fundo: d.fundo === 'jogo' && fundo ? 'escuro' : 'liso', textura: d.fundo === 'grade' ? 'grade' : 'liso',
    mascote: d.mascote && d.fundo !== 'jogo', titulo: d.titulo, barra: true,
  };
  // vídeo de ferramenta com demo: o Claude pixel entra do lado do dev, então precisa do mascote e do fundo liso
  if (roteiro.falas.some((f) => f.cena?.tipo === 'demo')) Object.assign(estiloFinal, { mascote: true, fundo: 'liso' });
  atualizarVideo(id, { estilo_edicao: estiloEdicao, direcao: { paleta: d.paleta, fundo: d.fundo, legenda: d.legenda, entrada: d.entrada, moldura: d.moldura, conversa: d.conversa, mascote: d.mascote, titulo: d.titulo } });
  console.log(`🎨 Direção de arte: ${d.paleta} · fundo ${d.fundo} · legenda ${d.legenda} · ${d.entrada}/${d.moldura}${d.motivo ? ` (${d.motivo})` : ''}`);
} else {
  estiloEdicao = escolherEstilo();
  estiloFinal = ESTILOS[estiloEdicao];
  atualizarVideo(id, { estilo_edicao: estiloEdicao });
  console.log(`🎨 Estilo de edição: ${estiloEdicao}`);
}

// 6. Junta tudo no arquivo que o Remotion lê.
salvarJson(`${pastaRender}/video.json`, {
  id,
  fps: 30,
  trilha,
  fundo,
  estilo: estiloFinal,
  titulo_topo: roteiro.capa?.texto ?? roteiro.titulo ?? null,
  funil: funil ? { palavra: funil.palavra } : null,
  marca: config.marca_dagua?.usar === false ? null : (config.marca_dagua?.texto ?? '@devputo'),
  falas: roteiro.falas.map((fala, i) => ({
    audio: `render/${id}/${tempos[i].audio}`,
    duracao: tempos[i].duracao,
    palavras: tempos[i].palavras,
    pausa_antes: fala.pausa_antes ?? 0,
    tremida: Boolean(fala.tremida),
    emocao: tempos[i].emocao ?? 'normal',
    sfx: fala.sfx ?? null,
    cena: cenas[i],
  })),
});
const props = `${pastaRender}/props.json`;
salvarJson(props, { id });

if (semRender) {
  atualizarVideo(id, { status: 'roteiro' });
  console.log('Pronto pra pré-visualizar: npm run studio');
  process.exit(0);
}

// 7. Renderiza.
console.log('🎬 Renderizando...');
fs.mkdirSync(caminho('out'), { recursive: true });
// Cada render ganha um nome novo (id-HHMMSS.mp4). No Windows, se o vídeo antigo estiver aberto
// (player, navegador, pré-visualização do Explorer), o Remotion não consegue sobrescrever (EPERM).
const carimbo = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
const nomeSaida = `${id}-${carimbo}.mp4`;
const render = spawnSync('npx', ['remotion', 'render', 'remotion/index.jsx', 'Diario', caminho('out', nomeSaida), `--props=${props}`, `--crf=${config.qualidade_crf ?? 26}`, '--audio-bitrate=128k'], {
  stdio: 'inherit', cwd: caminho(), shell: process.platform === 'win32',
});
if (render.status !== 0) falhar('O render do Remotion falhou. Veja o log acima. Se aparecer EPERM, feche o vídeo que estiver aberto em algum player/aba e tente de novo.');
if (!fs.existsSync(caminho('out', nomeSaida))) falhar('O render terminou, mas o vídeo não apareceu em out/. Veja o log acima.');

// Tenta apagar as versões antigas desse vídeo; se estiverem abertas, deixa quieto.
for (const f of fs.readdirSync(caminho('out'))) {
  if (f !== nomeSaida && f.startsWith(`${id}`) && f.endsWith('.mp4')) {
    try { fs.unlinkSync(caminho('out', f)); } catch { /* aberto em outro programa */ }
  }
}

atualizarVideo(id, {
  status: 'pra_aprovar',
  arquivo: `out/${nomeSaida}`,
  legenda_post: roteiro.legenda_post ?? '',
  hashtags: roteiro.hashtags ?? [],
  com_avisos: cenas.some((c) => c.tipo === 'aviso'),
});
console.log(`✅ Vídeo pronto: out/${nomeSaida}`);

// 8. Capa vertical (se falhar, o vídeo continua valendo).
const capa = spawnSync(process.execPath, [caminho('estudio', 'capa.mjs'), id], { stdio: 'inherit', cwd: caminho() });
if (capa.status !== 0) console.warn('⚠️  A capa falhou; dá pra tentar de novo pelo botão "refazer capa" no painel.');
