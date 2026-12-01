# Grafos no ELAB — explicação rápida

Complemento enxuto de `docs/GRAFOS.md` (que traz o tratamento acadêmico completo, com referências e experimento). Este arquivo responde três perguntas: por que grafos existem aqui, por que cada função existe e por que cada peso tem o valor que tem. Fecha com uma avaliação honesta: o que poderia ser feito diferente e melhor.

## 1. Por que grafos existem neste projeto

O ELAB conecta colaboradoras (mulheres em tecnologia) a empresas com vagas abertas. Duas perguntas da plataforma não se respondem comparando nomes:

1. **Compatibilidade:** quanto o perfil de uma candidata combina com uma vaga?
2. **Alocação:** com 100 candidatas e 40 vagas, quem fica com qual para o total ser o melhor possível (cada candidata em no máximo 1 vaga e vice-versa)?

O motivo central de usar grafo: **comparar habilidades pelo nome falha em casos óbvios**. Quem sabe TypeScript recebe zero numa vaga que pede JavaScript, embora sejam quase intercambiáveis. Nos dados de demonstração, 57,1% dos pares candidata-vaga não têm nenhuma habilidade em comum — comparação por nome daria zero para todos. O grafo mede **proximidade**, e não só igualdade.

Três estruturas de grafos:

| Estrutura | Vértices | Arestas | Papel |
|---|---|---|---|
| Grafo de habilidades | 142 habilidades | 252 relações, peso de similaridade em (0, 1] | Medir quão perto uma habilidade está da outra |
| Árvore de áreas | 33 áreas, altura 2 | pai-filho | Medir proximidade entre áreas (backend-node vs frontend-react) |
| Grafo bipartido de alocação | candidatas e vagas | nota de compatibilidade (0–100) | Distribuir candidatas a vagas no ótimo global |

## 2. Por que cada arquivo/função existe

| Arquivo / função | Por que existe |
|---|---|
| `Grafo.js` — lista de adjacência (`Map` de `Map`s), não direcionado e ponderado | É a estrutura base: para medir proximidade, as habilidades precisam de ligações com pesos. `adicionarAresta` grava os dois sentidos (a tabela no banco guarda cada par uma única vez; a classe simetriza ao carregar) e ignora laços. `deArestas` monta o grafo direto das linhas do banco. |
| `MinHeap.js` — heap binário, `push`/`pop` em O(log n) | Dijkstra exige expandir sempre o vértice de menor custo acumulado; a fila de prioridade é o que torna isso barato. Heap binário próprio em vez de biblioteca: o trabalho é didático e o tamanho do grafo (142 vértices) não pede mais. |
| `dijkstra.js` — `dijkstra(grafo, origens, {custoMax})` | Calcula, para cada habilidade, a maior similaridade alcançável a partir do que a candidata já sabe. **Multi-origem:** todas as habilidades da candidata entram com distância 0, então uma única execução serve para todas as 40 vagas. `custoMax` poda caminhos fracos (menos ruído). `caminho(pred, destino)` reconstrói a rota pelos predecessores — é o que alimenta a trilha de aprendizado. |
| `arvoreAreas.js` — `ArvoreAreas` com `ancestrais`, `distancia`, `afinidade` | Áreas têm hierarquia (TI > backend > backend-node). A distância até o ancestral comum mais próximo (LCA) mede proximidade: backend-node e backend-java estão a 2 passos; backend-node e frontend-react, a 4. Afinidade decai com a profundidade. |
| `hungaro.js` — `hungaroMin` (Kuhn-Munkres) + `emparelhamentoOtimo` | Escolher guloso a melhor nota disponível estraga o total (exemplo do `[[90, 80], [85, 20]]`: guloso dá 110, a troca certa dá 165). O método húngaro acha o emparelhamento de peso máximo no grafo bipartido. `hungaroMin` minimiza; `emparelhamentoOtimo` passa os negativos das notas para maximizar e transpõe matrizes retangulares. |
| `motorMatch.js` — `criarMotor` | O grafo sozinho dá similaridade; o motor transforma similaridade em decisões: `prepararCandidata` (um Dijkstra por candidata), `pontuar` (nota 0–100 com 4 componentes), `trilha` (caminho de estudo até o que falta), `ranquear` (vagas ordenadas) e `alocacaoOtima` (matriz de notas + húngaro, sobre listas completas; na API quem aloca é o `alocacao.service`). |
| `catalogo.service.js` — `relacionadas(id, limite)` | Segundo consumidor do grafo: roda um Dijkstra a partir de uma habilidade e devolve as vizinhas mais próximas (`exp(-custo)`), servindo `GET /catalogo/habilidades/:id/relacionadas` para sugerir habilidades afins. Limite entre 1 e 20 (padrão 6). |
| `alocacao.service.js` — `alocarMelhor` | Monta a matriz candidatas × vagas só com as vagas ativas da empresa e as inscrições feitas (par não inscrito vale 0), chama `emparelhamentoOtimo` direto e usa `SCORE_MINIMO = 40` fixo, aplicado depois de otimizar. |
| `grafo.service.js` — cache com `obterContexto`/`invalidarCache` | Montar o grafo exige 3 consultas ao banco; a estrutura é imutável entre edições do catálogo. Guardar a `Promise` em memória evita recarregar por requisição e evita corrida entre requisições simultâneas. `invalidarCache` força recarga após alterar habilidades, arestas ou áreas. |

## 3. Por que cada peso/constante tem esse valor

| Peso / constante | Valor | Por que |
|---|---|---|
| Peso das arestas | 0,3 a 0,9 (7 níveis) | Escala de similaridade definida a priori no seed: **0,9** quase intercambiáveis (javascript/typescript); **0,7** mesmo ecossistema (javascript-react, javascript-node); **0,5–0,6** alternativas da mesma categoria (javascript-vue 0,6; javascript-angular 0,5); **0,3–0,4** relações fracas. Não foi estimado de dados de uso — é a premissa mais forte do modelo (seção 8 de `GRAFOS.md`). |
| `custoAresta = max(0, -ln(peso))` | transformação | Similaridade de um caminho é o **produto** dos pesos; Dijkstra **soma** custos e acha o mínimo. O `-ln` converte produto em soma (ln do produto = soma dos ln) e maximizar o produto vira minimizar a soma dos `-ln`. Como peso ≤ 1, o custo nunca é negativo — condição de validade do Dijkstra. A similaridade final é `exp(-distância)`. |
| `SIM_MINIMA` | 0,25 (corte) | Caminhos cujo produto de pesos cai abaixo de 0,25 contam como zero. Mata ruído: ninguém "quase sabe" algo por uma cadeia fraca de 4 arestas. Como o menor peso do grafo é 0,3, toda aresta direta passa no corte; só cadeias fracas morrem. Equivale a `custoMax ≈ 1,386`. |
| `PESOS_PADRAO` do score | 0,55 / 0,20 / 0,15 / 0,10 | Habilidades são o núcleo do encaixe com uma vaga, por isso dominam; área vem depois; nível pesa pouco; preferências pesam só 10% **de propósito** (seção 9 de `GRAFOS.md`): pretensão salarial pode refletir desigualdades históricas de remuneração, e o peso baixo limita esse efeito numa plataforma para mulheres. Normalizados pela soma, então são ajustáveis sem quebrar a escala. |
| `PENALIDADE_OBRIGATORIA` | 0,7 | Requisito obrigatório com similaridade < 0,5 multiplica a nota por 0,7: penaliza sem eliminar. É uma decisão ética documentada — a nota é apoio à decisão, não filtro automático (Raghavan et al., 2019, motivam a transparência). |
| `base` da árvore | 0,7 por nível | Cada nível de hierarquia custa ~30% de afinidade: mesma área 1, pai-filho 0,7, netos distintos 0,49. Escolha de projeto; alternativas existem (Resnik 1995; Wu e Palmer 1994) e estão listadas como trabalho futuro. |
| Penalização de nível | acima: `1 − 0,15·d` (piso 0,5); abaixo: `1 − 0,4·d` (piso 0) | Candidata acima da vaga (overqualified) ainda serve — penalidade leve; candidata abaixo da exigência não serve — penalidade forte e assimétrica. |
| Preferências | híbrido = 0,5; salário = `min(1, máximo da vaga / pretensão)` | Híbrido é meio-compatível; "indiferente" não penaliza. Salário só pune quando a vaga não paga o mínimo pedido, proporcional à lacuna. |
| `minimo` da alocação | 40 | Descarta pares com nota abaixo de 40 depois de otimizar. Evita "casar por casar" pares ruins só para maximizar o total. (Tem um defeito conhecido — seção 4.1.) |
| Arredondamentos | nota inteira 0–100, componentes 0–100 | Simplifica exibição e comparação; cria empates que a alocação desempata pelo índice da vaga. |

## 4. Poderia ser feito diferente e melhor?

Sim. Em três níveis: o que é defeito de verdade, o que é alternativa algorítmica que vale a pena, e o que só valeria em outra escala.

### 4.1 Correção que vale a pena (defeito conhecido)

**Filtro `minimo` aplicado depois da otimização.** Com a matriz `[[70, 60], [45, 39]]` e mínimo 40, o húngaro escolhe 70 + 39 = 109, o par de 39 é descartado e sobra só 70 — quando 60 + 45 = 105 manteria os dois pares. O resultado não é "o melhor sujeito ao mínimo". Correção: zerar as notas abaixo do mínimo **antes** de otimizar (ou usar fluxo de custo mínimo com limite inferior). Já listado como trabalho futuro em `GRAFOS.md`.

### 4.2 Alternativas algorítmicas que melhorariam o código

1. **Pré-calcular similaridade de todos os pares.** O grafo é estático (142 vértices); o Dijkstra é executado **por candidata** a cada request. Dá para rodar 142 Dijkstras (ou Floyd-Warshall) **uma vez** ao montar o grafo e guardar a matriz 142×142 de similaridades. A nota de um requisito vira "máximo da similaridade entre as habilidades da candidata e o alvo" — sem Dijkstra em request nenhum. Ganho real de desempenho e código mais simples; custo de memória trivial (~20 mil números).
2. **Pesos aprendidos em vez de definidos à mão.** Os pesos das arestas são a premissa mais fraca do modelo. Com dados reais, dá para estimar similaridade por co-ocorrência de habilidades em currículos e vagas, ou por embeddings (node2vec, skill2vec). O experimento de sensibilidade mostra que o ranking é **estável** a perturbações de ±0,20 nos pesos — mas estável não é o mesmo que correto. Essa é a melhoria de maior impacto, e depende de sair dos dados simulados.
3. **Emparelhamento estável como alternativa ou comparação.** O húngaro maximiza a soma das notas, mas não garante estabilidade (uma candidata e uma vaga podem preferir ficar juntas). Gale-Shapley é a alternativa clássica; num mercado de verdade, estabilidade importa tanto quanto o total. Comparar os dois é trabalho futuro listado.

### 4.3 Alternativas que NÃO valeriam a pena nesta escala

- **Heap de Fibonacci** ou Dijkstra com *decrease-key*: o heap binário com inserção preguiçosa (entradas repetidas descartadas ao sair) é o padrão prático moderno; com 142 vértices, a diferença teórica de complexidade é invisível.
- **LCA em O(1)** (Harel-Tarjan, Bender): a árvore tem altura 2. Subir a lista de ancestrais já é praticamente O(1) aqui.
- **GNN / PinSage**: representação aprendida do grafo inteiro só faz sentido com volume de dados real e muito maior. Hoje seria complexidade sem retorno.

### 4.4 Melhorias de modelo (dizem respeito às limitações, não ao código)

- Só a habilidade **mais próxima** conta; várias vizinhas não acumulam evidência (uma pessoa com 3 linguagens próximas de Python tem a mesma nota que quem tem 1). Alternativas: soma suavizada das top-k similaridades, ou similaridade por passeios aleatórios (Personalized PageRank).
- O grafo tem **dois componentes desconectados** (técnicas e gestão/comunicação): afinidade entre eles é sempre zero.
- Anos de experiência não entram no cálculo.
- O teste "habilidade oculta" favorece o grafo por construção — mede robustez, não acerto.

### 4.5 Resumo

| Mudança | Vale? | Por quê |
|---|---|---|
| Zerar notas < mínimo antes do húngaro | Sim, corrigiria resultado subótimo | Erro real, correção pequena |
| Matriz de similaridade pré-calculada | Sim | Remove Dijkstra por request; grafo é estático |
| Pesos estimados de dados | Sim (quando houver dados reais) | Remove a premissa mais fraca |
| Gale-Shapley para comparar | Talvez | Objetivo diferente (estabilidade vs total) |
| Fibonacci heap / LCA O(1) / GNN | Não nesta escala | Complexidade sem ganho prático |
