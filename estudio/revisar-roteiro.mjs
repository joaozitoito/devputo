// Revisor: antes de renderizar de novo, aplica no roteiro o que o crítico apontou
// e as instruções que você escreveu (as duas coisas são opcionais).
// Mexe só no que precisa: o resto do roteiro (e a pauta) continua igual.
//
// Uso:  node estudio/revisar-roteiro.mjs <id> ["instruções do João"] [--sem-critica]
import fs from 'node:fs';
import { caminho, lerJson, salvarJson } from './lib/util.mjs';
import { perguntarClaude, extrairJson } from './lib/claude.mjs';
import { acharVideo, atualizarVideo } from './lib/producao.mjs';

const [id, ...resto] = process.argv.slice(2);
const semCritica = resto.includes('--sem-critica');
const instrucoes = resto.filter((a) => a !== '--sem-critica').join(' ').trim();
const v = acharVideo(id);
const arq = caminho('roteiros', `${id}.json`);
if (!v || !fs.existsSync(arq)) {
  console.error('❌ esse vídeo não tem roteiro pra revisar');
  process.exit(1);
}

const critica = semCritica ? null : (v.critica ?? v.ultima_critica);
const problemas = critica?.problemas ?? [];
if (!problemas.length && !instrucoes) {
  console.log('ℹ️  nada pra mudar no roteiro (sem crítica e sem instruções): só renderiza de novo');
  process.exit(0);
}

const roteiro = lerJson(arq);
const sistema = `Você revisa roteiros do devputo (dev brasileiro puto, humor de programação, vídeo curto vertical).
Você recebe o roteiro em JSON, os problemas que o crítico apontou depois de assistir o vídeo e, às vezes, instruções do dono do canal.
Regras:
- As instruções do dono valem mais que o crítico. Se elas se contradizem, siga o dono.
- Mude SÓ o necessário pra resolver os problemas. O que não foi citado fica igual, palavra por palavra.
- Mantenha o formato exato das falas (texto, emocao, cena, sfx, pausa_antes...), o tom puto, os palavrões entre chaves e os CAPS.
- Se o problema é visual (cena quebrada, cartão de aviso, texto cortado), troque a "cena" daquela fala por uma que funcione.
- Se o problema é o gancho ou o loop, reescreva a primeira e a última fala e atualize "checagem_loop".
- Não invente fato novo sobre pessoa, empresa ou ferramenta real.
Responda SÓ com JSON: {"mudancas": ["o que você mudou, em 1 linha cada"], "roteiro": { ...o roteiro inteiro revisado... }}`;

const pedido = [
  'ROTEIRO ATUAL:',
  '```json',
  JSON.stringify(roteiro, null, 2),
  '```',
  problemas.length ? `\nO CRÍTICO DEU ${critica.nota}/10 (${critica.resumo ?? ''}). PROBLEMAS:\n${problemas.map((p, i) => `${i + 1}. ${p}`).join('\n')}` : '',
  instrucoes ? `\nINSTRUÇÕES DO DONO DO CANAL (prioridade):\n${instrucoes}` : '',
].join('\n');

console.log(`🩹 Revisando o roteiro de "${v.titulo ?? id}"${problemas.length ? ` com ${problemas.length} pontos do crítico` : ''}${instrucoes ? ' e as suas instruções' : ''}...`);
try {
  const r = extrairJson(await perguntarClaude(sistema, pedido));
  const novo = r.roteiro;
  if (!Array.isArray(novo?.falas) || novo.falas.length < 3) throw new Error('a revisão veio sem falas');
  // guarda a versão anterior, pra dar pra voltar
  salvarJson(caminho('roteiros', `${id}.antes-da-revisao.json`), roteiro);
  salvarJson(arq, { ...roteiro, ...novo, id: roteiro.id, pauta: roteiro.pauta });
  atualizarVideo(id, {
    falas: novo.falas.length,
    revisoes: [...(v.revisoes ?? []), { em: new Date().toISOString(), instrucoes: instrucoes || null, critica_nota: critica?.nota ?? null, mudancas: (r.mudancas ?? []).slice(0, 8) }],
  });
  for (const m of r.mudancas ?? []) console.log(`   · ${m}`);
  console.log('✅ roteiro revisado. agora renderiza.');
} catch (erro) {
  console.error(`⚠️  não consegui revisar (${erro.message}); renderiza com o roteiro como estava`);
}
