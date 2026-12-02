// Editor de diálogo: segunda passada em todo roteiro (narrado e esquete).
// Lê as falas "em voz alta" e reescreve o que soa robótico ou não conversa com a fala anterior.
// Nunca muda a história nem os campos técnicos; se algo der errado, devolve o roteiro original.
import fs from 'node:fs';
import { caminho } from './util.mjs';
import { perguntarClaude, extrairJson } from './claude.mjs';

const palavras = (r) => (r.falas ?? []).reduce((s, f) => s + String(f.texto ?? '').replace(/[{}]/g, '').split(/\s+/).filter(Boolean).length, 0);

export async function lapidarDialogo(roteiro, { tipo = 'narrado', contexto = '' } = {}) {
  if (!Array.isArray(roteiro?.falas) || roteiro.falas.length < 3) return roteiro;
  const sistema = fs.readFileSync(caminho('prompts', 'editor-dialogo.md'), 'utf8');
  const pedido = [
    `TIPO: ${tipo === 'esquete' ? 'ESQUETE (vários personagens conversando)' : 'NARRADO (o devputo contando o caso sozinho)'}`,
    contexto ? `CONTEXTO DA PAUTA (fatos que não podem mudar): ${contexto}` : '',
    'ROTEIRO:',
    JSON.stringify(roteiro, null, 2),
  ].filter(Boolean).join('\n\n');
  console.log('🗣️  Editor de diálogo: lendo em voz alta...');
  try {
    const r = extrairJson(await perguntarClaude(sistema, pedido));
    const novo = r.roteiro;
    const minimo = tipo === 'esquete' ? 6 : 4;
    if (!Array.isArray(novo?.falas) || novo.falas.length < minimo) throw new Error('voltou sem falas');
    if (novo.falas.some((f) => !f?.texto)) throw new Error('fala sem texto');
    if (palavras(novo) > palavras(roteiro) * 1.1 + 14) throw new Error(`ficou mais longo (${palavras(roteiro)} → ${palavras(novo)} palavras)`);
    if (tipo === 'esquete' && novo.falas.length > 22) throw new Error('falas demais');
    for (const m of (r.mudancas ?? []).slice(0, 6)) console.log(`   · ${m}`);
    console.log(`   ${roteiro.falas.length} → ${novo.falas.length} falas, ${palavras(roteiro)} → ${palavras(novo)} palavras`);
    return { ...roteiro, ...novo, id: roteiro.id, pauta: roteiro.pauta, editor_dialogo: (r.mudancas ?? []).slice(0, 8) };
  } catch (erro) {
    console.warn(`   ⚠️  editor de diálogo falhou (${erro.message}); segue o roteiro como estava`);
    return roteiro;
  }
}
