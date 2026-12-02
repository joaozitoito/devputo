// Agente de imagem: gera expressões novas do personagem com o Nano Banana 2 (API do Gemini).
//
// Uso direto:
//   npm run imagem -- comemorando "New scene: he is celebrating with both fists up..."
//
// Também é chamado pelo "npm run video" quando o roteiro pede uma expressão que ainda não existe.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { caminho, carregarEnv, lerConfig, acharExpressao } from './lib/util.mjs';

carregarEnv();

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };

export async function gerarExpressao(nome, descricao) {
  const config = lerConfig();
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) throw new Error('GEMINI_API_KEY não está no .env');

  const base = acharExpressao(config.imagem_base ?? 'puto');
  if (!base) throw new Error(`Não achei a imagem base "${config.imagem_base}" em public/expressoes`);
  const arquivoBase = caminho('public', base);
  const estilo = fs.readFileSync(caminho('prompts', 'estilo-personagem.md'), 'utf8');
  const modelo = config.modelo_imagem ?? 'gemini-3.1-flash-image';

  const corpo = {
    contents: [{
      role: 'user',
      parts: [
        { text: `${estilo}\n\n${descricao}` },
        { inline_data: { mime_type: MIME[path.extname(arquivoBase).toLowerCase()], data: fs.readFileSync(arquivoBase).toString('base64') } },
      ],
    }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '1:1' } },
  };

  console.log(`🎨 Gerando a expressão "${nome}" com ${modelo}...`);
  const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
    body: JSON.stringify(corpo),
  });
  if (!resp.ok) throw new Error(`Gemini respondeu ${resp.status}: ${await resp.text()}`);
  const dados = await resp.json();
  const partes = dados.candidates?.[0]?.content?.parts ?? [];
  const imagem = partes.map((p) => p.inlineData ?? p.inline_data).find(Boolean);
  if (!imagem) throw new Error(`O Gemini não devolveu imagem. Resposta: ${JSON.stringify(dados).slice(0, 500)}`);

  const mime = imagem.mimeType ?? imagem.mime_type ?? 'image/png';
  const destino = caminho('public', 'expressoes', `${nome}${EXT[mime] ?? '.png'}`);
  fs.writeFileSync(destino, Buffer.from(imagem.data, 'base64'));
  fs.writeFileSync(caminho('public', 'expressoes', `${nome}.prompt.txt`), descricao + '\n');
  console.log(`   ✅ salva em public/expressoes/${path.basename(destino)} (confira antes de postar!)`);
  return destino;
}

// Execução direta pelo terminal.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [nome, ...resto] = process.argv.slice(2);
  if (!nome || !resto.length) {
    console.error('Uso: npm run imagem -- <nome> "New scene: descrição em inglês"');
    process.exit(1);
  }
  await gerarExpressao(nome.toLowerCase(), resto.join(' '));
}
