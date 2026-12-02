// Agente roteirista: transforma uma pauta em roteiro JSON na voz do devputo.
//
// Uso:  npm run roteiro -- pautas/<arquivo>.json
import fs from 'node:fs';
import path from 'node:path';
import { caminho, lerJson, salvarJson, listarExpressoes, listarGravacoes, listarArtes, lerConfig } from './lib/util.mjs';
import { perguntarClaude, extrairJson, lerPlaybook, blocoRegras } from './lib/claude.mjs';
import { atualizarVideo, registrarPauta, lerEstado } from './lib/producao.mjs';
import { lapidarDialogo } from './lib/editor-dialogo.mjs';

const arquivoPauta = process.argv[2];
if (!arquivoPauta || !fs.existsSync(arquivoPauta)) {
  console.error('Uso: npm run roteiro -- pautas/<arquivo>.json');
  process.exit(1);
}

const pauta = lerJson(arquivoPauta);
registrarPauta(pauta, path.relative(caminho(), path.resolve(arquivoPauta)));
// Esquete 3D (dev x Codex x Claude) tem roteirista próprio.
if (pauta.formato === 'esquete') {
  const { escreverEsquete } = await import('./esquete-roteiro.mjs');
  await escreverEsquete(arquivoPauta);
  process.exit(0);
}
const sistema = fs.readFileSync(caminho('prompts', 'roteirista.md'), 'utf8');
const playbook = lerPlaybook();

// Teste de duração: alterna vídeos curtos e médios pra descobrir qual rende mais no perfil.
// "duracao": { "modo": "testar" | "curto" | "medio" } no estudio.config.json.
const ALVOS = {
  curto: { nome: 'curto', segundos: '25 a 35', palavras: 75, falas: 9, trava: 80 },
  medio: { nome: 'médio', segundos: '40 a 50', palavras: 100, falas: 11, trava: 110 },
};
function escolherAlvo() {
  const modo = lerConfig().duracao?.modo ?? 'testar';
  if (ALVOS[modo]) return ALVOS[modo];
  const ultimo = lerEstado().videos.filter((v) => v.duracao_alvo && v.id !== pauta.id).sort((a, b) => (b.atualizado_em ?? '').localeCompare(a.atualizado_em ?? ''))[0];
  return ultimo?.duracao_alvo === 'curto' ? ALVOS.medio : ALVOS.curto;
}
const alvo = escolherAlvo();
atualizarVideo(pauta.id, { duracao_alvo: alvo.nome === 'curto' ? 'curto' : 'medio' });

// Lições do crítico: o que ele vem reclamando nos últimos vídeos (as notas mais baixas da régua
// e os problemas mais recentes) entra no pedido, pra não repetir o mesmo erro.
function licoesDoCritico() {
  const criticas = lerEstado().videos
    .map((v) => v.critica ?? v.ultima_critica)
    .filter((c) => c?.em)
    .sort((a, b) => b.em.localeCompare(a.em))
    .slice(0, 10);
  if (criticas.length < 2) return '';
  const somas = {};
  for (const c of criticas) for (const [k, n] of Object.entries(c.notas ?? {})) (somas[k] ??= []).push(Number(n) || 0);
  const medias = Object.entries(somas).map(([k, ns]) => [k, ns.reduce((a, b) => a + b, 0) / ns.length]).sort((a, b) => a[1] - b[1]);
  const fracos = medias.slice(0, 3).map(([k, m]) => `${k} ${m.toFixed(1)}/10`).join(', ');
  const geral = criticas.reduce((a, c) => a + (c.nota ?? 0), 0) / criticas.length;
  const problemas = [...new Set(criticas.flatMap((c) => c.problemas ?? []))].slice(0, 6);
  return [
    `LIÇÕES DO CRÍTICO (ele assistiu os últimos ${criticas.length} vídeos; nota média ${geral.toFixed(1)}/10). Pontos mais fracos: ${fracos}.`,
    'Problemas que ele apontou recentemente (NÃO repita):',
    ...problemas.map((p) => `- ${p}`),
    '',
  ].join('\n');
}
const licoes = licoesDoCritico();

const pedido = [
  blocoRegras('roteiro'),
  playbook ? `PLAYBOOK DO NICHO (o que está funcionando, siga isto):\n${playbook}\n` : '',
  licoes,
  'PAUTA:',
  '```json',
  JSON.stringify(pauta, null, 2),
  '```',
  '',
  `EXPRESSÕES DISPONÍVEIS: ${listarExpressoes().join(', ') || '(nenhuma ainda)'}`,
  `GRAVAÇÕES DISPONÍVEIS: ${listarGravacoes().join(', ') || '(nenhuma ainda)'}`,
  `ARTES OFICIAIS DISPONÍVEIS: ${listarArtes().join(', ') || '(nenhuma)'}`,
  '',
  `DURAÇÃO DESTE VÍDEO (vale mais que a regra geral de duração): ${alvo.nome}, ${alvo.segundos} segundos: até ${alvo.falas} falas e NO MÁXIMO ${alvo.palavras} palavras somando tudo.`,
  '',
  'Escreva o roteiro.',
].join('\n');

console.log(`✍️  Escrevendo o roteiro de "${pauta.titulo ?? (pauta.commit ? `${pauta.projeto}: ${pauta.commit.mensagem}` : pauta.id)}"...`);
atualizarVideo(pauta.id, { status: 'roteirizando' });
let roteiro;
try {
  roteiro = extrairJson(await perguntarClaude(sistema, pedido));
} catch (erro) {
  atualizarVideo(pauta.id, { status: 'erro', erro: erro.message });
  console.error(`❌ ${erro.message}`);
  process.exit(1);
}

if (roteiro.pergunta) {
  atualizarVideo(pauta.id, { status: 'esperando_voce', pergunta: roteiro.pergunta, pendencias: [`responder: ${roteiro.pergunta}`] });
  console.log(`❓ O roteirista precisa de mais informação: ${roteiro.pergunta}`);
  process.exit(0);
}

// Segunda passada: o editor de diálogo faz as falas conversarem e soarem como gente (não robô).
roteiro = await lapidarDialogo(roteiro, { tipo: 'narrado', contexto: pauta.origem === 'real' || pauta.origem === 'ferramenta' ? `${pauta.titulo ?? ''} ${pauta.situacao ?? ''}`.slice(0, 600) : '' });

// Terceira passada: um editor olha só o gancho e a última fala e reescreve se o loop estiver fraco.
if (roteiro.falas?.length >= 3) {
  try {
    console.log('🪝 Conferindo o gancho e o loop...');
    const editor = fs.readFileSync(caminho('prompts', 'gancho.md'), 'utf8');
    const texto = roteiro.falas.map((f, i) => `${i + 1}. ${f.texto}`).join('\n');
    const r = extrairJson(await perguntarClaude(editor, `SITUAÇÃO: ${pauta.situacao ?? pauta.titulo ?? ''}\n\nROTEIRO:\n${texto}`));
    const ultima = roteiro.falas[roteiro.falas.length - 1];
    if (r.nota < 8 && r.gancho && r.ultima_fala) {
      console.log(`   nota ${r.nota}: ${r.problema}`);
      console.log(`   antes: ${ultima.texto} → ${roteiro.falas[0].texto}`);
      roteiro.falas[0].texto = r.gancho;
      ultima.texto = r.ultima_fala;
      delete ultima.pausa_antes;
      delete ultima.sfx;
      roteiro.checagem_loop = r.checagem_loop ?? `${r.ultima_fala} ${r.gancho}`;
      console.log(`   depois: ${roteiro.checagem_loop}`);
    } else {
      console.log(`   ✅ loop aprovado (nota ${r.nota})`);
    }
  } catch (erro) {
    console.warn(`   ⚠️  o editor de gancho falhou, segue o roteiro original: ${erro.message}`);
  }
}

// Trava de duração: roteiro longo (mais de 80 palavras ou 9 falas) volta pro Claude pra cortar.
const contarPalavras = (r) => r.falas.reduce((s, f) => s + String(f.texto).replace(/[{}]/g, '').split(/\s+/).filter(Boolean).length, 0);
const maxPalavras = alvo.trava;
const maxFalas = alvo.falas;
if (roteiro.falas?.length && (contarPalavras(roteiro) > maxPalavras || roteiro.falas.length > maxFalas)) {
  console.log(`✂️  Roteiro longo (${contarPalavras(roteiro)} palavras, ${roteiro.falas.length} falas). Cortando...`);
  try {
    const corte = extrairJson(await perguntarClaude(
      `Você edita roteiros de vídeo curto. Corte este roteiro pra NO MÁXIMO ${alvo.palavras} palavras e ${maxFalas} falas.
Regras: mantenha a PRIMEIRA fala (gancho) e a ÚLTIMA fala (fecha o loop) exatamente iguais. Tire falas repetidas ou que só explicam, junte falas parecidas, encurte frases. Mantenha a piada principal, a dica real, o tom puto, os palavrões entre chaves e os CAPS. Cada fala continua com "emocao" e "cena" (pode apagar a cena junto com a fala). Não invente nada novo.
Responda SÓ com JSON: {"falas": [ ...mesmo formato das falas... ]}`,
      JSON.stringify({ falas: roteiro.falas }),
    ));
    if (Array.isArray(corte.falas) && corte.falas.length >= 4 && corte.falas[0].texto === roteiro.falas[0].texto) {
      roteiro.falas = corte.falas;
      console.log(`   ficou com ${contarPalavras(roteiro)} palavras e ${roteiro.falas.length} falas`);
    } else {
      console.warn('   o corte mexeu no gancho ou ficou curto demais; mantive o original');
    }
  } catch (erro) {
    console.warn(`   ⚠️  não consegui cortar (${erro.message}); segue o original`);
  }
}

roteiro.id = pauta.id;
roteiro.pauta = path.basename(arquivoPauta);
salvarJson(caminho('roteiros', `${roteiro.id}.json`), roteiro);
atualizarVideo(pauta.id, {
  status: 'roteiro',
  titulo: roteiro.titulo ?? pauta.titulo,
  falas: roteiro.falas.length,
  pergunta: null,
  erro: null,
});
console.log(`✅ Roteiro salvo: roteiros/${roteiro.id}.json (${roteiro.falas.length} falas)`);
