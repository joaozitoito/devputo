// Fala com o Claude. Sem custo extra: usa o Claude Code ("claude -p") com a sua assinatura.
// Se um dia você colocar ANTHROPIC_API_KEY no .env, ele usa a API no lugar.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { caminho, carregarEnv, lerConfig } from './util.mjs';

carregarEnv();

function viaClaudeCode(sistema, pedido) {
  return new Promise((resolve, reject) => {
    // O prompt de sistema vai junto no texto pra não depender de flags da versão instalada.
    const entrada = `${sistema}\n\n---\n\n${pedido}`;
    const filho = spawn('claude', ['-p', '--output-format', 'text'], { shell: process.platform === 'win32' });
    let saida = '';
    let erro = '';
    filho.stdout.on('data', (d) => { saida += d; });
    filho.stderr.on('data', (d) => { erro += d; });
    filho.on('error', () => reject(new Error('Não achei o Claude Code. Instale e faça login: npm install -g @anthropic-ai/claude-code e depois rode "claude" uma vez.')));
    filho.on('close', (codigo) => {
      if (codigo !== 0) return reject(new Error(`O Claude Code falhou (código ${codigo}). ${erro.trim() || 'Pode ser o limite de uso da assinatura; tente mais tarde.'}`));
      resolve(saida);
    });
    filho.stdin.on('error', () => {}); // se o Claude fechar antes de ler tudo, o erro aparece no 'close'
    filho.stdin.end(entrada);
  });
}

async function viaApi(sistema, pedido) {
  const config = lerConfig();
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: config.modelo_claude ?? 'claude-sonnet-5-5', max_tokens: 8000, system: sistema, messages: [{ role: 'user', content: pedido }] }),
  });
  if (!resp.ok) throw new Error(`API do Claude respondeu ${resp.status}: ${await resp.text()}`);
  const dados = await resp.json();
  return dados.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

// Mesmo pedido, mas o Claude também OLHA imagens (frames do vídeo, por exemplo).
// No Claude Code ele abre os arquivos com a ferramenta Read; na API vão como imagem.
export async function perguntarClaudeComImagens(sistema, pedido, imagens) {
  if (process.env.ANTHROPIC_API_KEY) {
    const config = lerConfig();
    const conteudo = [
      ...imagens.map((arq) => ({ type: 'image', source: { type: 'base64', media_type: arq.endsWith('.png') ? 'image/png' : 'image/jpeg', data: fs.readFileSync(arq).toString('base64') } })),
      { type: 'text', text: pedido },
    ];
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: config.modelo_claude ?? 'claude-sonnet-5-5', max_tokens: 4000, system: sistema, messages: [{ role: 'user', content: conteudo }] }),
    });
    if (!resp.ok) throw new Error(`API do Claude respondeu ${resp.status}: ${await resp.text()}`);
    return (await resp.json()).content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  }
  const lista = imagens.map((a, i) => `${i + 1}. ${a}`).join('\n');
  return new Promise((resolve, reject) => {
    const entrada = `${sistema}\n\n---\n\nAntes de responder, abra e OLHE estas imagens com a ferramenta Read (são frames do vídeo):\n${lista}\n\n${pedido}`;
    const filho = spawn('claude', ['-p', '--output-format', 'text', '--allowedTools', 'Read'], { shell: process.platform === 'win32', cwd: caminho() });
    let saida = '';
    let erro = '';
    filho.stdout.on('data', (d) => { saida += d; });
    filho.stderr.on('data', (d) => { erro += d; });
    filho.on('error', () => reject(new Error('Não achei o Claude Code.')));
    filho.on('close', (codigo) => (codigo === 0 ? resolve(saida) : reject(new Error(`O Claude Code falhou (código ${codigo}). ${erro.trim()}`))));
    filho.stdin.on('error', () => {});
    filho.stdin.end(entrada);
  });
}

export async function perguntarClaude(sistema, pedido) {
  return process.env.ANTHROPIC_API_KEY ? viaApi(sistema, pedido) : viaClaudeCode(sistema, pedido);
}

export function extrairJson(texto) {
  const ini = texto.indexOf('{');
  const fim = texto.lastIndexOf('}');
  if (ini < 0 || fim < 0) throw new Error(`A resposta não veio em JSON:\n${texto.slice(0, 400)}`);
  return JSON.parse(texto.slice(ini, fim + 1));
}

// O playbook da concorrência entra em todo pedido de pauta e roteiro.
// Playbook (o que funciona na concorrência) + aprendizados (o que funcionou nos SEUS vídeos).
// Os aprendizados vêm por último porque valem mais: são dados do próprio perfil.
export function lerPlaybook() {
  const ler = (nome) => (fs.existsSync(caminho('producao', nome)) ? fs.readFileSync(caminho('producao', nome), 'utf8').trim() : '');
  const playbook = ler('playbook.md');
  const aprendizados = ler('aprendizados.md');
  return [playbook, aprendizados ? `## APRENDIZADOS DOS VÍDEOS DO PRÓPRIO DEVPUTO (prioridade sobre o resto)\n${aprendizados}` : ''].filter(Boolean).join('\n\n');
}

// Regras que o analista tira dos números do perfil (producao/regras.json). Diferente do texto dos
// aprendizados, isto é aplicado À RISCA: vai no topo do pedido de cada agente como obrigação.
export function lerRegras() {
  const arq = caminho('producao', 'regras.json');
  try { return fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : null; } catch { return null; }
}
export function blocoRegras(alvo = 'roteiro') {
  const r = lerRegras();
  if (!r) return '';
  const lista = (titulo, itens) => (itens?.length ? `${titulo}\n${itens.map((x) => `- ${x}`).join('\n')}` : '');
  const partes = [
    `REGRAS TIRADAS DOS NÚMEROS REAIS DO DEVPUTO (${r.videos ?? '?'} vídeos, confiança ${r.confianca ?? '?'}). SÃO OBRIGATÓRIAS:`,
    lista('PRIORIZE:', r.priorizar),
    lista('EVITE (trava em ~200 views):', r.evitar),
  ];
  if (alvo === 'roteiro' || alvo === 'critico') partes.push(lista('CAPA:', r.capa), lista('ROTEIRO:', r.roteiro));
  if (alvo === 'esquete' || alvo === 'critico') partes.push(lista('ESQUETES 3D (o que os números das esquetes ensinaram):', r.esquete));
  if (alvo === 'critico') partes.push('NOTA: pauta que cai em "EVITE" perde 3 pontos na nota geral; pauta em "PRIORIZE" ganha 2 (máximo 10).');
  return `${partes.filter(Boolean).join('\n')}\n`;
}
// O tema bate com algum "evitar"? (compara palavras-chave sem acento)
export function temaEvitado(tema) {
  const r = lerRegras();
  if (!r?.evitar?.length) return false;
  const norm = (x) => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const t = norm(tema);
  // todas as palavras importantes do item têm que aparecer no tema (item curto = palavra-chave)
  return r.evitar.some((e) => {
    const palavras = norm(e).split(/[^a-z0-9-]+/).filter((w) => w.length >= 4);
    return palavras.length > 0 && palavras.length <= 4 && palavras.every((w) => t.includes(w));
  });
}
