// Roteirista de ESQUETE 3D (dev x Codex x Claude). O roteiro.mjs chama este quando a pauta é
// "formato": "esquete". Também dá pra criar uma pauta de esquete na hora:
//
// Uso:  node estudio/esquete-roteiro.mjs pautas/<arquivo>.json
//       node estudio/esquete-roteiro.mjs --nova "o Codex fazendo o login do TCC"   (cria pauta + roteiro)
//       node estudio/esquete-roteiro.mjs --pronto esquetes/startup.json   (roteiro já escrito: entra direto na fila)
import fs from 'node:fs';
import path from 'node:path';
import { caminho, lerJson, salvarJson, lerConfig } from './lib/util.mjs';
import { perguntarClaude, extrairJson, lerPlaybook, blocoRegras } from './lib/claude.mjs';
import { atualizarVideo, registrarPauta, lerEstado } from './lib/producao.mjs';
import { lapidarDialogo } from './lib/editor-dialogo.mjs';
import { escreverEsqueleto, esqueletoEmTexto, revisarCoerencia, aprenderComOsMelhores } from './lib/historia.mjs';

const CENARIOS = { abismo: ['obra_codex', 'obra_cai', 'obra_claude', 'dev_atravessa'], floresta: ['obra_codex', 'obra_cai', 'obra_claude'], escritorio: [] };
const HUMANOS = ['chefe', 'colega', 'cliente', 'professor', 'estagiario', 'mae'];
const QUEM = ['dev', 'codex', 'claude', ...HUMANOS];
const CAMERAS = ['geral', 'obra', 'atravessa', 'final', 'tela', ...QUEM.map((q) => `close_${q}`)];
const EMOJIS = ['💢', '❗', '❓', '💧', '💀', '✨', '🔥', '😭'];
const INSERTOS = ['notificacao', 'checklist', 'contador', 'terminal', 'carimbo'];
// inserto: só os tipos que a animação sabe fazer, com texto curto
function limparInserto(x) {
  if (!x || !INSERTOS.includes(x.tipo)) return null;
  const txt = (v, n) => String(v ?? '').slice(0, n);
  if (x.tipo === 'notificacao') return { tipo: x.tipo, app: txt(x.app || 'Mensagens', 18), de: txt(x.de, 24), texto: txt(x.texto, 70) };
  if (x.tipo === 'checklist') return { tipo: x.tipo, titulo: txt(x.titulo, 28), itens: (Array.isArray(x.itens) ? x.itens : []).slice(0, 4).map((i) => (Array.isArray(i) ? [txt(i[0], 30), !!i[1]] : [txt(i, 30), false])) };
  if (x.tipo === 'contador') return { tipo: x.tipo, rotulo: txt(x.rotulo, 18), ate: Number(x.ate) || 0, prefixo: txt(x.prefixo, 4), sufixo: txt(x.sufixo, 8) };
  if (x.tipo === 'terminal') return { tipo: x.tipo, linhas: (Array.isArray(x.linhas) ? x.linhas : []).slice(0, 4).map((l) => txt(l, 34)) };
  return { tipo: 'carimbo', texto: txt(x.texto, 14).toUpperCase() };
}
const POSES = ['parado', 'apontar', 'facepalm', 'surtar', 'andar'];

// Cria uma pauta de esquete (pelo painel: "inventar esquete").
export function novaPauta(tema = '') {
  const carimbo = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const slug = (tema || 'esquete').normalize('NFD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/\s+/g, '-').slice(0, 40) || 'esquete';
  const id = `esq-${carimbo}-${slug}`;
  const arquivo = `pautas/${id}.json`;
  const pauta = { id, formato: 'esquete', origem: 'inventada', titulo: tema ? `Esquete: ${tema.slice(0, 90)}` : 'Esquete 3D (o Claude inventa)', tema: tema || null, anotacoes_do_dev: '' };
  salvarJson(caminho(arquivo), pauta);
  registrarPauta(pauta, arquivo);
  atualizarVideo(id, { formato: 'esquete' });
  return { pauta, arquivo };
}

function validar(r) {
  if (!CENARIOS[r.cenario]) r.cenario = 'escritorio';
  const permitidos = CENARIOS[r.cenario];
  const vistos = new Set();
  r.falas = (r.falas ?? []).filter((f) => f?.texto && QUEM.includes(f.quem)).map((f) => {
    const evento = permitidos.includes(f.evento) && !vistos.has(f.evento) ? f.evento : null;
    if (evento) vistos.add(evento);
    return {
      quem: f.quem,
      texto: String(f.texto),
      // sem câmera: o diretor do Esquete3D corta pro rosto de quem fala
      camera: CAMERAS.includes(f.camera) ? f.camera : null,
      emoji: EMOJIS.includes(f.emoji) ? f.emoji : null,
      reacao: QUEM.includes(f.reacao) && f.reacao !== f.quem ? f.reacao : null,
      inserto: limparInserto(f.inserto),
      pose: POSES.includes(f.pose) ? f.pose : 'parado',
      evento,
      pausa_antes: Math.max(0, Math.min(1.5, Number(f.pausa_antes) || 0)),
      etiqueta: f.etiqueta ? String(f.etiqueta).toUpperCase().slice(0, 28) : null,
      numero: f.numero && !f.inserto ? String(f.numero).slice(0, 14) : null,
      emocao: f.quem === 'dev' ? (/[A-ZÁÉÍÓÚÃÕÇ]{3,}/.test(f.texto) ? 'surtando' : 'puto') : 'normal',
    };
  });
  // a obra precisa de começo, meio e fim: se faltar evento, encaixa onde faz sentido
  const garantir = (ev, quem) => {
    if (vistos.has(ev)) return;
    const f = r.falas.find((x) => x.quem === quem && !x.evento) ?? r.falas.find((x) => !x.evento);
    if (f) { f.evento = ev; vistos.add(ev); }
  };
  // gancho: texto grande no primeiro frame (o que segura os 3 primeiros segundos)
  r.gancho = r.gancho ? String(r.gancho).toUpperCase().slice(0, 60) : String(r.titulo ?? '').toUpperCase().slice(0, 60) || null;
  // só tem obra (e evento obrigatório) no abismo e na floresta; no escritório é historinha pura
  if (r.cenario !== 'escritorio') {
    garantir('obra_codex', 'codex');
    garantir('obra_cai', 'dev');
    garantir('obra_claude', 'claude');
  }
  // humanos no máximo 4 (é o que cabe na cena)
  const humanos = [...new Set(r.falas.map((f) => f.quem).filter((q) => HUMANOS.includes(q)))];
  if (humanos.length > 4) r.falas = r.falas.filter((f) => !HUMANOS.includes(f.quem) || humanos.slice(0, 4).includes(f.quem));
  // eventos fora de ordem: reordena só os eventos (as falas ficam onde estão)
  const comEvento = r.falas.filter((f) => f.evento);
  const ordem = permitidos.filter((e) => vistos.has(e));
  comEvento.forEach((f, i) => { f.evento = ordem[i]; });
  for (const f of r.falas) {
    if (['obra_codex', 'obra_cai', 'obra_claude'].includes(f.evento)) f.camera = 'obra';
    if (f.evento === 'dev_atravessa') { f.camera = 'atravessa'; f.pose = 'andar'; }
    if (f.pose === 'andar' && f.evento !== 'dev_atravessa') f.pose = 'parado';
    if (f.camera === 'atravessa' && f.evento !== 'dev_atravessa') f.camera = null;
    if (f.camera === 'obra' && !f.evento) f.camera = null;
    if (f.camera === 'tela' && !f.inserto) f.camera = null;
  }
  r.obra = String(r.obra ?? (r.cenario === 'abismo' ? 'PONTE' : 'OBRA')).toUpperCase().slice(0, 18);
  return r;
}

// O que aconteceu com as esquetes já postadas: números reais + o que o crítico apontou.
// É assim que cada esquete nova aprende com as anteriores.
function desempenhoDasEsquetes() {
  const hist = fs.existsSync(caminho('producao', 'metricas.json')) ? lerJson(caminho('producao', 'metricas.json')) : {};
  const linhas = [];
  for (const v of lerEstado().videos) {
    if (v.formato !== 'esquete' && v.estilo_edicao !== 'esquete 3D') continue;
    const ig = hist[v.id]?.instagram?.at(-1);
    const r = fs.existsSync(caminho('roteiros', `${v.id}.json`)) ? lerJson(caminho('roteiros', `${v.id}.json`)) : {};
    const nums = ig ? `${ig.views ?? '?'} views, ${ig.compartilhamentos ?? '?'} compartilhamentos${ig.tempo_medio_s ? `, assistem em média ${ig.tempo_medio_s} s` : ''}` : 'ainda sem números';
    const critica = (v.critica?.problemas ?? []).slice(0, 2).join(' / ');
    linhas.push(`- "${v.titulo}" (gancho: ${r.gancho ?? r.falas?.[0]?.texto ?? '?'}; final: ${r.falas?.at(-1)?.texto ?? '?'}): ${nums}${critica ? `. crítico: ${critica}` : ''}`);
  }
  return linhas.length ? `ESQUETES ANTERIORES (aprenda com elas: repita o que deu views e compartilhamento, corrija o que o crítico apontou, não repita a mesma tarefa):\n${linhas.slice(-10).join('\n')}\n` : '';
}

// o que o funil entrega hoje (a cena final da esquete oferece isso, com a palavra certa)
function chamadaDoFunil() {
  const f = lerConfig().funil_padrao;
  if (!f?.palavra) return '';
  return `CHAMADA FINAL DESTA ESQUETE: a palavra é "${f.palavra}" e quem comenta recebe no direct: ${String(f.texto_extra ?? f.link ?? 'o material').slice(0, 300)}${f.link ? ` (link: ${f.link})` : ''}. Siga as regras de "Chamada final".`;
}

export async function escreverEsquete(arquivoPauta) {
  const pauta = lerJson(arquivoPauta);
  registrarPauta(pauta, path.relative(caminho(), path.resolve(arquivoPauta)));
  atualizarVideo(pauta.id, { status: 'roteirizando', formato: 'esquete' });
  const sistema = fs.readFileSync(caminho('prompts', 'esquete.md'), 'utf8');
  const playbook = lerPlaybook();
  // v2: aprende com os vídeos que foram bem e monta a HISTÓRIA antes das falas
  const aprendidas = aprenderComOsMelhores();
  if (aprendidas.length) console.log(`📚 viraram referência: ${aprendidas.join(', ')}`);
  const temaBase = [pauta.tema, pauta.direcao_do_dev, pauta.titulo].filter(Boolean).join(' · ');
  console.log('🧱 Montando o esqueleto da história...');
  let esqueleto = null;
  try {
    esqueleto = await escreverEsqueleto({ tema: temaBase, contexto: [blocoRegras('esquete'), chamadaDoFunil()].filter(Boolean).join('\n') });
    console.log(`   premissa: ${esqueleto.premissa}`);
    for (const b of esqueleto.beats) console.log(`   ${b.n}. [${b.funcao}] ${b.acontece}`);
  } catch (erro) {
    console.warn(`⚠️  esqueleto falhou (${erro.message}); sigo sem ele`);
  }
  const pedido = [
    blocoRegras('esquete'),
    esqueleto ? esqueletoEmTexto(esqueleto) : '',
    desempenhoDasEsquetes(),
    playbook ? `O QUE ESTÁ FUNCIONANDO NO PERFIL:\n${playbook.slice(-2500)}\n` : '',
    pauta.tema ? `TEMA PEDIDO PELO DONO DO CANAL: ${pauta.tema}` : 'Escolha você uma tarefa de dev reconhecível e engraçada (varie: não repita sempre o login).',
    pauta.direcao_do_dev ? `DIREÇÃO DO DONO DO CANAL (prioridade): ${pauta.direcao_do_dev}` : '',
    pauta.anotacoes_do_dev ? `ANOTAÇÕES: ${pauta.anotacoes_do_dev}` : '',
    pauta.ferramenta?.repo ? `REPOSITÓRIO DO VÍDEO (números exatos, explique só pelo README): ${pauta.ferramenta.repo} · ${pauta.ferramenta.url ?? ''} · ⭐ ${pauta.ferramenta.estrelas ?? '?'} estrelas\nREADME:\n${pauta.ferramenta.readme ?? '(sem README na pauta: não invente funções)'}` : '',
    pauta.referencia ? `ROTEIRO DO VÍDEO DE REFERÊNCIA (siga os mesmos beats e o mesmo tipo de frase; troque só o que seria mentira na nossa boca):\n${pauta.referencia}` : '',
    chamadaDoFunil(),
    '',
    'Escreva o esquete.',
  ].filter(Boolean).join('\n');
  console.log(`🎭 Escrevendo o esquete "${pauta.titulo}"...`);
  let r;
  try {
    r = validar(extrairJson(await perguntarClaude(sistema, pedido)));
    if (r.falas.length < 5) throw new Error('o esquete veio com poucas falas');
    // segunda passada: as falas têm que conversar (ping-pong, reação, callback no final)
    r = validar(await lapidarDialogo(r, { tipo: 'esquete' }));
    // terceira passada: coerência, lógica e concordância contra o esqueleto
    if (esqueleto) r = validar(await revisarCoerencia(r, esqueleto));
  } catch (erro) {
    atualizarVideo(pauta.id, { status: 'erro', erro: erro.message });
    console.error(`❌ ${erro.message}`);
    process.exit(1);
  }
  const roteiro = { ...r, formato: 'esquete', id: pauta.id, pauta: path.basename(arquivoPauta), esqueleto };
  salvarJson(caminho('roteiros', `${pauta.id}.json`), roteiro);
  atualizarVideo(pauta.id, { status: 'roteiro', titulo: r.titulo ?? pauta.titulo, falas: r.falas.length, erro: null, pergunta: null });
  for (const f of r.falas) console.log(`   ${f.quem.padEnd(6)} ${f.evento ? `[${f.evento}] ` : ''}${f.texto}`);
  console.log(`✅ Esquete salvo: roteiros/${pauta.id}.json (${r.cenario}, obra: ${r.obra})`);
}

// Roteiro escrito à mão (esquetes/*.json, ex.: as réplicas das referências): valida e entra como "roteiro".
export function enfileirarPronto(arq) {
  const r = validar(lerJson(caminho(arq)));
  const { pauta } = novaPauta(r.titulo ?? path.basename(arq, '.json'));
  salvarJson(caminho('roteiros', `${pauta.id}.json`), { ...r, formato: 'esquete', id: pauta.id, pauta: `${pauta.id}.json`, referencia: r.referencia ?? null });
  // funil próprio do roteiro (ex.: RANKING com os links): vale só pra esse vídeo, no lugar do padrão
  const bruto = lerJson(caminho(arq));
  const funil = bruto.funil?.palavra && (bruto.funil.link || bruto.funil.texto_extra) ? { palavra: bruto.funil.palavra, link: bruto.funil.link ?? '', texto_extra: bruto.funil.texto_extra ?? '' } : undefined;
  atualizarVideo(pauta.id, { status: 'roteiro', titulo: r.titulo ?? pauta.titulo, falas: r.falas.length, erro: null, pronto: arq.replace(/\\/g, '/'), ...(funil ? { funil } : {}), ...(bruto.legenda_post ? { legenda_post: bruto.legenda_post } : {}) });
  console.log(`✅ ${r.titulo}: ${r.falas.length} falas, na fila (${pauta.id})`);
  return { pauta };
}

// O piloto chama isso quando é a vez de uma esquete. Ordem:
//   1. roteiro pronto em esquetes/*.json que ainda não foi usado;
//   2. a próxima ideia não usada do banco esquetes/ideias.md (linhas "- [ ] ...", vira "- [x]");
//   3. sem nada disso, o Claude inventa.
export function proximaEsquete() {
  const usados = new Set(lerEstado().videos.map((v) => v.pronto).filter(Boolean));
  const pasta = caminho('esquetes');
  const prontos = fs.existsSync(pasta) ? fs.readdirSync(pasta).filter((f) => f.endsWith('.json')).sort().map((f) => `esquetes/${f}`) : [];
  const livre = prontos.find((a) => !usados.has(a));
  if (livre) return { ...enfileirarPronto(livre), jaTemRoteiro: true };
  const arqIdeias = caminho('esquetes', 'ideias.md');
  if (fs.existsSync(arqIdeias)) {
    const linhas = fs.readFileSync(arqIdeias, 'utf8').split('\n');
    const i = linhas.findIndex((l) => /^\s*- \[ \]\s+\S/.test(l));
    if (i >= 0) {
      const tema = linhas[i].replace(/^\s*- \[ \]\s+/, '').trim();
      linhas[i] = linhas[i].replace('- [ ]', '- [x]');
      fs.writeFileSync(arqIdeias, linhas.join('\n'));
      return novaPauta(tema.slice(0, 200));
    }
  }
  return novaPauta('');
}

// linha de comando
if (process.argv[1]?.endsWith('esquete-roteiro.mjs')) {
  const [arg, ...resto] = process.argv.slice(2);
  if (arg === '--pronto') {
    // roteiro escrito à mão (ex.: as réplicas das referências): valida e coloca na fila como "roteiro"
    for (const arq of resto) enfileirarPronto(arq);
  } else if (arg === '--nova') {
    const { arquivo, pauta } = novaPauta(resto.join(' ').trim());
    console.log(`IDS:${pauta.id}`);
    await escreverEsquete(caminho(arquivo));
  } else if (arg && fs.existsSync(arg)) {
    await escreverEsquete(arg);
  } else {
    console.error('Uso: node estudio/esquete-roteiro.mjs pautas/<arquivo>.json  |  --nova "tema"');
    process.exit(1);
  }
}
