# devputo · estúdio

Estúdio de vídeos do **devputo** com painel: você comanda, o estúdio produz. Ele lê seus commits, inventa situações de dev, estuda a concorrência, escreve o roteiro na voz do dev puto, narra com TTS e renderiza o vídeo vertical (1080×1920) com legenda palavra por palavra. Com o **piloto automático** ligado, mantém a meta de vídeos por dia sozinho.

**Custo zero:** usa o Claude Code da sua assinatura (sem API paga), edge-tts (grátis), Remotion (grátis pra uso individual) e a API do YouTube Data (grátis). As imagens novas você gera no app do Gemini (Google AI Plus).

```
              ┌──────────── piloto automático (meta: 2 por dia) ────────────┐
commits ─┐                                                                   │
inventar ─┼─▶ pauta ─▶ roteiro ─▶ imagens/gravações ─▶ voz ─▶ render ─▶ pra aprovar ─▶ você agenda
comando ─┘      ▲        (Claude)   (fila no painel)   (edge-tts) (Remotion)
                │
      playbook da concorrência (YouTube + links que você salva + suas métricas)
```

## Instalação (uma vez)

Precisa de **Node 20+**, **Python 3.10+**, **git** e **ffmpeg** no PATH.

```bash
npm install
pip install edge-tts yt-dlp
npm install -g @anthropic-ai/claude-code
claude            # abre uma vez pra fazer login com a sua conta (assinatura Pro)
cp .env.example .env      # no Windows: copy .env.example .env
```

Depois:

1. **`estudio.config.json`**: coloque os caminhos dos seus repositórios. Em projeto de cliente ou de dupla, use `"pode_mostrar_codigo": false`. No Windows, deixe `"python": "python"`; no Linux ou Mac, use `"python3"`.
2. **`.env`** (opcional, mas recomendado): `YOUTUBE_API_KEY`, grátis em console.cloud.google.com → APIs e serviços → ative a "YouTube Data API v3" → Credenciais → Criar chave de API.
3. **`public/expressoes/`**: as expressões do personagem já vêm no pacote. Troque o `puto.jpg` pela versão sem estampa no moletom (mesmo nome), porque ela é a referência de todas as imagens novas.

## Rodar em outro PC

O GitHub tem só o código. O que é pessoal fica fora e vai no `pacote-pessoal-devputo.zip` (pendrive): `.env`, tokens e estado (`producao/`), pautas, e-books e gravações de voz.

1. `git clone https://github.com/joaozitoito/devputo` e entre na pasta.
2. Descompacte o `pacote-pessoal-devputo.zip` dentro dela (as contas continuam conectadas).
3. Faça a instalação acima (`npm install` etc.), depois rode `instalar-omnivoice.bat` (voz) e `instalar-3d.bat` (esquetes 3D).
4. `abrir-painel.bat`.

Os vídeos de fundo (`public/fundos/`) não estão no GitHub: só fazem falta nos vídeos antigos de gameplay, não nas esquetes 3D.
Na volta, zipe de novo `.env`, `producao/`, `pautas/` e leve pro PC principal, senão o funil e a fila voltam desatualizados.

## Usando

```bash
npm run painel
```

Abra **http://localhost:4321**.

### O painel

| Área | O que faz |
|---|---|
| **caixa de comando** | Escreva o que quer ("faz um vídeo sobre merge conflict na sexta") e clique em produzir (ou Ctrl+Enter). Ele inventa a situação, roteiriza e renderiza. |
| **buscar nos commits** | Lê seus repositórios e cria pautas com os melhores bugs (fix de poucas linhas, várias tentativas, madrugada, resolvido com IA). |
| **inventar 3** | Cria 3 situações fictícias de dev. A história é inventada; a dica do final é real. |
| **analisar concorrência** | Atualiza o playbook (veja abaixo). |
| **piloto automático** | Liga e desliga a produção sozinha. Os botões − e + mudam a meta do dia. |
| **aba produção** | O quadro: pautas → produzindo → **precisa de você** → pra aprovar → aprovados → postados. |
| **aba imagens** | Expressões novas que os roteiros pediram. Copie o prompt, gere no Gemini com a imagem base anexada e arraste o resultado de volta. O vídeo volta pra produção sozinho. |
| **aba concorrência** | Cole links de Reels, TikToks e Shorts que viralizaram e veja o playbook atual. |
| **aba log** | Tudo que o estúdio está fazendo, ao vivo. |

### O que o piloto automático faz (a cada 30 s, se estiver ligado)

1. Se o playbook tem mais de 7 dias, refaz a análise da concorrência.
2. Se a meta do dia já foi batida, descansa.
3. Se tem roteiro pronto, renderiza.
4. Senão, pega a melhor pauta: commit real que não precisa de gravação > situação inventada > bug de jogo (que vai pedir gravação).
5. Sem pauta: busca nos commits (a cada 12 h) ou inventa novas.

Ele faz **uma tarefa por vez**, pra respeitar o limite de uso da sua assinatura do Claude. Se o limite estourar, o vídeo vai pra "precisa de você" com o erro, e é só clicar em "tentar de novo" mais tarde.

### Sua parte

- **Imagens novas**: aba imagens → copiar prompt → Gemini → arrastar de volta. Com o tempo o elenco fica completo e isso quase não acontece.
- **Gravações de jogo**: o cartão em "precisa de você" diz o que gravar e tem o botão pra enviar o `.mp4`. Se não quiser gravar, "renderizar com avisos" gera mesmo assim, só pra ver.
- **Aprovar**: assista, aprove ou peça outro roteiro.
- **Agendar**: baixe o mp4, copie a legenda e agende nos agendadores grátis de cada rede (YouTube Studio, Meta Business Suite pro Instagram, agendador web do TikTok). Depois clique em "já agendei/postei".
- **Views**: 48 h depois, anote as views no cartão. O analista usa isso pra aprender o que funciona com o **seu** público.

### Comandar pelo celular

Em `estudio.config.json`, mude `"acesso_pela_rede_local": true` e reinicie o painel. No celular, conectado no mesmo Wi-Fi, abra `http://IP-DO-SEU-PC:4321`. Só faça isso na sua rede de casa: o painel não tem senha.

## O playbook da concorrência

`npm run concorrencia` (ou o botão no painel) junta:

- **YouTube** (com a `YOUTUBE_API_KEY`): os Shorts dos canais em `concorrencia.canais_youtube` (ex.: `"@canal"`) e das buscas em `concorrencia.buscas`. Ele destaca os vídeos que fizeram muito mais views que a média do próprio canal, e o yt-dlp baixa as falas dos melhores.
- **Links salvos**: os Reels e TikToks que você cola na aba concorrência (o yt-dlp tenta ler os dados públicos).
- **Suas métricas**: as views que você anotou nos vídeos postados.

O Claude transforma isso em `producao/playbook.md`: padrões, ganchos, duração, temas quentes, o que evitar e regras pro roteirista. **Todo roteiro e toda pauta inventada seguem o playbook.**

## Pelo terminal (sem painel)

```bash
npm run pautas                          # histórias dos commits
npm run inventar -- 3 "tema opcional"   # situações inventadas
npm run concorrencia                    # atualiza o playbook
npm run roteiro -- pautas/<arquivo>.json
npm run video -- <id>                   # --forcar renderiza com avisos; --sem-render só prepara
npm run studio                          # abre o Remotion Studio pra ajustar o template
```

O roteiro da catarata do Nutcracker já vem pronto em `roteiros/catarata.json` (`npm run video -- catarata`).

## Expressões do personagem

| Arquivo | Momento |
|---|---|
| `puto` | gancho e tentativas (e referência das imagens novas) |
| `surtando` | explosões em CAPS |
| `cansado` | fundo do poço |
| `soisso` | descoberta do bug idiota |
| `prantos` | funcionou / a IA salvou |
| `desconfiado` | final, puxando o loop |

O roteirista pode pedir expressões novas. Elas aparecem na aba imagens com o prompt pronto (estilo do personagem + cena).

## Regras visuais (já no template)

- Tudo em preto e branco; **vermelho só em erro** (X, popups) e nas palavras em CAPS da legenda.
- Legenda palavra por palavra, em blocos de até 3 palavras, fonte Anton com contorno.
- Palavrão no roteiro vai entre chaves: `{porra}` vira **p\*rra** na legenda e ganha bip no áudio.
- Corte de reação com clarão e "soco" de zoom; `"tremida": true` sacode a tela; `"pausa_antes"` dá silêncio antes da revelação; granulado leve por cima.

## Segurança

- O leitor de commits ignora `.env`, chaves, `.pem` e lockfiles, e censura padrões de segredo antes de qualquer texto sair do seu PC.
- O piloto automático **nunca posta sozinho**. Todo vídeo passa por você antes de ir pro ar.
- Projeto de cliente ou de dupla: `"pode_mostrar_codigo": false`.

## Se um dia quiser pagar algo

- `ANTHROPIC_API_KEY` no `.env`: troca o Claude Code pela API (sem limite da assinatura, cobrado por uso).
- `GEMINI_API_KEY` no `.env`: as imagens novas são geradas sozinhas pelo Nano Banana 2 (a API de imagem do Gemini não tem plano grátis).
- Um agendador com API (Posty, Ayrshare) pra publicar direto depois da sua aprovação.
