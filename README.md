# ELAB 🚀

Rede profissional que conecta colaboradoras (mulheres em tecnologia) a empresas: vagas, eventos, palestras e bolsas de estudo. O diferencial é um **motor de compatibilidade baseado em teoria de grafos**, que ranqueia vagas para as colaboradoras, ranqueia candidatas para as empresas e sugere trilhas de aprendizado.

Projeto interdisciplinar do curso de Sistemas de Informação (IFMG), com a teoria de grafos como eixo técnico.

## 🌟 Visão geral

O ELAB fomenta a equidade de gênero na área de tecnologia. A colaboradora monta um perfil estilo currículo (experiências, formações, áreas de interesse, habilidades e preferências) e vê o quanto cada vaga combina com ela, com a explicação do cálculo. A empresa publica vagas com requisitos estruturados e vê quem se encaixa melhor.

### 🛠️ Tecnologias

- **Frontend:** HTML5, CSS3 e JavaScript ES6+ com ES Modules (sem framework)
- **Backend:** Node.js e Express, em camadas (routes, controllers, services, repositories)
- **Banco de dados:** MySQL/MariaDB com migrations versionadas
- **Autenticação:** JWT e bcrypt
- **Segurança:** helmet (CSP, sem JavaScript inline), express-validator, prepared statements, rate limit nas rotas de autenticação, validação de CNPJ e uploads (currículo, foto e banner) conferidos pela assinatura real do arquivo, com imagens reprocessadas pelo sharp
- **Imagens:** foto de perfil e banner de publicação convertidos para WebP, servidos só em `/media/fotos` e `/media/postagens`

---

## ✨ Funcionalidades

### 👩‍💻 Para colaboradoras
- **Cadastro em 6 etapas:** o wizard de `cadastro.html` cria a conta na etapa 1 e, nas seguintes, grava área de interesse, habilidades com faixa de tempo (`<1 ano`, `1–2`, `3–5`, `>5`), experiências, formações e preferências — cada etapa usa os endpoints do perfil e salva na hora, sem rascunho no navegador. Ao reabrir, a colaboradora retoma de onde parou; a revisão final mostra a completude e leva ao feed já ranqueado.
- **Sugestões por grafo:** no passo de habilidades, "quem usa X costuma saber também" traz as vizinhas mais próximas no grafo de habilidades (`GET /catalogo/habilidades/:id/relacionadas`), calculadas por Dijkstra sobre o grafo em cache; basta um clique para adicionar.
- **Perfil completo:** dados pessoais, experiências, formações, áreas de atuação com nível de interesse, habilidades, preferências (modalidade e pretensão), foto de perfil (WebP gerado no servidor) e upload de currículo (PDF ou DOCX, até 5 MB), com barra de completude.
- **Feed ranqueado:** vagas ordenadas por compatibilidade, com selo de porcentagem.
- **Detalhe da vaga:** explica "por que deu X%" (habilidades, área, nível e preferências), mostra a situação de cada requisito e a **trilha de aprendizado** até as habilidades que faltam.
- **Candidaturas:** envio de mensagem, protocolo de confirmação e histórico no perfil (vindo do servidor), com a nota de compatibilidade de cada vaga, busca e filtro por tipo.

### 🏢 Para empresas
- **Painel de publicações:** criação de vaga, evento, palestra ou bolsa. Vagas aceitam área, nível, modalidade, faixa salarial e requisitos com importância (1 a 5) e obrigatoriedade. A lista das publicações tem busca, filtro por tipo e paginação. Cada publicação pode receber um **banner** (JPEG, PNG ou WebP até 2 MB), exibido no feed e no detalhe.
- **Candidaturas dentro da vaga:** a página de detalhe mostra as inscritas ordenadas por score, com as habilidades que faltam e o aviso de requisito obrigatório ausente, com busca e filtros por compatibilidade e por requisito obrigatório. Só a empresa dona da vaga enxerga.
- **Currículo da candidata:** a empresa dona da vaga baixa o currículo (PDF/DOCX) de cada inscrita pelo botão no card, sem o arquivo ficar exposto em URL pública. A rota confere que a oportunidade é da empresa **e** que a colaboradora realmente se inscreveu nela.
- **Alocação ótima:** distribui as candidatas entre as vagas da empresa maximizando o score total.
- **Moderação:** publicações nascem pendentes e só entram no feed depois de aprovadas; a empresa dona acompanha o estado e o motivo da rejeição.

### 🛡️ Para a administradora
- **Aprovação de empresas:** fila de cadastros com e-mail e CNPJ, filtro por status; rejeitar exige motivo. Empresa pendente ou rejeitada não publica.
- **Moderação de publicações:** fila de publicações pendentes; aprovar libera no feed, no ranking e nas inscrições, e rejeitar exige motivo. Trocar o banner de uma publicação aprovada devolve o estado para pendente.

### 🔎 Listas
Feed, vagas, oportunidades, painel da empresa, candidaturas e histórico usam o mesmo componente (`frontend/js/core/lista.js`): busca, filtros e paginação no topo e no rodapé. A filtragem acontece no navegador.

---

## 🧠 Motor de grafos

O código fica em `backend/src/graph/`. O grafo de habilidades e a árvore de áreas são lidos do banco e mantidos em cache, então habilidade ou aresta nova entra no match sem mudar código.

**Pontuação (0 a 100):** 55% habilidades + 20% área + 15% nível + 10% preferências. Habilidade obrigatória ausente multiplica o score por 0,7.

| Conceito de grafos | Onde aparece |
|---|---|
| Grafo não direcionado e ponderado (lista de adjacência) | `graph/Grafo.js`, arestas na tabela `Habilidades_Relacionadas` |
| Fila de prioridade (min-heap) | `graph/MinHeap.js` |
| Caminho mínimo (Dijkstra multi-origem) | `graph/dijkstra.js`: custo da aresta `-ln(peso)`, logo o menor caminho é o maior produto de pesos; similaridade `exp(-distância)` |
| Árvore e ancestral comum (LCA) | `graph/arvoreAreas.js`: afinidade de área `0,7^distância` |
| Grafo bipartido e emparelhamento de peso máximo (algoritmo húngaro) | `graph/hungaro.js`, usado em `POST /match/alocacao` |
| Trilha de aprendizado (caminho mínimo até a habilidade que falta) | `motorMatch.js` e `GET /match/trilha/:vagaId` |
| Vaga e habilidade como arestas ponderadas | tabela `Oportunidades_Habilidades` (importância e obrigatoriedade) |

---

## 🗄️ Modelo de dados

| Tabela | Papel |
|---|---|
| `Usuarios` | Login e papel (`profissional`, `entidade_parceira`, `admin`) |
| `Profissionais` | Perfil da colaboradora (1:1 com `Usuarios`) |
| `Entidades_Parceiras` | Perfil da empresa (1:1 com `Usuarios`) |
| `Experiencias_Profissionais`, `Formacoes_Academicas` | Itens do currículo |
| `Preferencias_Profissional` | Modalidade e pretensão salarial |
| `Areas_Atuacao` | Árvore de áreas (autorreferência) |
| `Profissional_Areas` | Áreas de interesse da colaboradora, com nível de interesse |
| `Habilidades` | Catálogo de habilidades |
| `Habilidades_Relacionadas` | Arestas ponderadas do grafo de habilidades |
| `Habilidades_Profissional` | Habilidades da colaboradora, com anos de experiência |
| `Oportunidades` | Vagas, eventos, palestras e bolsas (coluna `tipo`) |
| `Oportunidades_Habilidades` | Requisitos da vaga (importância e obrigatoriedade) |
| `Cadastros_Oportunidades` | Candidaturas e inscrições (N:N), com mensagem e protocolo |

Colunas de moderação e mídia: `Entidades_Parceiras.status_aprovacao`/`motivo_rejeicao` (aprovação da empresa), `Oportunidades.status_moderacao`/`motivo_moderacao`/`moderada_em` (fila de publicações), `Usuarios.foto_arquivo` (foto de perfil) e `Oportunidades.imagem_arquivo` (banner).

---

## 🚀 Como executar

### 🐳 Tudo em Docker (recomendado)

Um comando sobe banco, backend e frontend. O container da aplicação espera o MariaDB, aplica as migrations, carrega o catálogo e sobe o Express — front e API na mesma porta.

```bash
cp .env.docker.example .env        # ajuste o JWT_SECRET (openssl rand -hex 32)
docker compose up --build          # http://localhost:3000
```

- Banco: MariaDB 10.11 (mesma versão usada no desenvolvimento), com volume `db_dados`.
- As credenciais do banco usam o prefixo `ELAB_` (`ELAB_DB_USER`, `ELAB_DB_PASSWORD`...) justamente para que um `DB_USER`/`DB_PASSWORD` exportado no shell não sobrescreva o `.env` e faça o app logar em outra conta. `NODE_ENV` é fixo em `production` pelo mesmo motivo (log no formato `combined`).
- **Renomeie as variáveis com `ELAB_` no seu `.env`:** um `.env` antigo com `DB_USER`/`DB_PASSWORD` não é lido pelo compose; o app cai no default `elab`. Use o `.env.docker.example` como base.
- Uploads (`fotos`, `postagens`, `curriculos`): volume `uploads`, preservados entre recriações.
- Migrations e seed rodam no boot e são idempotentes; reiniciar não duplica nada. Desligue com `RUN_MIGRATIONS=false` / `RUN_SEED=false`.
- **Perfis de demonstração:** o boot do container cria apenas o schema e o catálogo — **não** cria usuárias. Para poder entrar com `admin@elab.com`, `empresa1..8@elab.com` ou `colab1..100@elab.com` (senha `demo12345`), rode uma vez:
  ```bash
  docker compose exec app npm run seed:demo
  ```
  Sem isso a tabela `Usuarios` fica vazia e o login falha (o app em si sobe normalmente). É **destrutivo**: apaga todas as usuárias, exceto a administradora.
- Parar: `docker compose stop`. Apagar também os dados: `docker compose down -v` (**destrutivo**).

#### Comandos do dia a dia

```bash
docker compose up -d --build       # sobe (ou recompila) em segundo plano
docker compose ps                  # estado e health de app e db
docker compose logs -f app         # acompanha os logs do app
docker compose restart app         # reinicia só o app (migrations/seed re-rodam)
docker compose stop                # desliga mantendo os dados
docker compose down                # remove os containers (volumes preservados)
docker compose down -v             # remove containers + dados (DESTRUTIVO)
```

**Se mudar o Dockerfile ou `package.json`:** `docker compose up -d --build` recompila a imagem. Se mudar só o `docker-compose.yml` ou o `.env`, `docker compose up -d` já recria os containers afetados.

**Se mudar `ELAB_DB_*` depois do primeiro boot:** o MariaDB criou a conta no primeiro boot; o volume guarda a credencial antiga. Use `docker compose down -v` para recriar o banco do zero (apaga os dados).

#### Como ler os logs

O entrypoint imprime cada etapa com o prefixo `[entrypoint]`:

```text
[entrypoint] aguardando banco (ECONNREFUSED)...    # esperando o MariaDB subir
[entrypoint] banco pronto em db:3306/elab
[entrypoint] aplicando migrations
Nenhuma migration pendente. Banco atualizado.      # ou "Aplicando: 0XX_..."
[entrypoint] carregando catalogo (seed idempotente)
  Areas_Atuacao: 33 registro(s) sincronizado(s)
Servidor rodando em http://localhost:3000
```

- `aguardando banco (...)` por alguns segundos é normal no primeiro boot.
- `ER_ACCESS_DENIED_ERROR` repetido indica credencial divergente entre app e banco — confira se o `.env` usa `ELAB_DB_*` e recrie o banco se mudou as credenciais (`down -v`).
- Uma requisição por linha (`GET /api/v1/... 200`) vem do morgan; em produção o formato é o `combined` do Apache.

Logs de um serviço só, com timestamp, ou desde um horário:

```bash
docker compose logs -f --timestamps app
docker compose logs --since 10m db
docker compose logs --tail=100 app
```

#### Rodar os testes

Com a stack no ar, rode a suíte **dentro do container do app**:

```bash
docker compose exec -e BASE_URL=http://127.0.0.1:3000/api/v1 app npm test
```

A suíte cria dados temporários e remove tudo no final. Ao terminar, cada uma das 11 suítes imprime `TUDO OK`, e o processo sai com código 0. Para conferir o código de saída e guardar o log:

```bash
docker compose exec -T -e BASE_URL=http://127.0.0.1:3000/api/v1 app npm test > /tmp/testes.log 2>&1; echo "exit=$?"
grep -c 'TUDO OK' /tmp/testes.log    # deve ser 11
```

O compose sobe `AUTH_RATE_LIMIT_MAX=200` porque a suíte faz ~35 logins/registros; em ambiente público, reduza para ~20 (padrão do app). O limitador é em memória com janela de 15 min, então rodadas seguidas muito próximas podem esbarrar em `429` — espere a janela ou reinicie o app (`docker compose restart app`) entre rodadas.

#### Inspecionar o banco

```bash
# As variáveis vêm do próprio container, então funciona mesmo se você trocou
# ELAB_DB_USER / ELAB_DB_PASSWORD / ELAB_DB_NAME no .env.
docker compose exec -T db sh -c 'mariadb -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" "$MARIADB_DATABASE" -e "SHOW TABLES;"'
docker compose exec -T db sh -c 'mariadb -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" "$MARIADB_DATABASE" -e "SELECT COUNT(*) FROM Habilidades;"'
```

Sessão interativa (para explorar à mão):

```bash
docker compose exec db sh -c 'exec mariadb -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" "$MARIADB_DATABASE"'
```

Se você manteve as credenciais padrão, o atalho abaixo também serve:

```bash
docker compose exec db mariadb -uelab -pelab_dev elab -e 'SHOW TABLES;'
```

**Cliente gráfico (DBeaver, TablePlus...)** — o compose publica o MariaDB em `127.0.0.1:3307` (só no loopback; a porta 3306 do host fica livre para um MySQL local). Configure a conexão com:

| Campo | Valor |
|---|---|
| Host | `127.0.0.1` |
| Porta | `3307` |
| Banco | `elab` |
| Usuário | `elab` |
| Senha | `elab_dev` |

O usuário `root` (`elab_root_dev`) também serve, mas o `elab` basta para ler e escrever nas tabelas do app. Se você trocou `ELAB_DB_USER`/`ELAB_DB_PASSWORD` no `.env`, use esses valores. Para publicar em rede (outra máquina), troque `127.0.0.1:3307:3306` por `3307:3306` no `docker-compose.yml` — só faça isso ciente de que o banco fica acessível a quem alcançar a porta.

#### Diagnóstico rápido

| Sintoma | Causa provável / o que fazer |
|---|---|
| `app` unhealthy, logs com `aguardando banco` em loop | banco ainda subindo (aguarde) ou credencial divergente (veja `ER_ACCESS_DENIED_ERROR`) |
| `429` nos testes | rate limit por IP estourou; `docker compose restart app` ou espere 15 min |
| `port is already allocated` | outra coisa usa a porta 3000; mude `APP_PORT` no `.env` |
| `JWT_SECRET` ausente | copie `.env.docker.example` para `.env` e preencha |
| uploads somem após recriar | confira o volume `uploads`; `down -v` apaga tudo |
| app loga como `root` / `Access denied` | há `DB_USER`/`DB_PASSWORD` antigos no shell ou no `.env`; use as chaves `ELAB_DB_*` |
| mudou `ELAB_DB_*` e o banco não aceita | o volume guarda a conta do primeiro boot; `docker compose down -v` recria |
| build falha em `npm ci` | `package-lock.json` divergente do `package.json`; rode `npm install` em `backend/` e commite o lock |

### ⚡ Rodar tudo localmente (banco + back + front)

O frontend **não tem servidor próprio**: o mesmo Express do backend serve os arquivos da pasta `frontend/`. Então subir o backend já entrega o front. Fluxo completo:

```bash
# 1. Banco (uma vez só; depois use docker start/stop)
docker run -d --name elab-mysql -p 3306:3306 \
  -e MYSQL_ALLOW_EMPTY_PASSWORD=yes -e MYSQL_DATABASE=elab mysql:8

# 2. Backend + frontend
cd backend
npm install
cp .env.example .env            # ajuste o JWT_SECRET
npm run migrate                 # cria as tabelas
npm run seed                    # catálogo (áreas, habilidades)
npm run seed:demo               # opcional: dados de demonstração
npm run dev                     # sobe back + front em http://localhost:3000
```

Abra `http://localhost:3000` no navegador. Backend e frontend rodam no mesmo processo e na mesma porta. Os passos detalhados estão abaixo.

### 📋 Pré-requisitos
- Node.js
- Docker (recomendado) para subir o banco, ou um MySQL/MariaDB instalado na máquina

### 🐳 Banco via Docker (recomendado)

O jeito mais rápido de ter o banco no ar, sem instalar MySQL no sistema. **Rode o `docker run` só uma vez:**

```bash
docker run -d --name elab-mysql -p 3306:3306 \
  -e MYSQL_ALLOW_EMPTY_PASSWORD=yes \
  -e MYSQL_DATABASE=elab \
  mysql:8
```

Isso cria o container, publica a porta `3306` na sua máquina e já cria o banco `elab`, batendo com o `.env.example`. O primeiro boot do MySQL leva alguns segundos; espere a mensagem `ready for connections` antes de rodar o migrate.

No dia a dia você só liga e desliga o container (os dados são preservados):

```bash
docker start elab-mysql   # liga o banco
docker stop elab-mysql    # desliga quando terminar
```

> Use `docker start`/`stop` no dia a dia. `docker rm elab-mysql` **destrói** o container e os dados; aí seria preciso recriar com `docker run` e rodar migrate/seed de novo.

Detalhes e a alternativa com MySQL nativo: [`backend/db/README.md`](backend/db/README.md).

### ⚙️ Backend
Com o banco no ar (container ligado):
```bash
cd backend
npm install
cp .env.example .env
# edite o .env com o segredo do JWT (as credenciais do banco já batem com o Docker acima)
npm run migrate   # cria e atualiza as tabelas (migrations 001 a 026)
npm run seed      # carrega o catálogo: áreas, habilidades e relações entre habilidades
npm run dev       # servidor em http://localhost:3000
```

O seed carrega **apenas dados de referência**, sem usuárias, vagas ou inscrições falsas. Ele é idempotente e lê `backend/db/seeds/seeds.config.json` e os JSONs em `backend/db/seeds/data/`.

### 🎭 Dados de demonstração (opcional)
Com o banco no ar (container ligado):
```bash
npm run seed:demo
```
> ⚠️ **Destrutivo:** apaga todos os usuários, exceto `admin@elab.com`, e recria os dados de demonstração. Faça backup antes se o banco tiver algo que importe.

Cria 8 empresas aprovadas, 40 vagas aprovadas, 8 eventos, palestras e bolsas, 100 colaboradoras e 429 candidaturas. A semente é fixa, então o resultado é sempre o mesmo. A tela de login tem botões de conta demo.

| Contas | E-mail | Senha |
|---|---|---|
| Administradora | `admin@elab.com` | `demo12345` |
| Empresas | `empresa1@elab.com` a `empresa8@elab.com` | `demo12345` |
| Colaboradoras | `colab1@elab.com` a `colab100@elab.com` | `demo12345` |

Para criar a administradora fora do demo:

```bash
ADMIN_EMAIL=admin@elab.com ADMIN_SENHA='sua-senha' npm run admin:criar
```

`empresa1` e `empresa2` recebem de 10 a 16 candidatas por vaga. `colab1` e `colab2` têm perfil completo e candidaturas, ideais para demonstrar o match.

### 🖥️ Frontend
Não há passo separado nem build: o próprio Express serve a pasta `frontend/` (via `express.static` no `server.js`). Com o `npm run dev` do backend rodando, o front já está no ar — abra `http://localhost:3000`.

### 🧪 Testes
Com o servidor rodando, dentro de `backend/`:
```bash
npm test
```

Em Docker, o comando está na seção [Tudo em Docker](#-tudo-em-docker-recomendado) (role os testes dentro do container do app).

Roda onze suítes: grafo (algoritmos e motor, com grafos pequenos de resposta conhecida), perfil, match, candidatos, criação de vaga, alocação, admin, moderação, imagem, foto de perfil e onboarding (registro da colaboradora, habilidades com faixas de tempo, retomada do wizard e sugestões por grafo). As suítes de API criam dados temporários e removem tudo no final.

---

## 🔌 API (`/api/v1`)

Resposta padrão: `{ "sucesso": true, "dados": ... }`. Erros seguem o mesmo envelope, com o status HTTP adequado.

| Grupo | Rotas | Acesso |
|---|---|---|
| Auth | `POST /auth/registrar`, `POST /auth/login` | público |
| Catálogo | `GET /catalogo/habilidades`, `/areas`, `/opcoes` | público |
| | `GET /catalogo/habilidades/:id/relacionadas?limite=6` | público (vizinhas no grafo, similaridade `exp(-distância)`) |
| Oportunidades | `GET /oportunidades`, `GET /oportunidades/:id` | público |
| | `GET /oportunidades/minhas-inscricoes` | colaboradora (histórico, com nota de compatibilidade nas vagas) |
| | `POST /oportunidades/:id/inscricoes` | colaboradora |
| | `GET /oportunidades/minhas`, `POST /oportunidades`, `GET /oportunidades/:id/candidatos` | empresa (candidatos só da própria vaga) |
| | `GET /oportunidades/:id/candidatos/:profissionalId/curriculo` | empresa (só da própria vaga e só se a colaboradora se inscreveu) |
| | `PUT/DELETE /oportunidades/:id/imagem` | empresa (dona da publicação) |
| Perfil | `GET/PUT /perfil`, `GET /perfil/completo` | autenticado / colaboradora |
| | `PUT /perfil/dados`, `/preferencias`, `/areas`, `/habilidades` | colaboradora |
| | `PUT /perfil/onboarding` | colaboradora (etapa atual e conclusão do wizard) |
| | `/perfil/experiencias` e `/perfil/formacoes` (CRUD) | colaboradora |
| | `POST/GET/DELETE /perfil/curriculo` | colaboradora |
| | `POST/DELETE /perfil/foto` | colaboradora |
| Match | `GET /match/vagas`, `GET /match/trilha/:vagaId` | colaboradora |
| | `POST /match/alocacao` | empresa |
| Admin | `GET /admin/empresas`, `PUT /admin/empresas/:id/status` | admin |
| | `GET /admin/oportunidades`, `PUT /admin/oportunidades/:id/moderacao` | admin |
| Mídia | `GET /media/fotos/:arquivo`, `GET /media/postagens/:arquivo` | público (arquivos WebP) |

---

## 📂 Estrutura do projeto

```
.
├── Dockerfile            # imagem do app (back + front no mesmo Express)
├── docker-compose.yml    # app + MariaDB, volumes de banco e uploads
├── .env.docker.example   # variáveis do compose (copie para .env)
├── frontend/             # HTML, CSS e JS (ES Modules)
│   └── js/
│       ├── core/         # dom, api, state, forms, render, lista, match, candidatas, avatar, curriculo, vagaForm...
│       └── pages/        # um módulo por página (inclui admin)
└── backend/
    ├── server.js         # monta o Express e as rotas
    ├── src/
    │   ├── config/       # variáveis de ambiente
    │   ├── routes/       # endpoints e validações
    │   ├── controllers/  # orquestração das requisições
    │   ├── services/     # regras de negócio
    │   ├── repositories/ # queries SQL
    │   ├── middlewares/  # auth, validação, rate limit, upload
    │   └── graph/        # motor de grafos e de match
    ├── db/
    │   ├── pool.js       # conexões MySQL e transações
    │   ├── migrate.js    # runner de migrations (lock, checksum, idempotente)
    │   ├── migrations/   # 001 a 026
    │   ├── seed.js       # seed do catálogo, idempotente
    │   ├── seed-demo.js  # seed de demonstração (destrutivo)
    │   ├── criar-admin.js # cria a conta admin (npm run admin:criar)
    │   └── seeds/        # configuração e JSONs do catálogo e da demonstração
    ├── uploads/          # fotos, banners e currículos (não versionado)
    ├── docker/           # entrypoint do container (espera banco, migrate, seed)
    └── scripts/          # suítes de teste (11 no npm test)
```

> Migrations já aplicadas nunca são editadas: qualquer mudança de esquema vira uma migration nova. A 020 removeu tabelas legadas sem uso (`Eventos`, `Cadastros_Eventos` e `Habilidades_Oportunidade`).

---

## ⚠️ Limitações conhecidas

- Os pesos do score (55/20/15/10) e o fator 0,7 são escolhas de projeto, ainda sem validação experimental contra um baseline simples (por exemplo, similaridade de Jaccard entre tags).
- Não há ciclo de vida de candidatura: a empresa não altera o status (em análise, aprovada, recusada) e a colaboradora não cancela.
- Não há recuperação de senha nem exclusão de conta.
- A moderação não guarda histórico: cada decisão sobrescreve o motivo anterior da empresa ou da publicação.
- As imagens ficam no disco local da instância; não há storage externo nem CDN.
- O score é uma ferramenta de apoio e não deve ser usado como filtro eliminatório: a página mostra o motivo de cada nota justamente para manter o cálculo transparente.
- Busca, filtros e paginação rodam no navegador; com volume grande, seria preciso paginar no servidor.
- Alguns serviços consultam o banco em loop (por candidata ou por vaga), adequado ao volume atual.

---

## 📚 Documentação

| Pasta ou arquivo | Conteúdo |
|---|---|
| [`docs/es/`](docs/es/README.md) | Engenharia de software: requisitos, histórias de usuário, casos de uso, arquitetura e testes |
| [`docs/bd/`](docs/bd/README.md) | Banco de dados: modelo ER, dicionário de dados, normalização, índices e consultas |
| [`docs/GRAFOS.md`](docs/GRAFOS.md) | Teoria de grafos no projeto e experimento contra baselines |
| [`backend/db/README.md`](backend/db/README.md) | Migrations, runner e segurança do banco |
| [`docs/deploy-railway.md`](docs/deploy-railway.md) | Passo a passo de deploy gratuito no Railway (back + front + MySQL) |

---
## 🎨 Identidade visual
Paleta em tons de roxo, rosa e lilás, pensada para criar um ambiente acolhedor para a comunidade feminina de tecnologia.

---

**Desenvolvido por:** Caio Vitor, David Rodrigues, Jonathan Alexandre, Igor Barbosa, Isabelle Pascini e Mateus Batista.