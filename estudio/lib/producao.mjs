// Estado da produção: a lista de vídeos e em que etapa cada um está.
// Tudo fica em producao/estado.json, que o painel lê.
//
// Etapas de um vídeo:
//   pauta → roteiro → renderizando → pra_aprovar → aprovado → postado
//   (esperando_voce quando falta imagem, gravação ou resposta; erro; descartado)
import fs from 'node:fs';
import { caminho, lerJson, salvarJson } from './util.mjs';

const ARQUIVO = caminho('producao', 'estado.json');

function vazio() {
  return { videos: [], fila_imagens: [], ultima_busca_commits: null };
}

export function lerEstado() {
  if (!fs.existsSync(ARQUIVO)) return vazio();
  try {
    return { ...vazio(), ...lerJson(ARQUIVO) };
  } catch {
    return vazio();
  }
}

export function salvarEstado(estado) {
  salvarJson(ARQUIVO, estado);
}

export function acharVideo(id) {
  return lerEstado().videos.find((v) => v.id === id) ?? null;
}

// Cria ou atualiza um vídeo. Guarda o histórico de etapas com horário.
export function atualizarVideo(id, mudancas) {
  const estado = lerEstado();
  let video = estado.videos.find((v) => v.id === id);
  const agora = new Date().toISOString();
  if (!video) {
    video = { id, criado_em: agora, historico: [] };
    estado.videos.push(video);
  }
  Object.assign(video, mudancas, { atualizado_em: agora });
  if (mudancas.status) (video.historico ??= []).push({ status: mudancas.status, em: agora });
  salvarEstado(estado);
  return video;
}

// Registra uma pauta nova sem mexer em vídeos que já existem.
export function registrarPauta(pauta, arquivo) {
  if (acharVideo(pauta.id)) return false;
  atualizarVideo(pauta.id, {
    status: 'pauta',
    titulo: pauta.titulo ?? `${pauta.projeto}: ${pauta.commit?.mensagem ?? ''}`.trim(),
    origem: pauta.origem ?? 'real',
    tipo: pauta.tipo_historia ?? null,
    pontos: pauta.pontos ?? null,
    precisa_gravacao: Boolean(pauta.precisa_gravacao),
    pauta_arquivo: arquivo,
  });
  return true;
}

// Coloca uma expressão na fila pra você gerar no app do Gemini.
export function pedirImagem(nome, descricao, videoId) {
  const estado = lerEstado();
  let item = estado.fila_imagens.find((i) => i.nome === nome);
  if (!item) {
    item = { nome, descricao, videos: [], pedido_em: new Date().toISOString() };
    estado.fila_imagens.push(item);
  }
  if (!item.videos.includes(videoId)) item.videos.push(videoId);
  salvarEstado(estado);
}

// Quando a imagem chega, tira da fila e devolve os vídeos que esperavam por ela pra produção.
export function imagemEntregue(nome) {
  const estado = lerEstado();
  const item = estado.fila_imagens.find((i) => i.nome === nome);
  estado.fila_imagens = estado.fila_imagens.filter((i) => i.nome !== nome);
  salvarEstado(estado);
  for (const id of item?.videos ?? []) liberarSeResolvido(id);
}

// Se um vídeo em "esperando_voce" não tem mais pendência de imagem, volta pra fila de render.
export function liberarSeResolvido(id) {
  const estado = lerEstado();
  const video = estado.videos.find((v) => v.id === id);
  if (!video || video.status !== 'esperando_voce' || video.aguarda_ok_esquete) return;
  const aindaFalta = estado.fila_imagens.some((i) => i.videos.includes(id));
  if (!aindaFalta && !(video.gravacoes_faltando ?? []).length && !video.pergunta) {
    atualizarVideo(id, { status: 'roteiro', pendencias: [] });
  }
}

export function contarProntosHoje() {
  const hoje = new Date().toDateString();
  return lerEstado().videos.filter((v) =>
    (v.historico ?? []).some((h) => h.status === 'pra_aprovar' && new Date(h.em).toDateString() === hoje)).length;
}
