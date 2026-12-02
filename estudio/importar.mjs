// Vídeo importado: um mp4 feito fora da esteira (ex.: o da ponte) entra no fluxo normal.
// O Claude assiste uns frames, escreve título, legenda, hashtags e o texto da capa, escolhe o
// melhor frame pra capa; o thumbmaker faz a capa; o vídeo vai pra "pra aprovar" e o crítico assiste.
//
// Uso:  node estudio/importar.mjs <id>   (o painel chama sozinho depois do upload)
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { caminho, salvarJson, rodarFfmpeg, rodarFfprobe } from './lib/util.mjs';
import { perguntarClaudeComImagens, extrairJson, lerPlaybook, blocoRegras } from './lib/claude.mjs';
import { acharVideo, atualizarVideo } from './lib/producao.mjs';

const id = process.argv[2];
const v = acharVideo(id);
const falhar = (msg) => {
  console.error(`❌ ${msg}`);
  atualizarVideo(id, { status: 'erro', erro: msg });
  process.exit(1);
};
if (!v?.arquivo || !fs.existsSync(caminho(v.arquivo))) falhar('não achei o mp4 importado');

// 1. duração e frames
const probe = rodarFfprobe(['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', caminho(v.arquivo)]);
const duracao = Number.parseFloat(probe.stdout) || 40;
const pasta = caminho('public', 'render', id);
fs.mkdirSync(pasta, { recursive: true });
const passo = Math.max(duracao / 12, 0.5);
const folha = `${pasta}/importado-folha.jpg`;
console.log(`👀 Olhando o vídeo (${duracao.toFixed(0)} s)...`);
rodarFfmpeg(['-v', 'error', '-y', '-i', caminho(v.arquivo), '-vf', `fps=1/${passo.toFixed(3)},scale=300:-1,tile=6x2`, '-frames:v', '1', '-q:v', '4', folha]);
if (!fs.existsSync(folha)) falhar('não consegui tirar os frames do vídeo (o arquivo é um mp4 válido?)');

// 2. o Claude escreve o pacote do post
const sistema = `Você é o roteirista do perfil @devputo (vida de dev e estudante de ADS, persona dev puto, humor, sem rosto).
Um vídeo PRONTO foi importado (feito fora da esteira). Você não edita o vídeo: só escreve o que vai junto no post e escolhe a capa.
Responda SÓ com JSON:
{"titulo": "curto, pro painel e pro YouTube (até 70 caracteres)",
 "legenda_post": "legenda do Instagram/TikTok no tom do perfil, 1 a 3 linhas, com uma pergunta ou CTA pra comentar",
 "hashtags": ["5 a 8, sem #"],
 "capa": {"texto": "3 a 7 palavras, passa no teste do print (entende sem contexto)", "destaque": ["1 ou 2 palavras do texto pra ficar em vermelho"]},
 "frame_capa": 1-12 (o frame da folha que dá a melhor capa: personagem com expressão forte, cena legível),
 "resumo": "o que acontece no vídeo, em ordem, 3 a 6 frases (o crítico vai ler isso)"}`;
const pedido = `VÍDEO IMPORTADO: ${duracao.toFixed(0)} s.
${v.titulo ? `Título que o dono deu: ${v.titulo}\n` : ''}${v.descricao ? `O DONO DESCREVEU (vale mais que os frames): ${v.descricao}\n` : ''}
IMAGEM: 12 momentos do vídeo em ordem (linha de cima 1–6, linha de baixo 7–12).

${blocoRegras('roteiro')}
O QUE ESTÁ FUNCIONANDO NO PERFIL:
${lerPlaybook().slice(-2500)}`;

let r;
try {
  r = extrairJson(await perguntarClaudeComImagens(sistema, pedido, [folha]));
} catch (erro) {
  falhar(`o Claude não respondeu direito: ${erro.message}`);
}

// 3. frame da capa em tamanho cheio
const n = Math.min(12, Math.max(1, Math.round(Number(r.frame_capa) || 6)));
const frameCapa = `${pasta}/frame-capa.jpg`;
rodarFfmpeg(['-v', 'error', '-y', '-ss', ((n - 0.5) * passo).toFixed(2), '-i', caminho(v.arquivo), '-frames:v', '1', '-q:v', '2', frameCapa]);
const imagemCapa = fs.existsSync(frameCapa) ? `render/${id}/frame-capa.jpg` : null;

// 4. "roteiro" mínimo, pro crítico, pra capa e pro resto da esteira
const titulo = v.titulo || r.titulo || 'vídeo importado';
salvarJson(caminho('roteiros', `${id}.json`), {
  id,
  titulo,
  formato: 'importado',
  duracao,
  descricao: v.descricao ?? '',
  resumo: r.resumo ?? '',
  falas: [],
  legenda_post: r.legenda_post ?? '',
  hashtags: r.hashtags ?? [],
  capa: { texto: r.capa?.texto ?? titulo, destaque: r.capa?.destaque ?? [], imagem: imagemCapa, fundo_imagem: imagemCapa },
});
atualizarVideo(id, {
  status: 'pra_aprovar',
  titulo,
  legenda_post: r.legenda_post ?? '',
  hashtags: r.hashtags ?? [],
  com_avisos: false,
  erro: null,
});
console.log(`✅ Importado: "${titulo}"`);

// 5. thumbnail (o crítico assiste sozinho logo depois, como em todo vídeo em "pra aprovar")
const capa = spawnSync(process.execPath, [caminho('estudio', 'capa.mjs'), id], { stdio: 'inherit', cwd: caminho() });
if (capa.status !== 0) console.warn('⚠️  A capa falhou; dá pra tentar de novo pelo botão "gerar capa" no painel.');
