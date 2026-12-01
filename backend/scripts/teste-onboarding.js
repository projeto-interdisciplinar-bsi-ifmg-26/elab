// Teste ponta a ponta do onboarding da colaboradora (wizard de cadastro).
// Requer o servidor rodando (npm run dev em outro terminal).
// Cria candidata e empresa temporarias e REMOVE tudo no final.
const bcrypt = require('bcryptjs');
const { query, closePool } = require('../db/pool');
const { aprovarEmpresa } = require('./_aprovar');

const BASE = process.env.BASE_URL || 'http://localhost:3000/api/v1';
const stamp = Date.now();
const emailProf = 'teste.onb.' + stamp + '@elab.test';
const emailEmp = 'teste.onbemp.' + stamp + '@elab.test';
const SENHA = 'senha12345';
let token = '';
let falhas = 0;

async function chamar(metodo, rota, corpo) {
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  let body;
  if (corpo) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(corpo);
  }
  const r = await fetch(BASE + rota, { method: metodo, headers, body });
  const tipo = r.headers.get('content-type') || '';
  const dados = tipo.includes('json') ? await r.json() : await r.text();
  return { status: r.status, dados };
}

function conferir(nome, cond, detalhe) {
  const msg = cond ? '' : ' -> ' + JSON.stringify(detalhe);
  console.log((cond ? 'OK     ' : 'FALHOU ') + nome + msg);
  if (!cond) falhas++;
}

const dadosDe = (r) => (r.dados && r.dados.dados) || null;

async function main() {
  // ---- 1. Registro e login criam a conta ja com onboarding pendente ----
  let r = await chamar('POST', '/auth/registrar', {
    nome: 'Teste Onboarding', email: emailProf, senha: SENHA, tipo: 'profissional'
  });
  conferir('registrar colaboradora', [200, 201].includes(r.status), r);

  r = await chamar('POST', '/auth/login', { email: emailProf, senha: SENHA });
  const login = dadosDe(r);
  token = login && login.token;
  conferir('login devolve token', !!token, r);
  conferir('login devolve tipo cru profissional', login && login.tipo === 'profissional', login && login.tipo);
  conferir(
    'onboarding inicial e etapa 0 nao concluido',
    login && login.onboarding && login.onboarding.etapa === 0 && login.onboarding.concluido === false,
    login && login.onboarding
  );
  if (!token) return;

  r = await chamar('GET', '/perfil');
  const perfil = dadosDe(r);
  conferir('perfil expoe o tipo de frente colaboradora', perfil && perfil.tipo === 'colaboradora', perfil && perfil.tipo);

  // ---- 2. Catalogo publico (o passo 2/3 usa sem token) ----
  const guardado = token;
  token = '';
  r = await chamar('GET', '/catalogo/habilidades');
  conferir('catalogo de habilidades responde sem token', r.status === 200 && Array.isArray(dadosDe(r)), r);
  r = await chamar('GET', '/catalogo/areas');
  const areas = (dadosDe(r) || {}).lista || [];
  const area = areas.find((a) => a.slug === 'backend-node');
  conferir('catalogo de areas traz backend-node', !!area, areas.length);
  const hab = dadosDe(await chamar('GET', '/catalogo/habilidades')) || [];
  token = guardado;
  if (!area) return;

  const pegar = (nome) => hab.find((h) => h.nome === nome);
  const js = pegar('javascript');
  const ts = pegar('typescript');
  const node = pegar('node');
  const python = pegar('python');
  conferir('catalogo tem as habilidades do teste', [js, ts, node, python].every(Boolean), {
    js: !!js, ts: !!ts, node: !!node, python: !!python
  });
  if (![js, ts, node, python].every(Boolean)) return;

  // ---- 3. Passo 2: areas com interesse; passo 3: habilidades com faixas ----
  r = await chamar('PUT', '/perfil/areas', { areas: [{ areaId: area.id, interesse: 5 }] });
  conferir('salvar areas de interesse', r.status === 200 && dadosDe(r).areas.length === 1, r);

  r = await chamar('PUT', '/perfil/habilidades', {
    habilidades: [
      { habilidadeId: js.id, anos: 0.5 },
      { habilidadeId: ts.id, anos: 1.5 },
      { habilidadeId: node.id, anos: 4 }
    ]
  });
  const salvas = dadosDe(r);
  conferir('salvar habilidades com faixas de tempo', r.status === 200 && salvas.habilidades.length === 3, r);
  // DECIMAL(3,1) chega como string do MySQL; comparo pelo valor numerico.
  const porId = Object.fromEntries((salvas.habilidades || []).map((h) => [h.habilidadeId, Number(h.anos)]));
  conferir(
    'faixas persistem como numeros (0.5 / 1.5 / 4)',
    porId[js.id] === 0.5 && porId[ts.id] === 1.5 && porId[node.id] === 4,
    porId
  );

  // ---- 4. Validacoes do passo 3 ----
  r = await chamar('PUT', '/perfil/habilidades', { habilidades: [{ habilidadeId: 999999, anos: 1.5 }] });
  conferir('habilidade fora do catalogo retorna 400', r.status === 400, r);
  r = await chamar('PUT', '/perfil/habilidades', {
    habilidades: [{ habilidadeId: js.id, anos: 1.5 }, { habilidadeId: js.id, anos: 4 }]
  });
  conferir('duplicatas sao deduplicadas', r.status === 200 && dadosDe(r).habilidades.length === 1, r);
  r = await chamar('PUT', '/perfil/habilidades', { habilidades: [{ habilidadeId: js.id, anos: -1 }] });
  conferir('anos negativos retorna 400', r.status === 400, r);
  r = await chamar('PUT', '/perfil/habilidades', {
    habilidades: Array.from({ length: 31 }, (_, i) => ({ habilidadeId: i + 1, anos: 1.5 }))
  });
  conferir('mais de 30 habilidades retorna 400', r.status === 400, r.status);

  // volta ao conjunto bom para o match
  r = await chamar('PUT', '/perfil/habilidades', {
    habilidades: [
      { habilidadeId: js.id, anos: 0.5 },
      { habilidadeId: ts.id, anos: 1.5 },
      { habilidadeId: node.id, anos: 4 }
    ]
  });
  conferir('reposicao do conjunto de habilidades', r.status === 200 && dadosDe(r).habilidades.length === 3, r);
  const totalDb = await query(
    'SELECT COUNT(*) AS n FROM Habilidades_Profissional hp JOIN Profissionais p ' +
      'ON p.idProfissionais = hp.Profissionais_idProfissionais JOIN Usuarios u ' +
      'ON u.idUsuario = p.Usuario_idUsuario WHERE u.email = ?',
    [emailProf]
  );
  conferir('banco guarda exatamente 3 habilidades (substituicao idempotente)', Number(totalDb[0].n) === 3, totalDb);

  // ---- 5. Habilidades relacionadas: grafo pequeno de resposta conhecida ----
  r = await chamar('GET', '/catalogo/habilidades/' + node.id + '/relacionadas?limite=3');
  const rel = dadosDe(r) || [];
  conferir('relacionadas de node responde 200', r.status === 200 && Array.isArray(rel), r);
  conferir('relacionada mais proxima e express com similaridade 0.9', rel[0] && rel[0].nome === 'express' && Math.abs(rel[0].similaridade - 0.9) < 1e-6, rel[0]);
  conferir('similaridades em ordem decrescente', rel.every((x, i) => i === 0 || rel[i - 1].similaridade >= x.similaridade), rel);
  r = await chamar('GET', '/catalogo/habilidades/' + node.id + '/relacionadas?limite=1');
  conferir('limite e respeitado', r.status === 200 && dadosDe(r).length === 1, r);
  r = await chamar('GET', '/catalogo/habilidades/999999/relacionadas');
  conferir('relacionadas de habilidade inexistente retorna 404', r.status === 404, r);

  // ---- 6. Onboarding: etapa salva e retomada ----
  r = await chamar('PUT', '/perfil/onboarding', { etapa: 3, concluido: false });
  conferir('salvar etapa 3', r.status === 200 && dadosDe(r).etapa === 3 && dadosDe(r).concluido === false, r);
  r = await chamar('PUT', '/perfil/onboarding', { etapa: 9, concluido: false });
  conferir('etapa fora do intervalo retorna 400', r.status === 400, r);

  // fecha a sessao e entra de novo: o login devolve onde parou
  token = '';
  r = await chamar('POST', '/auth/login', { email: emailProf, senha: SENHA });
  token = dadosDe(r).token;
  conferir('reentrada retoma na etapa 3', dadosDe(r).onboarding.etapa === 3 && dadosDe(r).onboarding.concluido === false, dadosDe(r).onboarding);

  r = await chamar('GET', '/perfil/completo');
  const completo = dadosDe(r);
  conferir(
    'perfil completo reidrata areas e habilidades para o wizard',
    completo.areas.length === 1 && completo.habilidades.length === 3,
    { areas: completo.areas.length, habilidades: completo.habilidades.length }
  );

  // ---- 7. Match coerente para a colaboradora recem-cadastrada ----
  const hash = await bcrypt.hash(SENHA, 4);
  const u = await query('INSERT INTO Usuarios (email, senha, tipo_usuario) VALUES (?, ?, ?)', [emailEmp, hash, 'entidade_parceira']);
  const cnpj = String(stamp).padStart(14, '0').slice(-14);
  const e = await query(
    'INSERT INTO Entidades_Parceiras (Usuario_idUsuario, nome_organizacao, cnpj) VALUES (?, ?, ?)',
    [u.insertId, 'Empresa Teste Onboarding', cnpj]
  );
  await aprovarEmpresa(emailEmp);

  const criarVaga = async (titulo, reqs) => {
    const res = await query(
      'INSERT INTO Oportunidades (Entidade_Parceira_idEntidade_Parceira, titulo, tipo, status, ' +
        "Area_idArea, nivel, modalidade, salario_max, status_moderacao) VALUES (?, ?, 'vaga', 'ativo', ?, ?, ?, ?, 'aprovada')",
      [e.insertId, titulo, area.id, 'junior', 'remoto', 6000]
    );
    for (const q of reqs) {
      await query(
        'INSERT INTO Oportunidades_Habilidades (Oportunidade_idOportunidade, Habilidade_idHabilidades, ' +
          'importancia, obrigatoria) VALUES (?, ?, ?, ?)',
        [res.insertId, q.id, q.importancia, q.obrigatoria ? 1 : 0]
      );
    }
    return res.insertId;
  };
  const idCasa = await criarVaga('TESTE-ONB CASA', [
    { id: js.id, importancia: 5, obrigatoria: true },
    { id: ts.id, importancia: 4, obrigatoria: false }
  ]);
  const idFalta = await criarVaga('TESTE-ONB FALTA', [
    { id: python.id, importancia: 5, obrigatoria: true }
  ]);

  r = await chamar('GET', '/match/vagas');
  const rank = dadosDe(r) || [];
  conferir('ranking responde 200', r.status === 200 && Array.isArray(rank), r);
  const casa = rank.find((x) => x.vagaId === idCasa);
  const falta = rank.find((x) => x.vagaId === idFalta);
  conferir('ranking inclui as duas vagas de teste', !!casa && !!falta, rank.map((x) => x.vagaId));
  if (casa && falta) {
    conferir('score dentro de 0..100', [casa, falta].every((x) => x.score >= 0 && x.score <= 100), [casa.score, falta.score]);
    conferir('vaga que casa tem habilidades 100 e nenhuma eliminatoria', casa.componentes.habilidades === 100 && casa.eliminatorias.length === 0, casa);
    conferir('vaga com requisito ausente tem eliminatoria', falta.eliminatorias.length === 1 && falta.eliminatorias[0].id === python.id, falta);
    conferir('vaga que casa pontua mais que a que falta', casa.score > falta.score, [casa.score, falta.score]);
  }

  // ---- 8. Concluir o onboarding ----
  r = await chamar('PUT', '/perfil/onboarding', { etapa: 6, concluido: true });
  conferir('concluir onboarding', r.status === 200 && dadosDe(r).concluido === true && dadosDe(r).etapa === 6, r);
  token = '';
  r = await chamar('POST', '/auth/login', { email: emailProf, senha: SENHA });
  token = dadosDe(r).token;
  conferir('login apos concluir informa onboarding concluido', dadosDe(r).onboarding.concluido === true, dadosDe(r).onboarding);

  // ---- 9. Onboarding e exclusivo da colaboradora ----
  r = await chamar('POST', '/auth/login', { email: emailEmp, senha: SENHA });
  token = dadosDe(r).token;
  r = await chamar('PUT', '/perfil/onboarding', { etapa: 1, concluido: false });
  conferir('empresa nao mexe no onboarding', [401, 403].includes(r.status), r);
}

main()
  .catch((err) => { console.error('ERRO', err); falhas++; })
  .finally(async () => {
    await query('DELETE FROM Usuarios WHERE email IN (?, ?)', [emailProf, emailEmp]);
    const sobra = await query("SELECT COUNT(*) AS n FROM Oportunidades WHERE titulo LIKE 'TESTE-ONB%'");
    conferir('limpeza: nenhuma vaga de teste sobrou', Number(sobra[0].n) === 0, sobra);
    await closePool();
    console.log(falhas ? falhas + ' falha(s)' : 'TUDO OK');
    process.exit(falhas ? 1 : 0);
  });
