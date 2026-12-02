# Banco de ideias de esquete 3D (dev x Codex x Claude)

O piloto pega a primeira ideia "- [ ]" quando é a vez de uma esquete e marca "- [x]".
Antes disso ele usa os roteiros prontos (esquetes/*.json). Pode escrever ideia nova aqui embaixo, uma por linha.
Formato da ideia: a tarefa de dev + o que o Codex faz de errado + o que o Claude pergunta/faz certo + a punchline do dev.

- [ ] Falta 1 linha pro TCC às 23h59: o Codex bate o limite ("volte às 4h"), o Claude também; o dev diz "beleza, EU MESMO escrevo"... encara a tela... "como é que declara variável mesmo?" (ref.: @vitor.menoli)
- [ ] Login do TCC: o Codex faz em 2 segundos um login que aceita qualquer senha ("tá funcionando!"); o Claude pergunta sobre senha com hash, limite de tentativas e esqueci-a-senha; punchline: o professor entra como admin com a senha "123"
- [ ] Deploy na sexta 17h59: o Codex sobe direto na produção ("é rapidinho"); cai tudo; o Claude pergunta sobre staging, backup e rollback; punchline do dev: "eu ia viajar, porra"
- [ ] Centralizar uma div: o Codex escreve 300 linhas de CSS com position absolute e margin -9999px; o Claude: "display flex, justify e align center"; punchline: "três linhas. TRÊS. Eu perdi o estágio por isso."
- [ ] "Limpa o banco pra mim": o Codex roda DROP TABLE na produção ("limpinho!"); o Claude pergunta "limpar o quê? dados de teste? tem backup?"; punchline: o chefe ligando
- [ ] API REST do estágio: o Codex entrega tudo num arquivo só de 4 mil linhas chamado final_v2_agora_vai.js; o Claude separa rotas, controller e banco; punchline: "o code review vai me demitir"
- [ ] Regex de e-mail: o Codex faz uma regex que aceita "a@a"; o Claude pergunta o que é e-mail válido pro sistema; punchline: 400 cadastros de "teste@teste"
- [ ] "Refatora esse código": o Codex muda tudo e quebra 47 testes, commits "fix", "fix2", "agora vai"; o Claude pergunta o que não pode mudar e roda os testes antes; punchline: "eu só pedi pra mudar o nome de UMA variável"
- [ ] Trabalho em grupo: o Codex divide as tarefas e dá tudo pro dev; o Claude pergunta quem sabe o quê e o prazo; punchline: "o grupo sumiu igual sempre, porra"
