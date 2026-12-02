// Escritório: os agentes do estúdio em pixel art, cada um com a sua gaveta de funções.
// Lê o mesmo `estado` do app.js e só desenha; as ações continuam passando pelo app.js.

// ---------- pixel art ----------
const COR = { '#': '#111111', o: '#f2f0ea', r: '#e0201b', g: '#6b6b6b' };
function pixelSvg(linhas, tamanho) {
  const w = linhas[0].length * tamanho;
  const h = linhas.length * tamanho;
  let r = '';
  linhas.forEach((linha, y) => [...linha].forEach((c, x) => {
    if (COR[c]) r += `<rect x="${x * tamanho}" y="${y * tamanho}" width="${tamanho}" height="${tamanho}" fill="${COR[c]}"/>`;
  }));
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
const BONECO = ['....####....', '...######...', '..##oooo##..', '..#oooooo#..', '..##o##o##..', '..#oooooo#..', '..#o####o#..', '...#oooo#...', '..########..', '.##########.', '.#o######o#.', '.##########.'];
const BONECO_DORMINDO = ['....####....', '...######...', '..##oooo##..', '..#oooooo#..', '..#o##o###..', '..#oooooo#..', '..#oo##oo#..', '...#oooo#...', '..########..', '.##########.', '.#o######o#.', '.##########.'];

const AGENTES = {
  pauteiro: { nome: 'pauteiro', desc: 'acha histórias nos seus commits e inventa situações', icone: ['...#....', '...#....', '..###...', '.#ooo#..', '.#ooo#..', '..###...', '...#....', '...#....'] },
  espiao: { nome: 'espião', desc: 'estuda a concorrência e caça clipes em alta', icone: ['.####...', '#o..o#..', '#....#..', '#....#..', '.####...', '....##..', '.....##.', '......##'] },
  roteirista: { nome: 'roteirista', desc: 'escreve o roteiro e pergunta quando falta contexto', icone: ['#####...', '#ooo##..', '#o##o##.', '#ooooo#.', '#o###o#.', '#ooooo#.', '#o##oo#.', '#######.'] },
  dublador: { nome: 'dublador', desc: 'a voz do devputo: teste frases e ensine a pronúncia', icone: ['..###...', '.#ooo#..', '.#ooo#..', '.#ooo#..', '..###...', '#..#..#.', '.#####..', '...#....'] },
  ilustrador: { nome: 'ilustrador', desc: 'expressões novas do devputo, geradas por você no gemini', icone: ['......##', '.....##.', '....##..', '...##...', '..rr....', '.rrr....', 'rrr.....', 'rr......'] },
  editor: { nome: 'editor', desc: 'monta o vídeo no remotion: narração, legenda e capa', icone: ['########', '#o##o##o', '########', '#oooooo#', '#oooooo#', '#oooooo#', '#oooooo#', '########'] },
  postador: { nome: 'postador', desc: 'posta no insta na hora e sobe pro youtube já agendado', icone: ['.######.', '.#oooo#.', '.#oooo#.', '.#oooo#.', '.#oooo#.', '.#oooo#.', '.######.', '.##o###.'] },
  critico: { nome: 'crítico', desc: 'assiste cada vídeo antes de você e dá nota de 0 a 10', icone: ['........', '.##..##.', '#oo##oo#', '#o#..#o#', '#oo##oo#', '.##..##.', '........', '..rrrr..'] },
  gerente: { nome: 'gerente', desc: 'te chama no telegram quando o estúdio precisa de você', icone: ['.######.', '.#oooo#.', '.#o##o#.', '.#oooo#.', '.#o##o#.', '.#oooo#.', '.#oooo#.', '.######.'] },
  analista: { nome: 'analista', desc: 'lê os números e diz o que funcionou', icone: ['#.......', '#.....r.', '#...#.r.', '#...#.r.', '#.#.#.r.', '#.#.#.r.', '#.#.#.r.', '########'] },
};
// em qual mesa cada etapa do vídeo está (pra folha de papel voar de uma pra outra)
const MESA_DO_STATUS = { pauta: 'pauteiro', roteirizando: 'roteirista', roteiro: 'roteirista', renderizando: 'editor', pra_aprovar: 'critico', aprovado: 'postador', postado: 'analista' };

const ESTADO_TEXTO = { dormindo: 'dormindo', trabalhando: 'trabalhando', esperando: '! esperando você' };
const titulo = (v) => `"${String(v?.titulo ?? v?.id ?? '').replace(/[{}]/g, '').slice(0, 42)}"`;
const horaCurta = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');

// ---------- o que cada agente está fazendo ----------
function situacaoDosAgentes() {
  const tarefa = (estado.tarefa_atual ?? '').toLowerCase();
  const vs = estado.videos;
  const com = (...st) => vs.filter((v) => st.includes(v.status));
  const pautas = com('pauta');
  const s = {};

  s.pauteiro = /commits|inventar|comando/.test(tarefa)
    ? ['trabalhando', estado.tarefa_atual]
    : ['dormindo', `${pautas.length} pauta${pautas.length === 1 ? '' : 's'} na fila`];

  s.espiao = /concorr|clipe/.test(tarefa)
    ? ['trabalhando', estado.tarefa_atual]
    : ['dormindo', estado.playbook_em ? `playbook de ${new Date(estado.playbook_em).toLocaleDateString('pt-BR')}` : 'sem playbook ainda'];

  const escrevendo = com('roteirizando')[0];
  const pergunta = vs.find((v) => v.status === 'esperando_voce' && v.pergunta);
  s.roteirista = pergunta ? ['esperando', `pergunta sobre ${titulo(pergunta)}`]
    : escrevendo ? ['trabalhando', `escrevendo ${titulo(escrevendo)}`]
      : ['dormindo', com('roteiro').length ? `${com('roteiro').length} roteiro(s) prontos` : 'esperando pauta'];

  const renderizando = com('renderizando')[0];
  s.dublador = renderizando ? ['trabalhando', `narrando ${titulo(renderizando)}`] : ['dormindo', 'esperando roteiro'];

  const imgs = estado.fila_imagens ?? [];
  s.ilustrador = imgs.length ? ['esperando', `preciso de ${imgs.length} imagem${imgs.length === 1 ? '' : 'ns'} sua${imgs.length === 1 ? '' : 's'}`] : ['dormindo', 'elenco completo'];

  const comErro = com('erro')[0];
  s.editor = comErro ? ['esperando', `deu erro em ${titulo(comErro)}`]
    : renderizando || /capa|render/.test(tarefa) ? ['trabalhando', renderizando ? `renderizando ${titulo(renderizando)}` : estado.tarefa_atual]
      : ['dormindo', com('pra_aprovar').length ? `${com('pra_aprovar').length} pra você aprovar` : 'mesa limpa'];

  const aprovados = com('aprovado').filter((v) => v.agendado_para).sort((a, b) => a.agendado_para.localeCompare(b.agendado_para));
  const falhou = com('aprovado').find((v) => (v.tentativas_instagram ?? 0) >= 3 || (v.tentativas_youtube ?? 0) >= 3);
  s.postador = /instagram|youtube/.test(tarefa) ? ['trabalhando', estado.tarefa_atual]
    : falhou ? ['esperando', `post falhou: ${titulo(falhou)}`]
      : ['dormindo', aprovados[0] ? `próximo post: ${quando(aprovados[0].agendado_para)}` : 'nada agendado'];

  const semNota = com('pra_aprovar').filter((v) => !v.critica);
  const reprovado = com('pra_aprovar').find((v) => v.critica && v.critica.veredito !== 'aprovar');
  const ultimaNota = vs.filter((v) => v.critica?.em).sort((a, b) => b.critica.em.localeCompare(a.critica.em))[0];
  s.critico = /critic/.test(tarefa) ? ['trabalhando', estado.tarefa_atual]
    : reprovado ? ['esperando', `${titulo(reprovado)} levou ${reprovado.critica.nota}/10`]
      : semNota.length ? ['dormindo', `${semNota.length} pra assistir`]
        : ['dormindo', ultimaNota ? `última nota: ${ultimaNota.critica.nota}/10` : 'nada pra assistir'];

  const tgm = estado.telegram ?? {};
  s.gerente = !tgm.ligado ? ['dormindo', 'sem telegram: conecte na gaveta']
    : !tgm.conectado ? ['esperando', 'manda /start pro bot no telegram']
      : ['trabalhando', 'de olho. te chamo no celular'];

  s.analista = /analista/.test(tarefa) ? ['trabalhando', 'lendo os números']
    : ['dormindo', estado.ultima_analise ? `leu os números às ${horaCurta(estado.ultima_analise)}` : 'ainda não leu nada'];
  return s;
}

// ---------- sala ----------
function montarSala() {
  $('#sala').innerHTML = Object.entries(AGENTES).map(([k, a]) => `
    <button class="mesa dormindo" data-agente="${k}" aria-label="abrir ${a.nome}">
      <span class="balao" data-balao></span>
      <span class="cena">
        <span class="zzz">z z z</span>
        <span class="sinal">▮▮▮</span>
        <span class="monitor"><i></i><i></i><i></i><i></i><b>!</b></span>
        <span class="boneco acordado">${pixelSvg(BONECO, 5)}</span>
        <span class="boneco sono">${pixelSvg(BONECO_DORMINDO, 5)}</span>
        <span class="acessorio">${pixelSvg(a.icone, 4)}</span>
        <span class="tampo"></span><span class="perna e"></span><span class="perna d"></span>
      </span>
      <span class="placa"><strong class="pixel">${a.nome}</strong><span data-status></span></span>
    </button>`).join('');
}

function desenharSala() {
  if (!$('#sala').children.length) montarSala();
  const s = situacaoDosAgentes();
  for (const [k, [est, balao]] of Object.entries(s)) {
    const mesa = document.querySelector(`.mesa[data-agente="${k}"]`);
    mesa.classList.remove('dormindo', 'trabalhando', 'esperando');
    mesa.classList.add(est);
    mesa.querySelector('[data-balao]').textContent = balao;
    mesa.querySelector('[data-status]').textContent = ESTADO_TEXTO[est];
  }
  return s;
}

// ---------- folha de papel voando entre as mesas ----------
let statusAntes = null;
function voarPapel(de, para, texto) {
  const a = document.querySelector(`.mesa[data-agente="${de}"]`);
  const b = document.querySelector(`.mesa[data-agente="${para}"]`);
  if (!a || !b || !a.offsetParent || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ra = a.getBoundingClientRect();
  const rb = b.getBoundingClientRect();
  const p = document.createElement('div');
  p.className = 'papel-voando';
  p.textContent = `> ${texto}`;
  document.body.appendChild(p);
  const x0 = ra.left + ra.width / 2; const y0 = ra.top + 40;
  const x1 = rb.left + rb.width / 2; const y1 = rb.top + 40;
  const passos = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({
    transform: `translate(${x0 + (x1 - x0) * t}px, ${y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * 90}px)`,
  }));
  p.animate(passos, { duration: 900, easing: 'steps(6, end)', fill: 'forwards' }).finished.then(() => p.remove());
}
function conferirMudancas() {
  const agora = Object.fromEntries(estado.videos.map((v) => [v.id, v.status]));
  if (statusAntes) {
    for (const v of estado.videos) {
      const antes = statusAntes[v.id];
      if (!antes || antes === v.status) continue;
      const de = MESA_DO_STATUS[antes]; const para = MESA_DO_STATUS[v.status];
      if (de && para && de !== para) voarPapel(de, para, titulo(v));
    }
  }
  statusAntes = agora;
}

// ---------- caixa "precisa de você" e próximos posts ----------
function desenharLateral(s) {
  const itens = [];
  const imgs = estado.fila_imagens ?? [];
  if (imgs.length) itens.push([`ilustrador: ${imgs.length} imagem(ns) pra gerar no gemini (${imgs.map((i) => i.nome).join(', ')})`, 'abrir gaveta do ilustrador', 'data-agente="ilustrador"', true]);
  for (const v of estado.videos.filter((x) => x.status === 'esperando_voce' && x.pergunta)) itens.push([`roteirista perguntou sobre ${titulo(v)}: ${v.pergunta}`, 'responder na produção', 'data-aba="producao"', true]);
  for (const v of estado.videos.filter((x) => x.status === 'esperando_voce' && (x.gravacoes_faltando ?? []).length)) itens.push([`falta gravação em ${titulo(v)}`, 'enviar na produção', 'data-aba="producao"']);
  for (const v of estado.videos.filter((x) => x.status === 'erro')) itens.push([`deu erro em ${titulo(v)}`, 'ver na produção', 'data-aba="producao"']);
  const pra = estado.videos.filter((x) => x.status === 'pra_aprovar').length;
  if (pra) itens.push([`${pra} vídeo${pra === 1 ? '' : 's'} pronto${pra === 1 ? '' : 's'} esperando sua aprovação`, 'ver e aprovar', 'data-aba="producao"']);
  if (s.postador[0] === 'esperando') itens.push([`${s.postador[1]}. se você sabe que tá tudo certo, limpa o aviso: ele tenta de novo no horário`, 'tá tudo bem, limpar aviso', 'data-acao="zerar_falhas"']);

  $('#titulo-voce').textContent = `precisa de você${itens.length ? ` (${itens.length})` : ''}`;
  $('#caixa-voce').classList.toggle('alerta-caixa', itens.length > 0);
  $('#lista-voce').innerHTML = itens.length
    ? itens.map(([txt, botao, attr, forte]) => `<div class="item-voce"><p>${esc(txt)}</p><button class="botao ${forte ? 'forte' : ''}" ${attr}>${esc(botao)}</button></div>`).join('')
    : '<p class="vazio">nada. o estúdio está se virando sozinho.</p>';
  const nProducao = estado.videos.filter((x) => ['esperando_voce', 'erro', 'pra_aprovar'].includes(x.status)).length;
  $('#cont-producao').textContent = nProducao || '';

  const plats = estado.postagem?.plataformas ?? ['instagram', 'youtube'];
  const proximos = estado.videos.filter((v) => v.status === 'aprovado' && v.agendado_para).sort((a, b) => a.agendado_para.localeCompare(b.agendado_para)).slice(0, 4);
  $('#proximos').innerHTML = proximos.length
    ? proximos.map((v) => `<div class="proximo"><p><strong>${esc(quando(v.agendado_para))}</strong> ${esc(v.titulo ?? v.id)}</p><span class="chips">${plats.map((p) => chipPlataforma(v, p)).join('')}</span></div>`).join('')
    : '<p class="vazio">nada agendado. aprove vídeos na produção.</p>';
}

// ---------- topo: barra da meta e conexões ----------
function desenharExtrasDoTopo() {
  const meta = Math.min(estado.meta ?? 0, 10);
  $('#meta-barra').innerHTML = Array.from({ length: meta }, (_, i) => `<i class="${i < estado.prontos_hoje ? 'cheio' : ''}"></i>`).join('');
  $('#status-conexoes').textContent = `* conexões: insta ${estado.instagram_auto ? 'ok' : 'off'} · youtube ${estado.youtube_auto ? 'ok' : 'off'}`;
}

// ---------- gavetas ----------
let gavetaAberta = null;
function abrirGaveta(agente) {
  const a = AGENTES[agente];
  if (!a) return;
  gavetaAberta = agente;
  $('#gaveta-icone').innerHTML = pixelSvg(a.icone, 6);
  $('#gaveta-nome').textContent = a.nome;
  $('#gaveta-desc').textContent = a.desc;
  document.querySelectorAll('.gaveta-painel').forEach((p) => { p.hidden = p.dataset.painel !== agente; });
  $('#gaveta').hidden = false;
  $('#escurecer').hidden = false;
  requestAnimationFrame(() => $('#gaveta').classList.add('aberta'));
  desenharGaveta();
}
function fecharGaveta() {
  gavetaAberta = null;
  $('#gaveta').classList.remove('aberta');
  $('#escurecer').hidden = true;
  setTimeout(() => { if (!gavetaAberta) $('#gaveta').hidden = true; }, 200);
}
$('#fechar-gaveta').addEventListener('click', fecharGaveta);
$('#escurecer').addEventListener('click', fecharGaveta);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gavetaAberta) fecharGaveta(); });

function desenharGaveta() {
  if (!gavetaAberta || !estado) return;
  const vs = estado.videos;
  const pautas = vs.filter((v) => v.status === 'pauta').length;
  $('#pauteiro-info').textContent = `${pautas} pauta${pautas === 1 ? '' : 's'} na fila${estado.ultima_busca_commits ? ` · última busca nos commits: ${new Date(estado.ultima_busca_commits).toLocaleString('pt-BR')}` : ''}`;

  const perguntas = vs.filter((v) => v.status === 'esperando_voce' && v.pergunta);
  $('#roteirista-lista').innerHTML = perguntas.length
    ? perguntas.map((v) => `<div class="item-voce"><p><b>${esc(v.titulo ?? v.id)}</b><br>${esc(v.pergunta)}</p><button class="botao forte" data-aba="producao">responder na produção</button></div>`).join('')
    : '<p class="vazio">nenhuma pergunta. quando faltar contexto numa história, ele pergunta aqui.</p>';

  const naMesa = vs.filter((v) => ['roteiro', 'renderizando', 'erro', 'pra_aprovar'].includes(v.status));
  const rotulo = { roteiro: 'na fila do render', renderizando: 'renderizando agora', erro: 'deu erro', pra_aprovar: 'pronto, esperando você' };
  $('#editor-lista').innerHTML = naMesa.length
    ? naMesa.map((v) => `<div class="item-voce"><p><b>${esc(v.titulo ?? v.id)}</b><br>${esc(rotulo[v.status])}${v.status === 'erro' && v.erro ? `: ${esc(v.erro)}` : ''}</p>${v.status === 'erro' ? `<button class="botao forte" data-a="produzir" data-id="${esc(v.id)}">tentar de novo</button>` : v.status === 'pra_aprovar' ? '<button class="botao" data-aba="producao">ver na produção</button>' : ''}</div>`).join('')
    : '<p class="vazio">mesa limpa.</p>';

  const aprovados = vs.filter((v) => v.status === 'aprovado').sort((a, b) => (a.agendado_para ?? '9').localeCompare(b.agendado_para ?? '9'));
  $('#postador-info').textContent = `${aprovados.length} aprovado${aprovados.length === 1 ? '' : 's'} · meta de ${estado.meta}/dia · horários entre ${estado.postagem?.horarios?.[0] ?? '08:00'} e ${estado.postagem?.horarios?.at(-1) ?? '21:00'}`;
  const plats = estado.postagem?.plataformas ?? ['instagram', 'youtube'];
  $('#postador-fila').innerHTML = aprovados.length
    ? aprovados.map((v) => `<div class="proximo"><p><strong>${esc(quando(v.agendado_para))}</strong> ${esc(v.titulo ?? v.id)}</p><span class="chips">${plats.map((p) => chipPlataforma(v, p)).join('')}</span></div>`).join('')
    : '<p class="vazio">nada na fila.</p>';
  $('#con-insta').textContent = estado.instagram_auto ? 'conectado' : 'não conectado';
  $('#con-insta').className = `chip ${estado.instagram_auto ? 'ok' : 'erro'}`;
  $('#con-yt').textContent = estado.youtube_auto ? 'conectado' : 'não conectado';
  $('#con-yt').className = `chip ${estado.youtube_auto ? 'ok' : 'erro'}`;

  const comNota = vs.filter((v) => v.critica && ['pra_aprovar', 'aprovado'].includes(v.status)).sort((a, b) => (b.critica.em ?? '').localeCompare(a.critica.em ?? ''));
  const paraAssistir = vs.filter((v) => v.status === 'pra_aprovar' && !v.critica);
  $('#critico-info').textContent = `nota mínima pra aprovar sozinho: ${estado.critico?.nota_minima ?? 7}/10`;
  $('#critico-lista').innerHTML = [
    ...paraAssistir.map((v) => `<div class="item-voce"><p><b>${esc(v.titulo ?? v.id)}</b><br>ainda não assistiu</p><button class="botao forte" data-a="criticar" data-id="${esc(v.id)}">assistir agora</button></div>`),
    ...comNota.map((v) => `<div class="item-voce"><p><b>${esc(v.titulo ?? v.id)}</b> · <span class="chip ${v.critica.veredito === 'aprovar' ? 'ok' : 'erro'}">${esc(v.critica.nota)}/10</span><br>${esc(v.critica.resumo ?? '')}</p><button class="botao" data-a="criticar" data-id="${esc(v.id)}">assistir de novo</button></div>`),
  ].join('') || '<p class="vazio">nenhum vídeo pra assistir.</p>';

  const tgm = estado.telegram ?? {};
  $('#con-tg').textContent = tgm.conectado ? 'conectado' : tgm.ligado ? 'falta /start' : 'não conectado';
  $('#con-tg').className = `chip ${tgm.conectado ? 'ok' : 'erro'}`;

  $('#analista-info').textContent = estado.ultima_analise ? `última leitura: ${new Date(estado.ultima_analise).toLocaleString('pt-BR')}. o piloto lê sozinho a cada 12 h.` : 'ainda não leu nada. precisa de vídeos postados com link.';
  const rg = estado.regras;
  const lista = (titulo, itens) => (itens?.length ? `<p><b>${titulo}</b></p><ul>${itens.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  $('#analista-regras').innerHTML = rg ? `
    <div class="regras">
      <p class="dica">regras tiradas dos números (${esc(rg.videos ?? '?')} vídeos, confiança ${esc(rg.confianca ?? '?')}). Entram à risca no inventor de pautas, no roteirista, nos esquetes e na nota do crítico.</p>
      ${lista('priorizar', rg.priorizar)}${lista('evitar', rg.evitar)}${lista('capa', rg.capa)}
      ${rg.horarios_sugeridos?.length ? `<p><b>horários sugeridos:</b> ${rg.horarios_sugeridos.map(esc).join(', ')} (${esc(rg.posts_por_dia ?? rg.horarios_sugeridos.length)} por dia)<br><span class="dica">hoje: ${(estado.horarios_atuais ?? []).map(esc).join(', ')}</span></p>
        <div class="linha-botoes"><button class="botao forte" data-acao="aplicar_horarios">usar esses horários</button></div>` : ''}
    </div>` : '<p class="dica">as regras aparecem aqui depois da próxima análise (botão "ler os números agora").</p>';
  $('#analista-aprendizados').textContent = estado.aprendizados || 'começa a tirar conclusões a partir de 3 vídeos com números.';
}

// ---------- rádio (log) ----------
$('#radio-barra').addEventListener('click', () => {
  const aberto = $('#radio').classList.toggle('aberto');
  $('#radio-barra').setAttribute('aria-expanded', String(aberto));
  $('#radio-seta').textContent = aberto ? '▼ fechar' : '▲ abrir';
  if (aberto) $('#log').scrollTop = $('#log').scrollHeight;
});

// chamado pelo app.js a cada atualização
function desenharEscritorio() {
  const s = desenharSala();
  conferirMudancas();
  desenharLateral(s);
  desenharExtrasDoTopo();
  desenharGaveta();
}
if (estado) desenharEscritorio();
