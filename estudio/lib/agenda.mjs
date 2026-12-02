// Agendador: distribui os vídeos aprovados nos horários de postagem e controla
// em quais plataformas cada um já foi agendado/postado.
import fs from 'node:fs';
import { caminho, lerConfig, lerJson } from './util.mjs';
import { lerEstado, salvarEstado } from './producao.mjs';

export const PLATAFORMAS = {
  tiktok: { nome: 'tiktok', abrir: 'https://www.tiktok.com/tiktokstudio/upload' },
  instagram: { nome: 'instagram', abrir: 'https://business.facebook.com/latest/composer' },
  youtube: { nome: 'youtube', abrir: 'https://studio.youtube.com' },
};

export function configPostagem() {
  const c = lerConfig().postagem ?? {};
  return {
    horarios: c.horarios ?? ['12:07', '19:13'],
    plataformas: (c.plataformas ?? Object.keys(PLATAFORMAS)).filter((p) => PLATAFORMAS[p]),
  };
}

// "2026-11-22T19:13" no horário do PC (sem fuso: é o que você digita nos agendadores).
const doisDigitos = (n) => String(n).padStart(2, '0');
export function dataLocal(d) {
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}T${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

const pendente = (v) => v.status === 'aprovado';

// ---------- horários a partir da meta diária ----------
// A meta (o "−/+" do painel) diz quantos vídeos por dia. Os horários do config viram a janela do dia
// (do primeiro ao último). Se a meta é igual à quantidade de horários do config, usa eles mesmos;
// senão, espalha a meta por igual na janela, em horas cheias ou meias.
const paraMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const meiaHora = (m) => Math.round(m / 30) * 30;
function espalhar(n, ini, fim) {
  if (n <= 0 || ini > fim) return [];
  if (n === 1) return [meiaHora(ini)];
  return [...new Set(Array.from({ length: n }, (_, i) => meiaHora(ini + ((fim - ini) * i) / (n - 1))))];
}
export function metaDiaria() {
  const arq = caminho('producao', 'painel.json');
  const meta = fs.existsSync(arq) ? lerJson(arq).meta : null;
  return Math.max(1, Number(meta ?? lerConfig().meta_diaria ?? 2));
}
function horariosDoDia(meta, horarios) {
  const h = [...horarios].sort();
  if (meta === h.length) return h.map(paraMin);
  return espalhar(meta, paraMin(h[0]), paraMin(h.at(-1)));
}
const noDia = (data, min) => new Date(data.getFullYear(), data.getMonth(), data.getDate(), Math.floor(min / 60), min % 60);

// Hoje se adapta à hora atual: o que falta da meta (descontando o que já saiu ou já tem horário hoje)
// é espalhado entre agora (+30 min) e o fim da janela. Ex.: meta 8, 14:40, 2 já postados e 3 marcados
// → mais 3 horários na tarde/noite. Se o dia já acabou, fica pra amanhã.
function vagasDeHoje(meta, horarios, estado, minimo) {
  const hoje = dataLocal(new Date()).slice(0, 10);
  const dataDe = (v) => (v.status === 'postado' ? v.postado_em : pendente(v) ? v.agendado_para : null);
  const deHoje = estado.videos.filter((v) => dataDe(v)?.startsWith(hoje));
  const faltam = meta - deHoje.length;
  if (faltam <= 0) return [];
  const fim = paraMin([...horarios].sort().at(-1));
  const agora = new Date(minimo);
  // nunca antes do primeiro horário da janela (de madrugada, o "agora" seria 04:00)
  const ini = Math.max(Math.ceil((agora.getHours() * 60 + agora.getMinutes()) / 30) * 30, paraMin([...horarios].sort()[0]));
  // continua depois do último vídeo de hoje (pra não colar nele); se ainda não teve nenhum, começa agora
  const ultimo = deHoje.map((v) => paraMin(dataDe(v).slice(11))).sort((a, b) => a - b).at(-1);
  const livres = ultimo == null
    ? espalhar(faltam, ini, fim)
    : espalhar(faltam + 1, Math.max(ultimo, ini - 60), fim).slice(1).filter((m) => m >= ini);
  return livres.slice(0, faltam).map((m) => dataLocal(noDia(new Date(), m)));
}

// Quando a meta muda: tira o horário dos aprovados que ainda não saíram em nenhuma rede, pra redistribuir.
export function replanejarAgenda() {
  const estado = lerEstado();
  const minimo = dataLocal(new Date(Date.now() + 30 * 60_000));
  for (const v of estado.videos) {
    if (pendente(v) && v.agendado_para >= minimo && !Object.values(v.postagens ?? {}).some((p) => p.feito)) delete v.agendado_para;
  }
  salvarEstado(estado);
  organizarAgenda();
}

// Dá horário pros aprovados que ainda não têm. Tendência vai primeiro (assunto em alta esfria rápido),
// depois intercala com os gerais. Nunca usa um horário que já passou (com 30 min de folga pra você agendar).
// Horário fora da janela do dia (ex.: 04:00 quando a janela é 08:00–21:00) não vale.
export function foraDaJanela(s, horarios = configPostagem().horarios) {
  if (!s) return false;
  const h = [...horarios].sort();
  const m = paraMin(s.slice(11, 16));
  return m < paraMin(h[0]) || m > paraMin(h.at(-1));
}

export function organizarAgenda() {
  const estado = lerEstado();
  // vídeo que caiu fora da janela (e você não escolheu esse horário na mão) volta pra fila;
  // se já subiu pro youtube, o servidor reagenda lá também
  let corrigiu = false;
  for (const v of estado.videos) {
    if (pendente(v) && !v.horario_manual && foraDaJanela(v.agendado_para) && !v.postagens?.instagram?.feito) {
      delete v.agendado_para;
      if (v.postagens?.youtube?.link) v.reagendar_youtube = true;
      corrigiu = true;
    }
  }
  if (corrigiu) salvarEstado(estado);
  // saiu em todas as redes ativas (ex.: depois de desativar o tiktok)? vai pra "postados"
  const { plataformas } = configPostagem();
  let promoveu = false;
  for (const v of estado.videos) {
    if (pendente(v) && plataformas.length && plataformas.every((p) => v.postagens?.[p]?.feito)) {
      v.status = 'postado'; v.postado_em = v.agendado_para ?? dataLocal(new Date()); promoveu = true;
    }
  }
  if (promoveu) salvarEstado(estado);
  const { horarios } = configPostagem();
  const minimo = dataLocal(new Date(Date.now() + 30 * 60_000));
  const antes = JSON.stringify(estado.videos.map((v) => v.agendado_para ?? null));
  const ocupados = new Set(estado.videos.filter((v) => pendente(v) && v.agendado_para).map((v) => v.agendado_para));

  // horário que passou há mais de 6 h sem nada postado: volta pra fila
  const vencido = dataLocal(new Date(Date.now() - 6 * 3_600_000));
  for (const v of estado.videos) {
    if (pendente(v) && v.agendado_para && v.agendado_para < vencido && !Object.values(v.postagens ?? {}).some((p) => p.feito)) {
      ocupados.delete(v.agendado_para);
      delete v.agendado_para;
    }
  }

  const semHorario = estado.videos.filter((v) => pendente(v) && !v.agendado_para)
    .sort((a, b) => Number(Boolean(b.tendencia)) - Number(Boolean(a.tendencia)) || (a.atualizado_em ?? '').localeCompare(b.atualizado_em ?? ''));
  const salvarSeMudou = () => { if (JSON.stringify(estado.videos.map((v) => v.agendado_para ?? null)) !== antes) salvarEstado(estado); };
  if (!semHorario.length) return salvarSeMudou();

  // intercala: tendência, geral, tendência... (sem deixar ninguém de fora)
  const tend = semHorario.filter((v) => v.tendencia);
  const geral = semHorario.filter((v) => !v.tendencia);
  const ordem = [];
  while (tend.length || geral.length) {
    if (tend.length) ordem.push(tend.shift());
    if (geral.length) ordem.push(geral.shift());
  }

  const meta = metaDiaria();
  const base = horariosDoDia(meta, horarios);
  const usar = (s) => { const v = ordem.shift(); v.agendado_para = s; ocupados.add(s); };
  for (const s of vagasDeHoje(meta, horarios, estado, minimo)) if (ordem.length && !ocupados.has(s)) usar(s);
  const hoje = new Date();
  for (let d = 1; d < 60 && ordem.length; d++) {
    const dia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + d);
    const doDia = dataLocal(dia).slice(0, 10);
    let livresNoDia = meta - [...ocupados].filter((s) => s.startsWith(doDia)).length;
    for (const m of base) {
      if (!ordem.length || livresNoDia <= 0) break;
      const s = dataLocal(noDia(dia, m));
      if (ocupados.has(s)) continue;
      usar(s);
      livresNoDia--;
    }
  }
  salvarSeMudou();
}

// Marca uma plataforma como agendada/postada (e guarda o link, que o analista usa).
// Quando todas as plataformas estão feitas, o vídeo vai pra "postados".
export function marcarPostagem(id, plataforma, { feito, link } = {}) {
  const estado = lerEstado();
  const v = estado.videos.find((x) => x.id === id);
  if (!v || !PLATAFORMAS[plataforma]) return;
  v.postagens ??= {};
  const atual = v.postagens[plataforma] ?? {};
  v.postagens[plataforma] = {
    ...atual,
    ...(feito !== undefined ? { feito: Boolean(feito) } : {}),
    ...(link !== undefined ? { link: String(link).trim() } : {}),
  };
  if (link && String(link).trim()) v.postagens[plataforma].feito = true;
  const { plataformas } = configPostagem();
  if (v.status === 'aprovado' && plataformas.every((p) => v.postagens[p]?.feito)) {
    v.status = 'postado';
    v.postado_em = v.agendado_para ?? dataLocal(new Date());
  }
  // desmarcou uma rede de um vídeo que já tinha ido pra "postados": volta pra fila
  if (v.status === 'postado' && feito === false) {
    v.status = 'aprovado';
    delete v.postado_em;
    if (plataforma === 'instagram') v.tentativas_instagram = 0;
  }
  v.atualizado_em = new Date().toISOString();
  salvarEstado(estado);
}

export function reagendar(id, para) {
  const estado = lerEstado();
  const v = estado.videos.find((x) => x.id === id);
  if (!v) return;
  if (para && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(para)) { v.agendado_para = para; v.horario_manual = true; }
  else { delete v.agendado_para; delete v.horario_manual; }
  salvarEstado(estado);
}

// Botão "espalhar no resto de hoje": pega os aprovados que ainda não saíram em nenhuma rede e
// distribui por igual entre agora (+30 min) e o fim da janela do dia (último horário do config).
export function comprimirHoje() {
  const estado = lerEstado();
  const { horarios } = configPostagem();
  const fim = paraMin([...horarios].sort().at(-1));
  const agora = new Date(Date.now() + 30 * 60_000);
  // nunca antes do primeiro horário da janela (de madrugada, o "agora" seria 04:00)
  const ini = Math.max(Math.ceil((agora.getHours() * 60 + agora.getMinutes()) / 30) * 30, paraMin([...horarios].sort()[0]));
  // o que o painel ainda vai postar no insta (o youtube, se já subiu, é reagendado lá pelo servidor)
  const fila = estado.videos
    .filter((v) => pendente(v) && !v.postagens?.instagram?.feito)
    .sort((a, b) => (a.agendado_para ?? '9').localeCompare(b.agendado_para ?? '9'));
  if (!fila.length) throw new Error('nenhum vídeo na fila pra espalhar');
  if (agora.getDate() !== new Date().getDate() || ini > fim) throw new Error(`o dia de postagem já acabou (vai até ${[...horarios].sort().at(-1)})`);
  // intervalo igual entre eles; se não couber em meia em meia hora, o que sobrar fica pra depois
  const n = Math.min(fila.length, Math.floor((fim - ini) / 30) + 1);
  const passo = n > 1 ? (fim - ini) / (n - 1) : 0;
  const hoje = new Date();
  const feitos = [];
  fila.slice(0, n).forEach((v, i) => {
    const m = Math.round((ini + passo * i) / 5) * 5; // de 5 em 5 min, intervalo igual de verdade
    v.agendado_para = dataLocal(noDia(hoje, m));
    feitos.push(v.agendado_para.slice(11));
  });
  for (const v of fila.slice(n)) if (!v.postagens?.youtube?.feito) delete v.agendado_para; // o resto vai pros próximos dias
  salvarEstado(estado);
  organizarAgenda();
  return { horarios: feitos, sobrou: fila.length - n, mudados: fila.slice(0, n).map((v) => v.id) };
}
