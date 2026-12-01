# Spec: cadastro da colaboradora em formulário por etapas (wizard)

Projeto ELAB. Esta spec parte do que o README descreve (tabelas `Habilidades`, `Habilidades_Profissional` com anos de experiência, `Areas_Atuacao`, `Profissional_Areas`, `Preferencias_Profissional`, rotas `/perfil/*` e o `motorMatch`). Pontos marcados com **(conferir)** dependem do código real e precisam ser verificados antes de implementar.

## 1. Objetivo

Transformar o cadastro da colaboradora num wizard em etapas, no estilo Indeed, com barra de progresso e botões Voltar/Continuar. A etapa central pede as tecnologias que a pessoa domina e há quanto tempo, gravando direto nas tabelas que o grafo já lê. Não se cria modelo novo de pontuação: o formulário só alimenta o que o motor de match já usa.

## 2. Decisão arquitetural

A conta é criada na primeira etapa e cada etapa seguinte salva pelos endpoints que já existem, em vez de um `POST /auth/registrar` gigante.

- Etapa 1 chama `POST /auth/registrar` (papel `profissional`) e recebe o JWT.
- Etapas 2 a 5 usam `PUT /perfil/dados`, `/areas`, `/habilidades`, `/preferencias` e o CRUD de `/perfil/experiencias` e `/perfil/formacoes`.

Vantagens: não precisa de endpoint grande novo, permite retomar de onde parou (o perfil já está salvo) e reaproveita validações e testes. Custo: contas abandonadas no meio, mitigadas pela coluna de controle da seção 5.

Alternativa descartada: guardar tudo no navegador e enviar numa transação só no fim. É mais limpa para o banco, mas exige endpoint novo grande e perde o progresso se a pessoa fechar a aba.

## 3. Etapas do wizard

1. **Conta:** nome, e-mail, senha e confirmação.
2. **Áreas de interesse:** seleção a partir da árvore `Areas_Atuacao`, com nível de interesse de 1 a 5 por área (é o que `Profissional_Areas` já guarda; alimenta os 20% de área e parte do nível).
3. **Habilidades e tempo de experiência:** etapa principal, detalhada na seção 4.
4. **Experiências e formações:** opcional, pode pular. Reaproveita os formulários do perfil.
5. **Preferências:** modalidade e pretensão salarial. Também opcional.
6. **Revisão:** resumo editável, com link de cada bloco para a etapa correspondente, e botão Concluir, que leva ao feed ranqueado.

Etapas opcionais podem ser puladas, mas a barra de completude existente continua mostrando o que falta, para o perfil não ficar vazio sem a pessoa perceber.

## 4. Etapa 3 em detalhe (habilidades e tempo)

**Busca.** Campo de autocompletar alimentado por `GET /catalogo/habilidades`, carregado uma vez e filtrado no navegador (como as listas já fazem). Ao escolher, a habilidade vira um card com nome e seletor de tempo.

**Tempo de experiência em faixas**, não número livre: menos de 1 ano, 1 a 2, 3 a 5, mais de 5. Cada faixa grava um valor numérico fixo na coluna de anos que já existe (sugestão: 0,5 / 1,5 / 4 / 6). Faixas são mais rápidas de preencher e menos sujeitas a exagero. **(conferir)** como o motor usa os anos hoje (contínuo ou por faixa) e ajustar os valores das faixas para ficarem coerentes com esse uso.

**Só habilidades do catálogo.** Cada habilidade precisa ser um nó do grafo para entrar no match. Se a pessoa não encontra a dela, mostrar "não achou?" e orientar a escolher a mais próxima. Opcional: registrar a sugestão numa tabela `Habilidades_Sugeridas` (texto, usuária, data) para a administradora incluir no catálogo depois.

**Sugestão de habilidades vizinhas (reuso do grafo).** Ao adicionar uma habilidade, o front chama um endpoint novo e pequeno:

`GET /catalogo/habilidades/:id/relacionadas?limite=6`

Ele devolve as vizinhas mais próximas usando a similaridade que o Dijkstra já calcula (`exp(-distância)`), a partir do grafo em cache. A interface exibe "quem usa X costuma saber também: Y, Z" como chips clicáveis. Acelera o preenchimento e mostra o grafo funcionando na prática, o que também vale para a apresentação do trabalho.

**Validações** (no front e repetidas no back com express-validator):

- pelo menos 1 habilidade para concluir o wizard, ou aviso explícito se pular;
- máximo de cerca de 30 habilidades;
- sem duplicatas;
- faixa de tempo obrigatória para cada habilidade escolhida;
- id da habilidade precisa existir no catálogo.

O salvamento usa `PUT /perfil/habilidades` substituindo a lista inteira. Assim a etapa é idempotente e voltar e editar funciona sem lógica extra.

## 5. Banco de dados

Migration nova (a numeração continua de onde parou, 026 em diante; migrations aplicadas nunca são editadas):

- `Profissionais.onboarding_etapa`: inteiro, última etapa concluída.
- `Profissionais.onboarding_concluido`: booleano.

Com isso o login redireciona para a etapa certa quando a pessoa não terminou, e dá para listar contas abandonadas. Se a coluna de anos em `Habilidades_Profissional` for inteira e as faixas usarem 0,5, uma migration altera para decimal **(conferir)**. Se decidirem fazer `Habilidades_Sugeridas`, é uma migration à parte.

## 6. Backend

Mudanças pequenas, o motor de match não muda:

- `GET /catalogo/habilidades/:id/relacionadas` (controller e service do catálogo, usando o grafo em cache e o Dijkstra a partir do nó escolhido).
- `PUT /perfil/onboarding` com `{ etapa, concluido }`, validado, só para colaboradora.
- Redirecionamento pós-login baseado em `onboarding_concluido`.
- Todo o resto usa rotas existentes.

## 7. Frontend

Sem framework e sem JavaScript inline, por causa da CSP do helmet.

- `frontend/js/pages/cadastro.js`: página do wizard.
- `frontend/js/core/wizard.js`: lógica genérica (etapa atual, avançar, voltar, validar antes de avançar, indicador de progresso).
- Estado do rascunho em memória, reidratado do servidor ao entrar (`GET /perfil/completo` já traz tudo).
- Usar `api.js` e `forms.js` existentes.
- Acessibilidade: foco vai para o título da etapa ao trocar, erros ligados aos campos, navegação por teclado no autocompletar, barra de progresso com `aria-valuenow`.
- Manter a identidade visual em roxo, rosa e lilás.

## 8. Testes

Adicionar uma décima primeira suíte ao `npm test` cobrindo:

- registro seguido de gravação de habilidades com faixas;
- rejeição de habilidade inexistente e de duplicata;
- retomada (reentrar e ver o estado salvo);
- endpoint de vizinhas devolvendo habilidades conhecidas num grafo pequeno de resposta certa;
- match da colaboradora recém-cadastrada devolvendo vagas com score coerente.

Atualizar o README (de "dez suítes" para onze e a seção de funcionalidades).

## 9. Critérios de aceite

- Uma pessoa nova consegue se cadastrar, informar pelo menos 3 habilidades com tempo e áreas de interesse, concluir, e ver o feed já ranqueado com porcentagens.
- Fechar a aba na etapa 3 e voltar leva de volta à etapa 3 com o que já foi salvo.
- Nenhuma habilidade fora do catálogo é gravada.
- As sugestões de vizinhas aparecem em menos de meio segundo com o grafo em cache.
- A CSP continua sem violações no console.

## 10. Fora de escopo na primeira versão

- Habilidade em texto livre.
- Autoavaliação de nível por habilidade (mudaria o significado do score e precisaria de validação contra o baseline listado nas limitações do README).
- Importação de currículo para preencher o perfil automaticamente.
- Rascunho salvo no navegador.

Extra recomendado se sobrar tempo: preview "essa vaga combina X%" já durante a etapa 3, reaproveitando `GET /match/vagas`.
