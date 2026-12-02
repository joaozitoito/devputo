// Agente de pauta inventada: cria situações de dev fictícias (mas que todo dev reconhece).
//
// Uso:  npm run inventar              (3 situações)
//       npm run inventar -- 5         (5 situações)
//       npm run inventar -- 1 "merge conflict na sexta à noite"
import fs from 'node:fs';
import { caminho, salvarJson } from './lib/util.mjs';
import { perguntarClaude, extrairJson, lerPlaybook, lerRegras, blocoRegras, temaEvitado } from './lib/claude.mjs';
import { lerEstado, registrarPauta } from './lib/producao.mjs';

const quantidade = Number(process.argv[2]) || 3;
const tema = process.argv.slice(3).join(' ').trim();
const playbook = lerPlaybook();
// Tendências ativas (producao/tendencias.json): parte das situações sai sobre o assunto do momento.
function tendenciasAtivas() {
  const arq = caminho('producao', 'tendencias.json');
  if (!fs.existsSync(arq)) return [];
  const hoje = new Date().toISOString().slice(0, 10);
  return JSON.parse(fs.readFileSync(arq, 'utf8')).filter((t) => !t.ate || t.ate >= hoje).map((t) => ({
    ...t,
    textoFatos: t.fatos && fs.existsSync(caminho(t.fatos)) ? fs.readFileSync(caminho(t.fatos), 'utf8') : '',
  }));
}
const tendencias = tema ? [] : tendenciasAtivas();
const tendencia = tendencias[0] ?? null;
const qtdTendencia = tendencia ? Math.round(quantidade * (tendencia.peso ?? 0.5)) : 0;
const blocoTendencia = qtdTendencia ? `\nTENDÊNCIA DO MOMENTO: "${tendencia.tema}". Faça ${qtdTendencia} das ${quantidade} situações ligando a vida de dev a esse assunto, e marque essas com "tendencia": "${tendencia.tema}". As outras são temas gerais de dev.
${tendencia.textoFatos}
Regra de ouro da tendência: use só os fatos acima; nunca invente notícia, número, bug, vazamento ou declaração sobre o jogo, a empresa ou pessoas reais. O humor vem da vida do dev, não de fake news.\n` : '';

// Banco de temas (prompts/temas.json): cada rodada sorteia categorias diferentes, pra nunca acabar assunto.
function sortearTemas(qtd) {
  const arq = caminho('prompts', 'temas.json');
  if (!fs.existsSync(arq)) return [];
  const dados = JSON.parse(fs.readFileSync(arq, 'utf8'));
  const embaralhar = (l) => {
    for (let i = l.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  };
  // temas que o analista mandou evitar saem do sorteio
  const ok = (l) => l.filter((x) => !temaEvitado(x));
  const dev = embaralhar(ok([...dados.temas]));
  const pc = embaralhar(ok([...(dados.temas_computador ?? [])]));
  const eSe = embaralhar(ok([...(dados.temas_e_se ?? [])]));
  // metade das vagas vai pros ângulos que os números mandam priorizar
  const prioridades = embaralhar([...(lerRegras()?.priorizar ?? [])]);
  const peso = dados.peso_computador ?? 0;
  const pesoESe = dados.peso_e_se ?? 0;
  // cada vaga sorteia: "E se?" (peso_e_se), computador no geral (peso_computador) ou vida de dev (o resto)
  const escolhidos = [];
  for (let i = 0; i < qtd; i++) {
    if (prioridades.length && i % 2 === 0) { escolhidos.push(`[prioridade dos números] ${prioridades[(i / 2) % prioridades.length]}`); continue; }
    const sorte = Math.random();
    if (eSe.length && sorte < pesoESe) escolhidos.push(`[e se] ${eSe.shift()}`);
    else if (pc.length && sorte < pesoESe + peso) escolhidos.push(`[computador no geral] ${pc.shift()}`);
    else if (dev.length) escolhidos.push(dev.shift());
  }
  return escolhidos;
}
const temasDaRodada = tema ? [] : sortearTemas(Math.max(quantidade + 2, 4));
const blocoTemas = temasDaRodada.length ? `\nCATEGORIAS SORTEADAS PRA ESTA RODADA (use estas, uma por situação geral):\n${temasDaRodada.map((t) => `- ${t}`).join('\n')}\n` : '';

const jaFeitos = lerEstado().videos.slice(-40).map((v) => `- ${v.titulo}`).join('\n');

const sistema = `Você cria pautas pro perfil "devputo": humor sobre a vida de um estudante de ADS que programa de tudo (Roblox/Luau, web, APIs, IA) e é um dev desnaturado, sempre puto, cansado e QUEBRADO: entrou na programação achando que ia ganhar em dólar de casa e hoje vive de estágio mal pago e freela barato. Mesmo assim, sempre resolve e ensina algo.
Categorias marcadas com [e se] viram um vídeo "E se...?": uma hipótese absurda explorada em escalada (dia 1, dia 3, uma semana...), com consequências cada vez mais exageradas e engraçadas, mas plausíveis, e o devputo reagindo no meio (sempre quebrado e puto). Marque essas pautas com "tipo_historia": "e_se".
Categorias marcadas com [computador no geral] são problemas de computador de qualquer pessoa (PC lento, Windows, impressora): o devputo é quem sofre ou quem tem que resolver, e a dica vale pra quem não programa.`;
const pedido = `${blocoRegras('pauta')}\n${playbook ? `PLAYBOOK DO NICHO (o que está funcionando, siga isto):\n${playbook}\n\n` : ''}${jaFeitos ? `JÁ FEITOS (não repita):\n${jaFeitos}\n\n` : ''}${blocoTendencia}${blocoTemas}Crie ${quantidade} situação(ões) FICTÍCIA(S) de programação que qualquer dev reconhece na hora${tema ? `, sobre: "${tema}"` : ''}. Misture: bugs idiotas, git, deploy na sexta, faculdade, trabalho em grupo, IA ajudando ou atrapalhando, Roblox Studio, CSS, banco de dados, madrugada.

Regras:
- A situação tem que ser reconhecível na hora por quem programa E engraçada pra quem não programa. Pense: "minha tia entenderia a graça?"
- Pra cada situação, sugira uma ANALOGIA do dia a dia que explique o problema técnico pra qualquer pessoa (ex.: subir a senha no GitHub = deixar a chave de casa pendurada do lado de fora da porta).
- Cada situação precisa de uma DICA REAL, correta e útil no final.
- Não cite empresas, pessoas ou projetos reais.
- Nada de ofensa a grupos de pessoas.

Responda SÓ com JSON:
{"pautas":[{"id":"slug-curto","titulo":"...","tendencia":null,"tipo_historia":"sofrimento|alivio|vitoria","situacao":"o que acontece, em 3 a 5 frases","tentativas":["o que ele tenta e não funciona"],"culpado":"o que era de verdade","analogia":"a comparação do dia a dia que explica o problema pra qualquer pessoa","dica_real":"a dica correta que o vídeo ensina","cenas_sugeridas":["ideias de animação 8-bit pra mostrar a situação: contador subindo, barra de vida caindo, janela de erro, chat, relógio virando a noite, lista de tentativas riscadas, game over"]}]}`;

console.log(`💡 Inventando ${quantidade} situação(ões)${tema ? ` sobre "${tema}"` : ''}${qtdTendencia ? ` (${qtdTendencia} sobre ${tendencia.tema})` : ''}...`);
const { pautas } = extrairJson(await perguntarClaude(sistema, pedido));
const carimbo = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
for (const p of pautas) {
  const id = `inv-${carimbo}-${p.id}`.slice(0, 80);
  const arquivo = `pautas/${id}.json`;
  const fatos = p.tendencia && tendencia?.textoFatos ? tendencia.textoFatos : undefined;
  salvarJson(caminho(arquivo), { ...p, id, origem: 'inventada', fatos_da_tendencia: fatos, pedido_do_dev: tema || null, anotacoes_do_dev: '' });
  registrarPauta({ ...p, id, origem: 'inventada' }, arquivo);
  if (p.tendencia) {
    const { atualizarVideo } = await import('./lib/producao.mjs');
    atualizarVideo(id, { tendencia: p.tendencia });
  }
  console.log(`   • ${p.titulo} → ${arquivo}`);
}
// Última linha com os ids, pro painel encadear a produção.
console.log(`IDS:${pautas.map((p) => `inv-${carimbo}-${p.id}`.slice(0, 80)).join(',')}`);
