import { $, $$, esc, normalizarTexto } from '../core/dom.js';
import { params, setUser } from '../core/state.js';
import { api, token } from '../core/api.js';
import { criarWizard } from '../core/wizard.js';

// Faixas de tempo da etapa 3 -> valor numérico gravado em Habilidades_Profissional.
// O motor de match não usa os anos na pontuação; a coluna é só informativa.
const FAIXAS = [
  { valor: 0.5, rotulo: 'Menos de 1 ano' },
  { valor: 1.5, rotulo: '1 a 2 anos' },
  { valor: 4, rotulo: '3 a 5 anos' },
  { valor: 6, rotulo: 'Mais de 5 anos' }
];
const MAX_HABILIDADES = 30;
const TOTAL_ETAPAS = 6;
const OPCIONAIS = [4, 5];
const ROTULOS = {
  1: 'Sua conta',
  2: 'Áreas de interesse',
  3: 'Habilidades',
  4: 'Experiências e formações',
  5: 'Preferências',
  6: 'Revisão'
};
const GRAUS = {
  tecnico: 'Técnico',
  graduacao: 'Graduação',
  pos: 'Pós-graduação',
  mestrado: 'Mestrado',
  doutorado: 'Doutorado',
  bootcamp: 'Bootcamp',
  curso_livre: 'Curso livre'
};
const STATUS_FORMACAO = { concluido: 'Concluído', cursando: 'Cursando', trancado: 'Trancado' };
const MODALIDADES = { remoto: 'Remoto', hibrido: 'Híbrido', presencial: 'Presencial', indiferente: 'Indiferente' };
const BANDAS = new Map(FAIXAS.map((f) => [String(f.valor), f.rotulo]));

const erroEl = () => $('#wiz-erro');
const mostrarErro = (msg) => {
  const el = erroEl();
  if (el) el.textContent = msg || '';
};
const limparErro = () => mostrarErro('');

const valorBandas = (anos) => {
  const n = Number(anos);
  if (!Number.isFinite(n)) return '';
  const faixa = FAIXAS.find((f) => Math.abs(f.valor - n) < 0.01);
  return faixa ? String(faixa.valor) : '';
};

export async function cadastro() {
  const autenticada = !!token();
  const etapaInicial = Math.min(Math.max(Number(params.get('etapa')) || 1, 1), TOTAL_ETAPAS);

  // Estado local, reidratado do servidor quando já há sessão.
  const estado = {
    perfil: null,
    areas: [],
    areasDisponiveis: [],
    habilidades: [],
    catalogoHabilidades: [],
    experiencias: [],
    formacoes: [],
    preferencias: null
  };

  /* ---------- Etapa 1: conta ---------- */
  const camposConta = ['#c1-nome', '#c1-email', '#c1-senha', '#c1-conf', '#c1-termos'];

  function bloquearConta() {
    $('#conta-campos')?.setAttribute('hidden', '');
    $('#conta-atual')?.removeAttribute('hidden');
    const email = estado.perfil?.email || '';
    const alvo = $('#conta-email');
    if (alvo) alvo.textContent = email;
  }

  async function criarConta() {
    const nome = $('#c1-nome').value.trim();
    const email = $('#c1-email').value.trim();
    const senha = $('#c1-senha').value;
    const conf = $('#c1-conf').value;
    const termos = $('#c1-termos').checked;

    if (!nome) throw new Error('Informe seu nome.');
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Informe um e-mail válido.');
    if (senha.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
    if (senha !== conf) throw new Error('As senhas digitadas não coincidem.');
    if (!termos) throw new Error('É preciso aceitar os termos para continuar.');

    await api('/auth/registrar', {
      method: 'POST',
      auth: false,
      body: { nome, email, senha, tipo: 'profissional' }
    });
    const r = await api('/auth/login', { method: 'POST', auth: false, body: { email, senha } });
    localStorage.setItem('elab_token', r.token);
    await carregarPerfil();
    bloquearConta();
    await salvarOnboarding(1, false);
  }

  /* ---------- Rehidratação ---------- */
  async function carregarPerfil() {
    const [perfil, completo] = await Promise.all([api('/perfil'), api('/perfil/completo')]);
    estado.perfil = perfil;
    setUser(perfil);
    estado.areas = completo.areas || [];
    estado.habilidades = completo.habilidades || [];
    estado.experiencias = completo.experiencias || [];
    estado.formacoes = completo.formacoes || [];
    estado.preferencias = completo.preferencias || null;
    preencherConta(perfil);
  }

  function preencherConta(perfil) {
    if (!perfil) return;
    const nome = $('#c1-nome');
    const email = $('#c1-email');
    if (nome && !nome.value) nome.value = perfil.nome || '';
    if (email && !email.value) email.value = perfil.email || '';
  }

  /* ---------- Etapa 2: áreas ---------- */
  async function carregarAreasDisponiveis() {
    if (estado.areasDisponiveis.length) return;
    const dados = await api('/catalogo/areas', { auth: false });
    estado.areasDisponiveis = dados.lista || [];
  }

  function desenharAreas() {
    const alvo = $('#areas-lista');
    if (!alvo) return;
    const selecao = new Map(estado.areas.map((a) => [Number(a.areaId), Number(a.interesse) || 3]));

    const grupos = { '': [] };
    for (const a of estado.areasDisponiveis) {
      const chave = a.paiId ? String(a.paiId) : '';
      (grupos[chave] ||= []).push(a);
    }

    const desenharArea = (a, nivel) => {
      const marcada = selecao.has(Number(a.id));
      const interesse = selecao.get(Number(a.id)) || 3;
      return `
        <li class="area-item${marcada ? ' marcada' : ''}" data-area="${Number(a.id)}" style="--nivel:${nivel}">
          <label class="check-linha">
            <input type="checkbox" value="${Number(a.id)}"${marcada ? ' checked' : ''}>
            <span>${esc(a.nome)}</span>
          </label>
          <label class="area-interesse"${marcada ? '' : ' hidden'}>
            <span class="pequeno">Interesse</span>
            <select aria-label="Nível de interesse em ${esc(a.nome)}">
              ${[1, 2, 3, 4, 5].map((n) => `<option value="${n}"${n === interesse ? ' selected' : ''}>${n}</option>`).join('')}
            </select>
          </label>
        </li>`;
    };

    const arvore = grupos[''] || [];
    alvo.innerHTML = `
      <ul class="areas-grupo">
        ${arvore.map((raiz) => {
          const filhas = grupos[String(raiz.id)] || [];
          const netas = filhas.flatMap((f) => grupos[String(f.id)] || []);
          const filhasDeFilhas = new Set(netas.map((n) => n.id));
          return `
            <li class="area-raiz">
              ${desenharArea(raiz, 0)}
              ${filhas.length ? `<ul class="areas-sub">${filhas.map((f) => `
                <li>
                  ${desenharArea(f, 1)}
                  ${(grupos[String(f.id)] || []).length
                    ? `<ul class="areas-sub">${(grupos[String(f.id)] || []).map((n) => desenharArea(n, 2)).join('')}</ul>`
                    : ''}
                </li>`).join('')}</ul>` : ''}
            </li>`;
        }).join('')}
      </ul>`;

    alvo.onchange = (e) => {
      const li = e.target.closest('.area-item');
      if (!li) return;
      const caixa = $('input[type=checkbox]', li);
      if (!caixa) return;
      li.classList.toggle('marcada', caixa.checked);
      const sel = $('.area-interesse', li);
      if (sel) sel.hidden = !caixa.checked;
    };
  }

  function coletarAreas() {
    return $$('#areas-lista .area-item').flatMap((li) => {
      const caixa = $('input[type=checkbox]', li);
      if (!caixa || !caixa.checked) return [];
      const sel = $('select', li);
      return [{ areaId: Number(caixa.value), interesse: sel ? Number(sel.value) : 3 }];
    });
  }

  /* ---------- Etapa 3: habilidades ---------- */
  async function carregarCatalogoHabilidades() {
    if (estado.catalogoHabilidades.length) return;
    estado.catalogoHabilidades = await api('/catalogo/habilidades', { auth: false });
  }

  function desenharHabilidades() {
    const alvo = $('#hab-cards');
    if (!alvo) return;
    alvo.innerHTML = estado.habilidades.map((h) => {
      const id = Number(h.habilidadeId);
      const nome = h.nome || '';
      return `
        <div class="hab-card" data-hab="${id}">
          <div class="hab-card-topo">
            <strong>${esc(nome)}</strong>
            <button type="button" class="hab-remover" data-remover="${id}" aria-label="Remover ${esc(nome)}"
              title="Remover">&times;</button>
          </div>
          <label class="hab-tempo">
            <span class="pequeno">Tempo de experiência</span>
            <select data-tempo="${id}" required>
              <option value="">Selecione uma faixa</option>
              ${FAIXAS.map((f) => `<option value="${f.valor}"${valorBandas(h.anos) === String(f.valor) ? ' selected' : ''}>${f.rotulo}</option>`).join('')}
            </select>
          </label>
          <div class="hab-sugestoes" data-sugestoes="${id}" hidden></div>
        </div>`;
    }).join('');

    const vazio = $('#hab-vazio');
    if (vazio) vazio.hidden = estado.habilidades.length > 0;

    $$('.hab-remover', alvo).forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.dataset.remover);
        estado.habilidades = estado.habilidades.filter((h) => Number(h.habilidadeId) !== id);
        desenharHabilidades();
        atualizarContadorHabilidades();
      });
    });

    $$('select[data-tempo]', alvo).forEach((sel) => {
      sel.addEventListener('change', () => {
        const id = Number(sel.dataset.tempo);
        const h = estado.habilidades.find((x) => Number(x.habilidadeId) === id);
        if (h) h.anos = sel.value ? Number(sel.value) : null;
        atualizarContadorHabilidades();
      });
    });

    atualizarContadorHabilidades();
    carregarSugestoes();
  }

  async function carregarSugestoes() {
    const ids = new Set(estado.habilidades.map((h) => Number(h.habilidadeId)));
    for (const h of estado.habilidades) {
      const box = $(`[data-sugestoes="${Number(h.habilidadeId)}"]`);
      if (!box) continue;
      try {
        const vizinhas = await api(`/catalogo/habilidades/${Number(h.habilidadeId)}/relacionadas?limite=6`, { auth: false });
        const novas = vizinhas.filter((v) => !ids.has(Number(v.id)));
        if (!novas.length) {
          box.hidden = true;
          continue;
        }
        box.hidden = false;
        box.innerHTML = `<span class="pequeno">Quem usa ${esc(h.nome)} costuma saber também:</span>` +
          novas.map((v) => `<button type="button" class="chip" data-add="${Number(v.id)}" data-nome="${esc(v.nome)}">${esc(v.nome)}</button>`).join('');
      } catch {
        box.hidden = true;
      }
    }
    $$('[data-sugestoes] .chip').forEach((c) => {
      c.addEventListener('click', () => adicionarHabilidade(Number(c.dataset.add), c.dataset.nome || ''));
    });
  }

  function adicionarHabilidade(id, nome) {
    if (estado.habilidades.length >= MAX_HABILIDADES) {
      mostrarErro(`Você pode adicionar no máximo ${MAX_HABILIDADES} habilidades.`);
      return;
    }
    if (estado.habilidades.some((h) => Number(h.habilidadeId) === Number(id))) return;
    estado.habilidades.push({ habilidadeId: Number(id), nome, anos: null });
    desenharHabilidades();
    atualizarContadorHabilidades();
  }

  function atualizarContadorHabilidades() {
    const cont = $('#hab-contador');
    if (cont) cont.textContent = `${estado.habilidades.length} de ${MAX_HABILIDADES} habilidades`;
    const aviso = $('#hab-aviso-pular');
    if (aviso) aviso.hidden = estado.habilidades.length > 0;
  }

  function configurarAutocomplete() {
    const entrada = $('#busca-habilidade');
    const lista = $('#lista-habilidades');
    if (!entrada || !lista) return;
    let itens = [];
    let ativo = -1;

    const fechar = () => {
      lista.hidden = true;
      entrada.setAttribute('aria-expanded', 'false');
      ativo = -1;
    };

    const escolher = (idx) => {
      const item = itens[idx];
      if (!item) return;
      adicionarHabilidade(Number(item.id), item.nome);
      entrada.value = '';
      itens = [];
      fechar();
      entrada.focus();
    };

    const pintar = () => {
      if (!itens.length) return fechar();
      lista.hidden = false;
      entrada.setAttribute('aria-expanded', 'true');
      lista.innerHTML = itens.map((h, i) => `
        <li role="option" id="hab-op-${i}" aria-selected="${i === ativo}" data-idx="${i}">
          ${esc(h.nome)}<span class="mut pequeno">${esc(h.categoria || '')}</span>
        </li>`).join('');
    };

    const filtrar = () => {
      const termo = normalizarTexto(entrada.value.trim());
      if (!termo) return fechar();
      const jaTem = new Set(estado.habilidades.map((h) => Number(h.habilidadeId)));
      itens = estado.catalogoHabilidades
        .filter((h) => !jaTem.has(Number(h.id)) && normalizarTexto(h.nome).includes(termo))
        .slice(0, 8);
      ativo = itens.length ? 0 : -1;
      pintar();
    };

    entrada.addEventListener('input', filtrar);
    entrada.addEventListener('focus', filtrar);
    entrada.addEventListener('keydown', (e) => {
      if (lista.hidden) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        ativo = Math.min(ativo + 1, itens.length - 1);
        pintar();
        $(`#hab-op-${ativo}`)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        ativo = Math.max(ativo - 1, 0);
        pintar();
        $(`#hab-op-${ativo}`)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        if (ativo >= 0) {
          e.preventDefault();
          escolher(ativo);
        }
      } else if (e.key === 'Escape') {
        fechar();
      }
    });
    lista.addEventListener('mousedown', (e) => {
      const li = e.target.closest('li[data-idx]');
      if (li) {
        e.preventDefault();
        escolher(Number(li.dataset.idx));
      }
    });
    entrada.addEventListener('blur', () => setTimeout(fechar, 120));
  }

  async function salvarHabilidades() {
    const lista = estado.habilidades.map((h) => ({
      habilidadeId: Number(h.habilidadeId),
      anos: h.anos == null ? null : Number(h.anos)
    }));
    await api('/perfil/habilidades', { method: 'PUT', body: { habilidades: lista } });
  }

  async function atualizarPreviewMatch() {
    const box = $('#match-preview');
    const texto = $('#match-preview-texto');
    if (!box || !texto || !token() || !estado.habilidades.length) {
      if (box) box.hidden = true;
      return;
    }
    try {
      const ranking = await api('/match/vagas');
      const comReq = (ranking || []).filter((r) => r.requisitos && r.requisitos.length);
      if (!comReq.length) {
        box.hidden = true;
        return;
      }
      const melhor = comReq.reduce((a, b) => (b.score > a.score ? b : a));
      texto.textContent = `a vaga com o seu perfil hoje combina ${melhor.score}%. Mais habilidades aumentam a compatibilidade.`;
      box.hidden = false;
    } catch {
      box.hidden = true;
    }
  }

  /* ---------- Etapa 4: experiências e formações ---------- */
  function desenharExperiencias() {
    const alvo = $('#lista-experiencias');
    if (!alvo) return;
    alvo.innerHTML = estado.experiencias.length
      ? estado.experiencias.map((x) => `
        <li>
          <div>
            <strong>${esc(x.cargo)}</strong>
            <span class="mut"> · ${esc(x.empresa)}</span>
            <div class="mut pequeno">${esc(x.data_inicio || '')}${x.atual ? ' — atual' : x.data_fim ? ' — ' + esc(x.data_fim) : ''}</div>
          </div>
          <button type="button" class="btn ghost sm" data-remover-exp="${Number(x.id)}">Remover</button>
        </li>`).join('')
      : '<li class="mut pequeno">Nenhuma experiência adicionada.</li>';
    $$('[data-remover-exp]', alvo).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('/perfil/experiencias/' + Number(b.dataset.removerExp), { method: 'DELETE' });
          estado.experiencias = estado.experiencias.filter((x) => Number(x.id) !== Number(b.dataset.removerExp));
          desenharExperiencias();
        } catch (x) {
          mostrarErro(x.message);
        }
      });
    });
  }

  function desenharFormacoes() {
    const alvo = $('#lista-formacoes');
    if (!alvo) return;
    alvo.innerHTML = estado.formacoes.length
      ? estado.formacoes.map((x) => `
        <li>
          <div>
            <strong>${esc(x.curso)}</strong>
            <span class="mut"> · ${esc(x.instituicao)}</span>
            <div class="mut pequeno">${esc(GRAUS[x.grau] || x.grau || '')} · ${esc(STATUS_FORMACAO[x.status] || x.status || '')}</div>
          </div>
          <button type="button" class="btn ghost sm" data-remover-form="${Number(x.id)}">Remover</button>
        </li>`).join('')
      : '<li class="mut pequeno">Nenhuma formação adicionada.</li>';
    $$('[data-remover-form]', alvo).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('/perfil/formacoes/' + Number(b.dataset.removerForm), { method: 'DELETE' });
          estado.formacoes = estado.formacoes.filter((x) => Number(x.id) !== Number(b.dataset.removerForm));
          desenharFormacoes();
        } catch (x) {
          mostrarErro(x.message);
        }
      });
    });
  }

  function preencherSelect(el, mapa) {
    if (!el) return;
    el.innerHTML = Object.entries(mapa).map(([v, r]) => `<option value="${v}">${r}</option>`).join('');
  }

  function configurarFormExperiencia() {
    const form = $('#form-experiencia');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const erroSub = $('.erro', form);
      if (erroSub) erroSub.textContent = '';
      const d = Object.fromEntries(new FormData(form));
      const corpo = { ...d, atual: !!d.atual };
      if (!corpo.data_fim) delete corpo.data_fim;
      try {
        const novo = await api('/perfil/experiencias', { method: 'POST', body: corpo });
        estado.experiencias.unshift(novo);
        desenharExperiencias();
        form.reset();
      } catch (x) {
        if (erroSub) erroSub.textContent = x.message;
      }
    });
  }

  function configurarFormFormacao() {
    const form = $('#form-formacao');
    if (!form) return;
    preencherSelect($('#f-grau'), GRAUS);
    preencherSelect($('#f-status'), STATUS_FORMACAO);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const erroSub = $('.erro', form);
      if (erroSub) erroSub.textContent = '';
      const d = Object.fromEntries(new FormData(form));
      const corpo = { ...d };
      if (!corpo.data_inicio) delete corpo.data_inicio;
      if (!corpo.data_fim) delete corpo.data_fim;
      if (!corpo.status) delete corpo.status;
      try {
        const nova = await api('/perfil/formacoes', { method: 'POST', body: corpo });
        estado.formacoes.unshift(nova);
        desenharFormacoes();
        form.reset();
        preencherSelect($('#f-grau'), GRAUS);
        preencherSelect($('#f-status'), STATUS_FORMACAO);
      } catch (x) {
        if (erroSub) erroSub.textContent = x.message;
      }
    });
  }

  /* ---------- Etapa 5: preferências ---------- */
  function preencherPreferencias() {
    const p = estado.preferencias || {};
    if ($('#p-modalidade')) $('#p-modalidade').value = p.modalidade || '';
    if ($('#p-pretensao')) $('#p-pretensao').value = p.pretensao_min != null ? p.pretensao_min : '';
    if ($('#p-clt')) $('#p-clt').checked = !!p.aceita_clt;
    if ($('#p-pj')) $('#p-pj').checked = !!p.aceita_pj;
    if ($('#p-estagio')) $('#p-estagio').checked = !!p.aceita_estagio;
  }

  async function salvarPreferencias() {
    const modalidade = $('#p-modalidade')?.value || '';
    const pretensao = $('#p-pretensao')?.value;
    const corpo = {
      aceita_clt: !!$('#p-clt')?.checked,
      aceita_pj: !!$('#p-pj')?.checked,
      aceita_estagio: !!$('#p-estagio')?.checked
    };
    if (modalidade) corpo.modalidade = modalidade;
    if (pretensao !== '' && pretensao != null) corpo.pretensao_min = Number(pretensao);
    await api('/perfil/preferencias', { method: 'PUT', body: corpo });
    estado.preferencias = { ...(estado.preferencias || {}), ...corpo };
  }

  /* ---------- Etapa 6: revisão ---------- */
  function desenharRevisao() {
    const perfil = estado.perfil || {};
    if ($('#rev-conta')) $('#rev-conta').textContent = `${perfil.nome || '—'} · ${perfil.email || '—'}`;

    if ($('#rev-areas')) {
      $('#rev-areas').textContent = estado.areas.length
        ? estado.areas.map((a) => `${a.nome} (${a.interesse})`).join(', ')
        : 'Nenhuma área selecionada.';
    }

    if ($('#rev-habilidades')) {
      $('#rev-habilidades').innerHTML = estado.habilidades.length
        ? estado.habilidades.map((h) => `<span class="chip">${esc(h.nome)}</span>`).join('')
        : '<span class="mut pequeno">Nenhuma habilidade adicionada.</span>';
    }

    if ($('#rev-experiencias')) {
      $('#rev-experiencias').textContent =
        `${estado.experiencias.length} experiência(s) · ${estado.formacoes.length} formação(ões)`;
    }

    if ($('#rev-preferencias')) {
      const p = estado.preferencias || {};
      const partes = [];
      if (p.modalidade) partes.push(MODALIDADES[p.modalidade] || p.modalidade);
      if (p.pretensao_min != null) partes.push('R$ ' + Number(p.pretensao_min).toLocaleString('pt-BR'));
      $('#rev-preferencias').textContent = partes.length ? partes.join(' · ') : 'Sem preferências informadas.';
    }

    atualizarCompletude();
  }

  async function atualizarCompletude() {
    // Sem sessão a chamada daria 401 e o api.js redirecionaria para o login
    // no meio da montagem da tela; a revisão é só informativa.
    if (!token()) return;
    try {
      const completo = await api('/perfil/completo');
      const pct = completo.completude?.percentual ?? 0;
      const faltando = completo.completude?.faltando || [];
      if ($('#rev-pct')) $('#rev-pct').textContent = pct + '%';
      if ($('#rev-pct-barra')) $('#rev-pct-barra').style.width = pct + '%';
      if ($('#rev-faltando')) {
        $('#rev-faltando').textContent = faltando.length
          ? 'Ainda falta: ' + faltando.join(', ') + '.'
          : 'Tudo certo! Seu perfil está completo.';
      }
    } catch {
      /* completude é informativa; não bloqueia a conclusão */
    }
  }

  /* ---------- Salvamento por etapa ---------- */
  async function salvarOnboarding(etapa, concluido) {
    if (!token()) return;
    try {
      await api('/perfil/onboarding', { method: 'PUT', body: { etapa, concluido } });
    } catch {
      /* não impede o fluxo */
    }
  }

  async function persistirEtapa(n) {
    if (!token()) return;
    try {
      if (n === 1) await salvarOnboarding(1, false);
      else if (n === 2) {
        const areas = coletarAreas();
        await api('/perfil/areas', { method: 'PUT', body: { areas } });
        estado.areas = areas.map((a) => ({
          areaId: a.areaId,
          interesse: a.interesse,
          nome: (estado.areasDisponiveis.find((d) => Number(d.id) === a.areaId) || {}).nome || ''
        }));
        await salvarOnboarding(2, false);
      } else if (n === 3) {
        await salvarHabilidades();
        await salvarOnboarding(3, false);
        await atualizarPreviewMatch();
      } else if (n === 4) {
        await salvarOnboarding(4, false);
      } else if (n === 5) {
        await salvarPreferencias();
        await salvarOnboarding(5, false);
      }
    } catch (x) {
      mostrarErro(x.message);
      throw new Error('__bloquear__');
    }
  }

  /* ---------- Validação ---------- */
  async function validarEtapa(n) {
    limparErro();
    if (n === 1) {
      if (autenticada && estado.perfil) return true;
      if (!$('#c1-termos').checked) {
        mostrarErro('É preciso aceitar os termos para continuar.');
        return false;
      }
      try {
        await criarConta();
        return true;
      } catch (x) {
        mostrarErro(x.message);
        return false;
      }
    }

    if (n === 2) {
      if (!coletarAreas().length) {
        mostrarErro('Selecione pelo menos uma área de interesse.');
        return false;
      }
      return true;
    }

    if (n === 3) {
      if (!estado.habilidades.length) {
        const aviso = $('#hab-aviso-pular');
        if (aviso) aviso.hidden = false;
        mostrarErro('Adicione pelo menos uma habilidade ou use "Continuar sem habilidades".');
        return false;
      }
      const semTempo = estado.habilidades.filter((h) => h.anos == null);
      if (semTempo.length) {
        mostrarErro('Escolha a faixa de tempo de cada habilidade selecionada.');
        return false;
      }
      if (estado.habilidades.length > MAX_HABILIDADES) {
        mostrarErro(`Máximo de ${MAX_HABILIDADES} habilidades.`);
        return false;
      }
      return true;
    }

    return true;
  }

  /* ---------- Montagem ---------- */
  const wizard = criarWizard({
    etapas: TOTAL_ETAPAS,
    opcionais: OPCIONAIS,
    rotulo: Object.fromEntries(Object.entries(ROTULOS).map(([n, r]) => [n, `Etapa ${n} de ${TOTAL_ETAPAS} · ${r}`])),
    validar: validarEtapa,
    aoSair: async (n) => {
      if (n === 1 || n === 6) return;
      try {
        await persistirEtapa(n);
      } catch {
        /* erro já mostrado */
      }
    },
    aoEntrar: async (n) => {
      limparErro();
      try {
        if (n === 1 && estado.perfil) bloquearConta();
        if (n === 2) {
          await carregarAreasDisponiveis();
          desenharAreas();
        }
        if (n === 3) {
          await carregarCatalogoHabilidades();
          desenharHabilidades();
          atualizarPreviewMatch();
        }
        if (n === 4) {
          desenharExperiencias();
          desenharFormacoes();
        }
        if (n === 5) preencherPreferencias();
        if (n === 6) {
          // A revisão pode chamar salvarPreferencias() ao concluir sem passar pela
          // etapa 5 (retomada). Hidrata o formulário antes para não gravar os
          // checkboxes vazios por cima do que já estava salvo.
          preencherPreferencias();
          desenharRevisao();
        }
      } catch (x) {
        mostrarErro(x.message);
      }
    },
    aoConcluir: async () => {
      try {
        await persistirEtapa(3);
        await persistirEtapa(5);
        await api('/perfil/onboarding', { method: 'PUT', body: { etapa: 6, concluido: true } });
        location.href = 'feed.html';
      } catch (x) {
        mostrarErro(x.message);
      }
    }
  });

  // "Continuar sem habilidades" pula a etapa 3 mesmo sem seleção.
  $('#hab-pular-mesmo')?.addEventListener('click', () => wizard.irPara(4));

  // Links "Editar" da revisão.
  $$('[data-editar]').forEach((b) => {
    b.addEventListener('click', () => wizard.irPara(Number(b.dataset.editar)));
  });

  // Toggles de visibilidade das senhas.
  $$('.btn-olho').forEach((b) => {
    b.addEventListener('click', () => {
      const alvo = $('#' + b.dataset.alvo);
      if (!alvo) return;
      const visivel = alvo.type === 'text';
      alvo.type = visivel ? 'password' : 'text';
      b.textContent = visivel ? 'Mostrar' : 'Ocultar';
      b.setAttribute('aria-label', visivel ? 'Mostrar senha' : 'Ocultar senha');
    });
  });

  configurarAutocomplete();
  configurarFormExperiencia();
  configurarFormFormacao();

  // Impede o Enter de recarregar a página: o wizard não tem formulário externo,
  // só os formulários de item das etapas 4 (experiência e formação), que têm
  // seu próprio tratamento de submit.
  $('#wiz-form')?.addEventListener('submit', (e) => e.preventDefault());

  // Reidrata do servidor quando já há sessão (retomada).
  if (autenticada) {
    try {
      await carregarPerfil();
      if (estado.perfil?.tipo && estado.perfil.tipo !== 'colaboradora') {
        location.href = 'feed.html';
        return;
      }
      bloquearConta();
      const etapa = estado.perfil?.onboarding?.concluido ? 6 : etapaInicial;
      await wizard.irPara(etapa);
      return;
    } catch (x) {
      mostrarErro(x.message);
    }
  }

  await wizard.irPara(etapaInicial);
}
