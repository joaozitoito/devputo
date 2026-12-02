// Painel do estúdio devputo. Sem framework: lê /api/estado e desenha.
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const COLUNAS = [
  { id: 'pautas', titulo: 'pautas', status: ['pauta'] },
  { id: 'produzindo', titulo: 'produzindo', status: ['roteirizando', 'roteiro', 'renderizando'] },
  { id: 'voce', titulo: 'precisa de você', status: ['esperando_voce', 'erro'] },
  { id: 'aprovar', titulo: 'pra aprovar', status: ['pra_aprovar'] },
  { id: 'aprovados', titulo: 'aprovados · agendar', status: ['aprovado'] },
  { id: 'postados', titulo: 'postados', status: ['postado'] },
];

const NOME_STATUS = {
  pauta: 'esperando a vez', roteirizando: 'escrevendo o roteiro', roteiro: 'roteiro pronto, na fila do render',
  renderizando: 'narrando e renderizando', esperando_voce: 'parado esperando você', erro: 'deu erro',
};

let estado = null;
let assinaturaQuadro = '';

// ---------- comunicação ----------
async function acao(dados, mensagem) {
  const resp = await fetch('/api/acao', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dados) });
  const corpo = await resp.json();
  if (!resp.ok) return avisar(`erro: ${corpo.erro}`);
  if (mensagem) avisar(mensagem);
  atualizar();
}

async function enviarArquivo(tipo, nome, arquivo) {
  avisar(`enviando ${arquivo.name}…`);
  const resp = await fetch(`/api/upload?tipo=${tipo}&nome=${encodeURIComponent(nome)}`, {
    method: 'POST', headers: { 'content-type': arquivo.type || 'application/octet-stream' }, body: arquivo,
  });
  avisar(resp.ok ? 'recebido. voltou pra produção' : 'falhou o envio');
  atualizar();
}

let tempoAviso;
function avisar(texto) {
  const el = $('#aviso');
  el.textContent = texto;
  el.classList.add('mostrar');
  clearTimeout(tempoAviso);
  tempoAviso = setTimeout(() => el.classList.remove('mostrar'), 2600);
}

async function copiar(texto, mensagem = 'copiado') {
  try {
    await navigator.clipboard.writeText(texto);
    avisar(mensagem);
  } catch {
    avisar('não deu pra copiar automático, selecione e copie');
  }
}

// ---------- desenho ----------
function etiquetas(v) {
  const t = [];
  if (v.origem) t.push(`<span class="etiqueta ${v.origem === 'real' ? 'real' : ''}">${esc(v.origem)}</span>`);
  if (v.tendencia) t.push(`<span class="etiqueta alerta">🔥 ${esc(v.tendencia)}</span>`);
  if (v.tipo) t.push(`<span class="etiqueta">${esc(v.tipo)}</span>`);
  if (v.pontos) t.push(`<span class="etiqueta">${esc(v.pontos)} pts</span>`);
  if (v.precisa_gravacao) t.push('<span class="etiqueta">precisa gravar</span>');
  if (v.com_avisos) t.push('<span class="etiqueta alerta">com avisos</span>');
  return t.length ? `<div class="etiquetas">${t.join('')}</div>` : '';
}

function textoPost(v) {
  return `${v.legenda_post ?? ''}\n\n${(v.hashtags ?? []).join(' ')}`.trim();
}

// ---------- agenda e métricas ----------
const NOMES_PLAT = { tiktok: 'tiktok', instagram: 'instagram', youtube: 'youtube' };
function quando(s) {
  if (!s) return 'sem horário';
  const d = new Date(s);
  const dia = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${dia} · ${hora}`;
}
function falta(s) {
  if (!s) return '';
  const min = Math.round((new Date(s) - Date.now()) / 60000);
  if (min < 0) return 'horário passou';
  if (min < 60) return `daqui a ${min} min`;
  if (min < 48 * 60) return `daqui a ${Math.round(min / 60)} h`;
  return `daqui a ${Math.round(min / 1440)} dias`;
}
function tituloYoutube(v) {
  const t = String(v.titulo ?? v.capa_texto ?? '').replace(/[{}]/g, '').trim();
  return `${t.slice(0, 88)} #shorts`;
}
const fmtN = (n) => (n == null ? '–' : Number(n).toLocaleString('pt-BR'));

function linhasPlataformas(v) {
  const plats = estado.postagem?.plataformas ?? Object.keys(NOMES_PLAT);
  return `<div class="plataformas">${plats.map((p) => {
    const st = v.postagens?.[p] ?? {};
    return `<div class="plat ${st.feito ? 'feito' : ''}">
        <label class="marca"><input type="checkbox" data-feito="${esc(p)}" data-id="${esc(v.id)}" ${st.feito ? 'checked' : ''}> ${NOMES_PLAT[p]}</label>
        ${v.status !== 'aprovado' ? '' : p === 'youtube' && estado.youtube_auto && !st.feito
          ? `<button class="mini botao-link" data-yt-agora="${esc(v.id)}" title="sobe sozinho já agendado no youtube studio; clique pra subir agora">${(v.tentativas_youtube ?? 0) >= 3 ? '⚠️ falhou · tentar já' : '📅 sobe sozinho · subir já'}</button>`
          : p === 'instagram' && estado.instagram_auto && !st.feito
          ? (v.tentativas_instagram ?? 0) >= 3
            ? `<button class="mini botao-link" data-insta-agora="${esc(v.id)}" title="falhou 3 vezes; veja o log. clique pra tentar agora">⚠️ falhou · tentar já</button>`
            : `<button class="mini botao-link" data-insta-agora="${esc(v.id)}" title="publica sozinho no horário (painel aberto); clique pra postar agora">📅 agendado · postar já</button>`
          : `<a class="mini" href="${esc(estado.postagem?.links?.[p] ?? '#')}" target="_blank" rel="noopener">abrir ↗</a>`}
        <input class="link-post" data-link="${esc(p)}" data-id="${esc(v.id)}" placeholder="link do post" value="${esc(st.link ?? '')}">
      </div>`;
  }).join('')}</div>`;
}

// ---------- linha do tempo: tudo que sai, por dia, com o status de cada rede ----------
function chipPlataforma(v, p) {
  const st = v.postagens?.[p] ?? {};
  const hora = (v.agendado_para ?? '').slice(11);
  const link = (txt, cls) => (st.link ? `<a class="chip ${cls}" href="${esc(st.link)}" target="_blank" rel="noopener">${txt}</a>` : `<span class="chip ${cls}">${txt}</span>`);
  if (p === 'youtube' && st.feito) {
    const ys = v.youtube_status ?? {};
    if (ys.privacidade === 'public') return link('yt ✅ no ar', 'ok');
    if (ys.privacidade === 'sumiu') return link('yt ⚠️ não achei', 'erro');
    if (ys.publica_em && new Date(ys.publica_em) > new Date()) return link('yt 📅 agendado no studio', 'ok');
    if (ys.privacidade === 'private') return link('yt 🔒 privado (auditoria)', 'erro');
    return link('yt ✅ subiu', 'ok');
  }
  if (st.feito) return link(`${p === 'instagram' ? 'insta' : p} ✅`, 'ok');
  if (v.status !== 'aprovado') return `<span class="chip apagado">${p === 'instagram' ? 'insta' : p} –</span>`;
  if (p === 'instagram' && estado.instagram_auto) {
    return (v.tentativas_instagram ?? 0) >= 3
      ? '<span class="chip erro">insta ⚠️ falhou</span>'
      : `<span class="chip espera">insta ⏳ painel posta ${esc(hora)}</span>`;
  }
  if (p === 'youtube' && estado.youtube_auto) {
    return (v.tentativas_youtube ?? 0) >= 3 ? '<span class="chip erro">yt ⚠️ falhou</span>' : '<span class="chip espera">yt ⏳ vai subir</span>';
  }
  return `<span class="chip manual">${p === 'instagram' ? 'insta' : p} ✋ manual</span>`;
}
let assinaturaLinha = '';
function desenharLinhaDoTempo() {
  const hoje = new Date();
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const quandoSai = (v) => (v.status === 'aprovado' ? v.agendado_para : v.postado_em) ?? '';
  // aprovados + o que saiu de hoje em diante
  const itens = estado.videos.filter((v) => (v.status === 'aprovado' && v.agendado_para) || (v.status === 'postado' && quandoSai(v) >= ymd(hoje)))
    .sort((a, b) => quandoSai(a).localeCompare(quandoSai(b)));
  const assinatura = JSON.stringify([itens, estado.instagram_auto, estado.youtube_auto, estado.meta]);
  if (assinatura === assinaturaLinha) return;
  assinaturaLinha = assinatura;
  const plats = estado.postagem?.plataformas ?? Object.keys(NOMES_PLAT);
  const dias = {};
  for (const v of itens) (dias[quandoSai(v).slice(0, 10)] ??= []).push(v);
  const nomeDia = (d) => {
    const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);
    if (d === ymd(hoje)) return 'hoje';
    if (d === ymd(amanha)) return 'amanhã';
    return new Date(`${d}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
  };
  const agoraStr = `${ymd(hoje)}T${String(hoje.getHours()).padStart(2, '0')}:${String(hoje.getMinutes()).padStart(2, '0')}`;
  $('#linha-tempo').innerHTML = Object.keys(dias).length ? Object.entries(dias).map(([d, vs]) => `
    <div class="dia">
      <h3>${esc(nomeDia(d))} <span class="info">${vs.length}/${estado.meta}</span></h3>
      ${vs.map((v) => `<div class="item ${quandoSai(v) < agoraStr ? 'passou' : ''}">
        <strong>${esc(quandoSai(v).slice(11) || '--:--')}</strong>
        <span class="titulo">${esc(v.titulo ?? v.id)}</span>
        <span class="chips">${plats.map((p) => chipPlataforma(v, p)).join('')}</span>
      </div>`).join('')}
    </div>`).join('') : '<p class="vazio">nada agendado.</p>';
}

let assinaturaAgenda = '';
function desenharAgenda() {
  const fila = estado.videos.filter((v) => v.status === 'aprovado').sort((a, b) => (a.agendado_para ?? '9').localeCompare(b.agendado_para ?? '9'));
  $('#cont-agenda').textContent = fila.length || '';
  const digitando = document.activeElement?.closest?.('#lista-agenda') && document.activeElement.tagName === 'INPUT';
  const assinatura = JSON.stringify([fila, estado.postagem]);
  if (assinatura === assinaturaAgenda || digitando) return;
  assinaturaAgenda = assinatura;
  $('#lista-agenda').innerHTML = fila.length ? fila.map((v) => `
    <article class="cartao kit">
      <div class="kit-quando">
        <strong>${esc(quando(v.agendado_para))}</strong>
        <span class="info">${esc(falta(v.agendado_para))}</span>
        <input type="datetime-local" data-reagendar="${esc(v.id)}" value="${esc(v.agendado_para ?? '')}" title="mudar horário">
      </div>
      <h3>${esc(v.titulo ?? v.id)}</h3>${etiquetas(v)}
      <div class="kit-corpo">
        ${v.capa ? `<img class="capa" src="/arquivo/${esc(v.capa)}" alt="capa">` : `<div class="capa sem">sem capa</div>`}
        <div class="kit-textos">
          <label>título (youtube)<input readonly value="${esc(tituloYoutube(v))}"></label>
          <label>legenda (tiktok, insta, descrição do youtube)<textarea readonly rows="4">${esc(textoPost(v))}</textarea></label>
          <div class="acoes">
            <button class="botao" data-copiar-yt="${esc(v.id)}">copiar título</button>
            <button class="botao" data-copiar="${esc(v.id)}">copiar legenda</button>
          </div>
        </div>
      </div>
      <div class="acoes">
        <a class="botao forte" href="/arquivo/${esc(v.arquivo)}?baixar" download>baixar mp4</a>
        ${v.capa ? `<a class="botao" href="/arquivo/${esc(v.capa)}?baixar" download>baixar capa</a>` : `<button class="botao" data-refazer-capa="${esc(v.id)}">gerar capa</button>`}
        <button class="botao" data-play="${esc(v.arquivo)}">assistir</button>
      </div>
      ${linhasPlataformas(v)}
        <details class="pauta-detalhes" ${v.funil?.palavra ? 'open' : ''}><summary>funil no instagram${v.funil?.palavra ? ` · comenta "${esc(v.funil.palavra)}"${v.funil.leads ? ` · ${v.funil.leads} DMs` : ''}` : ''}</summary>
          <div class="kit-textos">
            <label>palavra que a pessoa comenta<input data-funil-palavra="${esc(v.id)}" value="${esc(v.funil?.palavra ?? '')}" placeholder="ex.: MEUSALDO"></label>
            <label>o que vai na DM (com o link do material)<textarea rows="3" data-funil-msg="${esc(v.id)}" placeholder="fala! aqui o passo a passo: https://...">${esc(v.funil?.mensagem ?? '')}</textarea></label>
            <div class="acoes"><button class="botao" data-salvar-funil="${esc(v.id)}">salvar funil</button></div>
          </div>
        </details>
    </article>`).join('') : '<p class="vazio">nada pra agendar. aprove vídeos na produção.</p>';
}

let assinaturaMetricas = '';
function desenharMetricas() {
  const postados = estado.videos.filter((v) => v.status === 'postado' || v.metricas)
    .sort((a, b) => (b.postado_em ?? b.atualizado_em ?? '').localeCompare(a.postado_em ?? a.atualizado_em ?? ''));
  const assinatura = JSON.stringify([postados.map((v) => [v.id, v.metricas, v.postagens]), estado.aprendizados, estado.ultima_analise]);
  if (assinatura === assinaturaMetricas) return;
  assinaturaMetricas = assinatura;
  const plats = estado.postagem?.plataformas ?? Object.keys(NOMES_PLAT);
  $('#aviso-metricas').textContent = `${estado.tem_youtube_api ? 'youtube pela api.' : 'sem YOUTUBE_API_KEY: youtube só pelos números manuais.'} tiktok e instagram pelo link (o instagram às vezes pede login: aí anote as views no card do postado). o piloto lê tudo a cada 12 h.${estado.ultima_analise ? ` última leitura: ${new Date(estado.ultima_analise).toLocaleString('pt-BR')}.` : ''}`;
  $('#tabela-metricas').innerHTML = postados.length ? `<table class="tabela">
      <thead><tr><th>vídeo</th>${plats.map((p) => `<th>${NOMES_PLAT[p]}</th>`).join('')}<th>total</th></tr></thead>
      <tbody>${postados.map((v) => `<tr>
        <td>${esc(v.titulo ?? v.id)}<br><span class="info">${esc(quando(v.postado_em ?? v.agendado_para))}${v.tendencia ? ' · 🔥' : ''}</span></td>
        ${plats.map((p) => `<td>${fmtN(v.metricas?.[p])}${v.postagens?.[p]?.link ? '' : ' <span class="info" title="sem link">·</span>'}</td>`).join('')}
        <td><strong>${fmtN(v.metricas?.total)}</strong></td></tr>`).join('')}</tbody></table>`
    : '<p class="vazio">nenhum vídeo postado ainda.</p>';
  $('#aprendizados').textContent = estado.aprendizados || 'o analista começa a tirar conclusões a partir de 3 vídeos com números.';
}

// Estado que sobrevive ao redesenho do quadro: quais pautas estão abertas e o que você já digitou.
const pautasAbertas = new Set();
const rascunhos = {};

function detalhesPauta(v) {
  const p = v.pauta;
  if (!p) return '';
  const item = (rotulo, texto) => (texto ? `<p><b>${rotulo}</b> ${esc(texto)}</p>` : '');
  const tentativas = p.tentativas?.length ? `<p><b>tenta:</b></p><ul>${p.tentativas.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
  const direcao = rascunhos[v.id] ?? p.direcao ?? '';
  return `<details class="pauta-detalhes" data-pauta="${esc(v.id)}" ${pautasAbertas.has(v.id) ? 'open' : ''}>
      <summary>ver a história</summary>
      ${item('situação:', p.situacao)}
      ${p.clipe ? item('clipe:', p.clipe) : ''}
      ${tentativas}
      ${item('culpado:', p.culpado)}
      ${item('analogia:', p.analogia)}
      ${item('dica:', p.dica)}
      <label class="direcao">direção pro roteiro (opcional)
        <textarea rows="3" data-direcao="${esc(v.id)}" placeholder="ex.: foca no chefe, termina com ele pedindo demissão, usa a analogia do Ctrl+Z da vida">${esc(direcao)}</textarea>
      </label>
    </details>`;
}

function cartao(v) {
  const emAndamento = ['roteirizando', 'renderizando'].includes(v.status);
  const naFila = estado.fila_tarefas.some((t) => t.includes(v.titulo ?? v.id)) || (estado.tarefa_atual ?? '').includes(v.titulo ?? v.id);
  let corpo = '';

  switch (v.status) {
    case 'pauta':
      corpo = `${detalhesPauta(v)}<div class="acoes">
        <button class="botao forte" data-a="produzir" data-id="${esc(v.id)}" ${naFila ? 'disabled' : ''}>${naFila ? 'na fila' : 'produzir'}</button>
        <button class="botao" data-a="descartar" data-id="${esc(v.id)}">descartar</button></div>`;
      break;
    case 'roteirizando': case 'renderizando': case 'roteiro':
      corpo = `<p class="status ${emAndamento ? 'vivo' : ''}">${NOME_STATUS[v.status]}</p>
        ${v.status === 'roteiro' && !naFila ? `<div class="acoes"><button class="botao forte" data-a="produzir" data-id="${esc(v.id)}">renderizar</button></div>` : ''}`;
      break;
    case 'esperando_voce':
      corpo = `<ul class="pendencias">${(v.pendencias ?? []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        ${v.pergunta ? `<input class="campo-resposta" placeholder="sua resposta" data-resposta="${esc(v.id)}"><div class="acoes"><button class="botao forte" data-a="responder" data-id="${esc(v.id)}">responder</button></div>` : ''}
        ${(v.gravacoes_faltando ?? []).map((g) => `<label class="upload-gravacao">enviar ${esc(g.arquivo)}<br><input type="file" accept="${/\.(png|jpe?g|webp)$/i.test(g.arquivo) ? 'image/png,image/jpeg,image/webp' : 'video/mp4'}" data-gravacao="${esc(g.arquivo)}"></label>`).join('')}
        <div class="acoes">
          ${(v.pendencias ?? []).some((p) => p.startsWith('imagem')) ? '<button class="botao" data-ir="imagens">ver imagens</button>' : ''}
          ${!v.pergunta ? `<button class="botao" data-a="forcar" data-id="${esc(v.id)}">renderizar com avisos</button>` : ''}
          <button class="botao" data-a="descartar" data-id="${esc(v.id)}">descartar</button>
        </div>`;
      break;
    case 'erro':
      corpo = `<p class="status">${esc(v.erro ?? 'erro')}</p><div class="acoes">
        <button class="botao forte" data-a="produzir" data-id="${esc(v.id)}">tentar de novo</button>
        <button class="botao" data-a="descartar" data-id="${esc(v.id)}">descartar</button></div>`;
      break;
    case 'pra_aprovar':
      corpo = `<div class="miniatura" data-play="${esc(v.arquivo)}"><video src="/arquivo/${esc(v.arquivo)}#t=1" preload="metadata" muted></video></div>
        <textarea class="legenda-post" rows="3" readonly>${esc(textoPost(v))}</textarea>
        ${v.capa ? `<div class="capa-bloco">
          <img class="capa" src="/arquivo/${esc(v.capa)}" alt="capa">
          <div class="capa-lado">
            <label>texto da capa<input class="campo-capa" data-capa="${esc(v.id)}" value="${esc(v.capa_texto ?? '')}"></label>
            <button class="botao" data-refazer-capa="${esc(v.id)}">refazer capa</button>
            <a class="botao" href="/arquivo/${esc(v.capa)}?baixar" download>baixar capa</a>
          </div>
        </div>` : (v.status === 'pra_aprovar' || v.status === 'aprovado') ? `<div class="acoes"><button class="botao" data-refazer-capa="${esc(v.id)}">gerar capa</button></div>` : ''}
        <div class="acoes">
          <button class="botao forte" data-a="aprovar" data-id="${esc(v.id)}">aprovar</button>
          <button class="botao" data-a="renderizar_de_novo" data-id="${esc(v.id)}" title="mesmo roteiro, com a edição atual">renderizar de novo</button>
          ${v.pauta_arquivo ? `<button class="botao" data-a="refazer_roteiro" data-id="${esc(v.id)}">refazer roteiro</button>` : ''}
          <button class="botao perigo" data-a="descartar" data-id="${esc(v.id)}">descartar</button>
        </div>`;
      break;
    case 'aprovado':
      corpo = `${v.capa ? `<div class="capa-bloco">
          <img class="capa" src="/arquivo/${esc(v.capa)}" alt="capa">
          <div class="capa-lado">
            <label>texto da capa<input class="campo-capa" data-capa="${esc(v.id)}" value="${esc(v.capa_texto ?? '')}"></label>
            <button class="botao" data-refazer-capa="${esc(v.id)}">refazer capa</button>
            <a class="botao" href="/arquivo/${esc(v.capa)}?baixar" download>baixar capa</a>
          </div>
        </div>` : (v.status === 'pra_aprovar' || v.status === 'aprovado') ? `<div class="acoes"><button class="botao" data-refazer-capa="${esc(v.id)}">gerar capa</button></div>` : ''}<div class="acoes">
          <a class="botao forte" href="/arquivo/${esc(v.arquivo)}?baixar" download>baixar mp4</a>
          <button class="botao" data-copiar="${esc(v.id)}">copiar legenda</button>
          <button class="botao" data-play="${esc(v.arquivo)}">assistir</button>
          <button class="botao" data-ir="agenda">📅 ${esc(quando(v.agendado_para))}</button>
        </div>
        <details class="pauta-detalhes"><summary>refazer</summary>
          <div class="acoes">
            <button class="botao" data-a="renderizar_de_novo" data-id="${esc(v.id)}" title="mesmo roteiro, com a edição atual">renderizar de novo</button>
            ${v.pauta_arquivo ? `<button class="botao" data-a="refazer_roteiro" data-id="${esc(v.id)}" title="roteiro novo, gancho novo">refazer roteiro</button>` : ''}
          </div>
        </details>`;
      break;
    case 'postado': {
      const m = v.metricas ?? {};
      const manual = v.metricas_manual ?? {};
      corpo = `<p class="info">${m.total != null ? `<strong>${fmtN(m.total)}</strong> views · yt ${fmtN(m.youtube)} · insta ${fmtN(m.instagram)} · tiktok ${fmtN(m.tiktok)}` : 'sem números ainda'}</p>
        ${linhasPlataformas(v)}
        <details class="pauta-detalhes"><summary>anotar views na mão</summary>
          <div class="metricas">
            <label>youtube<input type="number" min="0" data-m="youtube" data-id="${esc(v.id)}" value="${esc(manual.youtube ?? '')}"></label>
            <label>insta<input type="number" min="0" data-m="instagram" data-id="${esc(v.id)}" value="${esc(manual.instagram ?? '')}"></label>
            <label>tiktok<input type="number" min="0" data-m="tiktok" data-id="${esc(v.id)}" value="${esc(manual.tiktok ?? '')}"></label>
          </div>
          <div class="acoes"><button class="botao" data-salvar-metricas="${esc(v.id)}">salvar views</button></div>
        </details>`;
      break;
    }
  }
  return `<article class="cartao ${v.status === 'erro' ? 'erro' : ''}"><h3>${esc(v.titulo ?? v.id)}</h3>${etiquetas(v)}${corpo}</article>`;
}

function desenharQuadro() {
  const assinatura = JSON.stringify([estado.videos, estado.fila_tarefas, estado.tarefa_atual]);
  const digitando = document.activeElement?.closest?.('#quadro') && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
  if (assinatura === assinaturaQuadro || digitando) return;
  assinaturaQuadro = assinatura;

  const recentes = [...estado.videos].sort((a, b) => (b.atualizado_em ?? '').localeCompare(a.atualizado_em ?? ''));
  $('#quadro').innerHTML = COLUNAS.map((col) => {
    const itens = recentes.filter((v) => col.status.includes(v.status));
    const lista = col.id === 'postados' ? itens.slice(0, 12) : itens;
    return `<div class="coluna ${col.id === 'voce' ? 'voce' : ''}">
      <h2>${col.titulo}<span class="n">${itens.length}</span></h2>
      ${lista.length ? lista.map(cartao).join('') : '<p class="vazio">nada aqui</p>'}
    </div>`;
  }).join('');
}

let assinaturaImagens = '';
function desenharImagens() {
  const fila = estado.fila_imagens;
  $('#cont-imagens').textContent = fila.length || '';
  if (estado.imagem_base) $('#link-base').href = `/arquivo/public/${estado.imagem_base}?baixar`;
  const assinatura = JSON.stringify(fila);
  if (assinatura === assinaturaImagens) return;
  assinaturaImagens = assinatura;
  $('#lista-imagens').innerHTML = fila.length ? fila.map((i) => `
    <article class="cartao">
      <h3>${esc(i.nome)}</h3>
      <div class="etiquetas"><span class="etiqueta">${i.videos.length} vídeo(s) esperando</span></div>
      <pre class="prompt">${esc(i.prompt)}</pre>
      <div class="acoes">
        <button class="botao forte" data-copiar-prompt="${esc(i.nome)}">copiar prompt</button>
        <a class="botao" href="https://gemini.google.com/app" target="_blank" rel="noopener">abrir gemini</a>
      </div>
      <label class="soltar" data-soltar="${esc(i.nome)}">arraste a imagem aqui ou clique
        <input type="file" accept="image/png,image/jpeg,image/webp" hidden data-imagem="${esc(i.nome)}">
      </label>
    </article>`).join('') : '<p class="vazio">nenhuma imagem pendente. o elenco está completo.</p>';
}

let assinaturaClipes = '';
function desenharClipes() {
  $('#aviso-clipes').textContent = [
    estado.tem_twitch_api ? 'twitch conectada.' : 'twitch: coloque TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET no .env.',
    estado.tem_youtube_api ? 'youtube conectado.' : 'youtube: coloque YOUTUBE_API_KEY no .env.',
    'x/twitter: cole o link.',
  ].join(' ');
  const assinatura = JSON.stringify(estado.clipes);
  if (assinatura === assinaturaClipes) return;
  assinaturaClipes = assinatura;
  const fmt = (n) => (n == null ? '?' : Number(n).toLocaleString('pt-BR'));
  $('#lista-clipes').innerHTML = estado.clipes.length ? estado.clipes.map((c) => `
    <article class="cartao ${c.usado ? 'usado' : ''}">
      <h3>${esc(c.titulo)}</h3>
      <p class="info">@${esc(c.canal)} · ${esc(c.fonte ?? '')} · ${fmt(c.views)} views${c.duracao_s ? ` · ${c.duracao_s}s` : ''}</p>
      <div class="acoes">
        <a class="botao" href="${esc(c.url)}" target="_blank" rel="noopener">assistir</a>
        <button class="botao forte" data-clipe="${esc(c.url)}">${c.usado ? 'fazer de novo' : 'fazer vídeo'}</button>
      </div>
    </article>`).join('') : '<p class="vazio">nenhum clipe ainda. cace os clipes em alta ou cole um link.</p>';
}

function desenharConcorrencia() {
  if (document.activeElement !== $('#links') && !$('#links').dataset.editado) $('#links').value = estado.links_virais;
  $('#playbook').textContent = estado.playbook || 'ainda não tem playbook. salve alguns links e rode a análise.';
  $('#playbook-em').textContent = estado.playbook_em ? `· ${new Date(estado.playbook_em).toLocaleDateString('pt-BR')}` : '';
  $('#aviso-youtube').textContent = estado.tem_youtube_api
    ? 'youtube api conectada: a análise também busca os canais e termos do estudio.config.json.'
    : 'sem YOUTUBE_API_KEY no .env: a análise usa só estes links e as suas métricas.';
}

function desenharTopo() {
  $('#prontos').textContent = estado.prontos_hoje;
  $('#meta').textContent = estado.meta;
  if (document.activeElement !== $('#autopiloto')) $('#autopiloto').checked = estado.autopiloto;
  if (document.activeElement !== $('#aprovar-sozinho')) $('#aprovar-sozinho').checked = estado.aprovar_sozinho;
  const agora = $('#agora');
  const fila = estado.fila_tarefas.length ? ` · +${estado.fila_tarefas.length} na fila` : '';
  agora.textContent = estado.tarefa_atual ? `${estado.tarefa_atual}${fila}` : (estado.autopiloto ? 'piloto automático de olho' : 'parado, esperando comando');
  agora.classList.toggle('trabalhando', Boolean(estado.tarefa_atual));
  $('#cancelar').hidden = !estado.tarefa_atual && !estado.fila_tarefas.length;
  if (estado.imagem_base) $('.avatar')?.setAttribute('src', `/arquivo/public/${estado.imagem_base}`);
}

async function atualizar() {
  try {
    estado = await (await fetch('/api/estado')).json();
    desenharTopo();
    desenharQuadro();
    desenharImagens();
    desenharConcorrencia();
    desenharClipes();
    desenharAgenda();
    desenharLinhaDoTempo();
    if (document.activeElement !== $('#pronuncia') && !$('#pronuncia').dataset.editado) $('#pronuncia').value = estado.pronuncia ?? '';
    desenharMetricas();
  } catch {
    $('#agora').textContent = 'sem conexão com o estúdio. o "npm run painel" está rodando?';
  }
}

// ---------- eventos ----------
document.addEventListener('click', (e) => {
  const alvo = e.target.closest('button, [data-play], [data-ir]');
  if (!alvo) return;
  if (alvo.dataset.clipe) {
    const nota = prompt('o que acontece nesse clipe? (opcional, ajuda o roteirista a não inventar)');
    if (nota === null) return;
    return acao({ tipo: 'clipe_video', url: alvo.dataset.clipe, nota }, 'clipe na fila. o devputo vai explicar');
  }
  const { a, id, acao: atalho, copiar: copiarId, copiarPrompt, play, ir, salvarMetricas, meta, aba } = alvo.dataset;

  if (aba) return trocarAba(aba);
  if (ir) return trocarAba(ir);
  if (meta) return acao({ tipo: 'meta', n: estado.meta + Number(meta) });
  if (atalho) {
    const mensagens = { instagram_testar: 'testando o instagram. veja o log', instagram_agendar_tudo: 'agendado. o youtube sobe já agendado; o insta sai na hora, com o painel aberto', cancelar: 'cancelado', youtube_testar: 'testando o youtube. veja o log', youtube_conferir: 'conferindo no youtube', analista: 'o analista foi ler os números', buscar_pautas: 'buscando nos commits', inventar: 'inventando 3 situações', concorrencia: 'analisando a concorrência', buscar_clipes: 'caçando clipes em alta' };
    return acao({ tipo: atalho, n: 3 }, mensagens[atalho]);
  }
  if (play) {
    $('#video-player').src = `/arquivo/${play}`;
    $('#player').showModal();
    return $('#video-player').play();
  }
  const refazerCapa = e.target.closest('[data-refazer-capa]')?.dataset.refazerCapa;
  if (refazerCapa) {
    const texto = document.querySelector(`[data-capa="${CSS.escape(refazerCapa)}"]`)?.value ?? '';
    return acao({ tipo: 'refazer_capa', id: refazerCapa, texto }, 'capa na fila');
  }
  if (alvo.dataset.salvarFunil) {
    const fid = alvo.dataset.salvarFunil;
    const palavra = document.querySelector(`[data-funil-palavra="${CSS.escape(fid)}"]`).value;
    const mensagem = document.querySelector(`[data-funil-msg="${CSS.escape(fid)}"]`).value;
    if (palavra.trim() && !mensagem.trim()) return avisar('escreva o que vai na DM');
    return acao({ tipo: 'funil', id: fid, palavra, mensagem }, palavra.trim() ? `funil ligado: comenta "${palavra.trim()}"` : 'funil desligado');
  }
  if (alvo.dataset.ytAgora) {
    if (!confirm('subir esse vídeo pro youtube agora (agendado pro horário dele)?')) return;
    return acao({ tipo: 'youtube_agora', id: alvo.dataset.ytAgora }, 'subindo pro youtube. acompanhe no log');
  }
  if (alvo.dataset.instaAgora) {
    if (!confirm('postar esse vídeo no instagram agora?')) return;
    return acao({ tipo: 'instagram_agora', id: alvo.dataset.instaAgora }, 'subindo pro instagram. acompanhe no log');
  }
  const copiarYt = alvo.dataset.copiarYt;
  if (copiarYt) return copiar(tituloYoutube(estado.videos.find((v) => v.id === copiarYt)), 'título copiado');
  if (copiarId) return copiar(textoPost(estado.videos.find((v) => v.id === copiarId)), 'legenda copiada');
  if (copiarPrompt) return copiar(estado.fila_imagens.find((i) => i.nome === copiarPrompt).prompt, 'prompt copiado. cole no gemini com a imagem base');
  if (salvarMetricas) {
    const metricas = {};
    document.querySelectorAll(`[data-m][data-id="${CSS.escape(salvarMetricas)}"]`).forEach((inp) => { if (inp.value) metricas[inp.dataset.m] = Number(inp.value); });
    return acao({ tipo: 'metricas', id: salvarMetricas, metricas }, 'views salvas');
  }
  if (a === 'responder') {
    const resposta = document.querySelector(`[data-resposta="${CSS.escape(id)}"]`).value.trim();
    if (!resposta) return avisar('escreva a resposta');
    return acao({ tipo: 'responder', id, resposta }, 'respondido, voltou pra produção');
  }
  if (a === 'descartar' && !confirm('descartar esse vídeo?')) return;
  if (a === 'produzir') {
    const campo = document.querySelector(`[data-direcao="${CSS.escape(id)}"]`);
    const direcao = campo ? campo.value : undefined;
    delete rascunhos[id];
    pautasAbertas.delete(id);
    return acao({ tipo: 'produzir', id, direcao }, direcao?.trim() ? 'foi pra fila com a sua direção' : 'foi pra fila');
  }
  if (a) {
    const mensagens = { produzir: 'foi pra fila', forcar: 'renderizando com avisos', aprovar: 'aprovado. agora é agendar', postado: 'boa. anota as views depois de 48 h', refazer_roteiro: 'refazendo o roteiro', renderizar_de_novo: 'renderizando de novo com a edição nova', descartar: 'descartado' };
    return acao({ tipo: a, id }, mensagens[a]);
  }
});

// conectar o youtube: salva o cliente no .env e vai pro login do Google
$('#yt-salvar').addEventListener('click', async () => {
  const r = await fetch('/api/acao', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tipo: 'youtube_salvar', clientId: $('#yt-id').value, segredo: $('#yt-segredo').value }) });
  if (!r.ok) return avisar((await r.json().catch(() => ({}))).erro ?? 'não salvou');
  location.href = '/youtube/conectar';
});

// conectar o instagram pelo painel
$('#ig-salvar').addEventListener('click', async () => {
  await acao({ tipo: 'instagram_conectar', token: $('#ig-token').value, appId: $('#ig-app-id').value, segredo: $('#ig-segredo').value }, 'salvo. testando, olha o log');
  $('#ig-token').value = ''; $('#ig-segredo').value = '';
});

// voz: ouvir uma frase e salvar o dicionário
$('#pronuncia').addEventListener('input', () => { $('#pronuncia').dataset.editado = '1'; });
$('#salvar-pronuncia').addEventListener('click', async () => {
  await acao({ tipo: 'pronuncia', texto: $('#pronuncia').value }, 'dicionário salvo. vale no próximo vídeo');
  delete $('#pronuncia').dataset.editado;
});
$('#ouvir').addEventListener('click', async () => {
  const botao = $('#ouvir');
  botao.disabled = true;
  botao.textContent = 'gerando…';
  try {
    if ($('#pronuncia').dataset.editado) {
      await acao({ tipo: 'pronuncia', texto: $('#pronuncia').value });
      delete $('#pronuncia').dataset.editado;
    }
    const resp = await fetch('/api/falar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto: $('#frase-teste').value, emocao: $('#emocao-teste').value }) });
    const r = await resp.json();
    if (!resp.ok) return avisar(`erro: ${r.erro}`);
    $('#falado-teste').textContent = `a voz leu: "${r.falado}"`;
    $('#audio-teste').src = `/arquivo/${r.arquivo}?t=${Date.now()}`;
    $('#audio-teste').play();
  } finally {
    botao.disabled = false;
    botao.textContent = 'ouvir';
  }
});

// agenda: marcar rede, colar link, mudar horário
document.addEventListener('change', (e) => {
  const d = e.target.dataset ?? {};
  if (d.feito) return acao({ tipo: 'postagem', id: d.id, plataforma: d.feito, feito: e.target.checked }, e.target.checked ? `${d.feito}: marcado` : `${d.feito}: desmarcado`);
  if (d.link) return acao({ tipo: 'postagem', id: d.id, plataforma: d.link, link: e.target.value }, 'link salvo. o analista vai ler os números');
  if (d.reagendar) return acao({ tipo: 'reagendar', id: d.reagendar, para: e.target.value }, 'horário mudado');
});

document.addEventListener('toggle', (e) => {
  const id = e.target.dataset?.pauta;
  if (!id) return;
  if (e.target.open) pautasAbertas.add(id); else pautasAbertas.delete(id);
}, true);
document.addEventListener('input', (e) => {
  if (e.target.dataset.direcao) rascunhos[e.target.dataset.direcao] = e.target.value;
});
document.addEventListener('focusout', (e) => {
  const id = e.target.dataset?.direcao;
  if (id) fetch('/api/acao', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tipo: 'direcao', id, direcao: e.target.value }) });
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.imagem && el.files[0]) enviarArquivo('imagem', el.dataset.imagem, el.files[0]);
  if (el.dataset.gravacao && el.files[0]) enviarArquivo('gravacao', el.dataset.gravacao, el.files[0]);
});

// arrastar e soltar imagens na fila
document.addEventListener('dragover', (e) => {
  const zona = e.target.closest('[data-soltar]');
  if (!zona) return;
  e.preventDefault();
  zona.classList.add('em-cima');
});
document.addEventListener('dragleave', (e) => e.target.closest('[data-soltar]')?.classList.remove('em-cima'));
document.addEventListener('drop', (e) => {
  const zona = e.target.closest('[data-soltar]');
  if (!zona) return;
  e.preventDefault();
  zona.classList.remove('em-cima');
  const arquivo = e.dataTransfer.files[0];
  if (arquivo) enviarArquivo('imagem', zona.dataset.soltar, arquivo);
});

$('#form-clipe').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = $('#link-clipe').value.trim();
  if (!url) return avisar('cole um link');
  $('#link-clipe').value = '';
  acao({ tipo: 'adicionar_clipe', url }, 'clipe adicionado');
});

$('#form-comando').addEventListener('submit', (e) => {
  e.preventDefault();
  const texto = $('#texto-comando').value.trim();
  if (!texto) return avisar('escreva o que você quer');
  $('#texto-comando').value = '';
  acao({ tipo: 'comando', texto }, 'entendido. produzindo');
});
$('#texto-comando').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#form-comando').requestSubmit();
});

$('#aprovar-sozinho').addEventListener('change', (e) => acao({ tipo: 'aprovar_sozinho', ligado: e.target.checked }, e.target.checked ? 'inventados vão direto pra agenda' : 'tudo passa por você de novo'));
$('#autopiloto').addEventListener('change', (e) => acao({ tipo: 'autopiloto', ligado: e.target.checked }, e.target.checked ? 'piloto automático ligado' : 'piloto automático desligado'));
$('#links').addEventListener('input', () => { $('#links').dataset.editado = '1'; });
$('#salvar-links').addEventListener('click', () => {
  delete $('#links').dataset.editado;
  acao({ tipo: 'salvar_links', texto: $('#links').value }, 'links salvos');
});
$('#fechar-player').addEventListener('click', () => { $('#video-player').pause(); $('#player').close(); });

function trocarAba(nome) {
  document.querySelectorAll('.aba').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === nome));
  document.querySelectorAll('.painel').forEach((p) => p.classList.toggle('ativo', p.id === `aba-${nome}`));
}

// log ao vivo
const fonte = new EventSource('/api/eventos');
fonte.onmessage = (e) => {
  const log = $('#log');
  const noFim = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
  log.textContent += `${JSON.parse(e.data)}\n`;
  if (noFim) log.scrollTop = log.scrollHeight;
};

atualizar();
setInterval(atualizar, 2500);
