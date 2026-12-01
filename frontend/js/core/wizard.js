import { $, $$ } from './dom.js';

// Motor genérico do wizard: exibe uma etapa por vez, cuida da barra de progresso,
// do foco no título e chama os ganchos de validação antes de avançar.
//
// O HTML fornece `<section data-etapa="N">` por etapa (N começa em 1), o título da
// etapa com `tabindex="-1"` e uma barra [role=progressbar] com aria-valuenow.
// A página decide quais etapas são "opcionais" e se pode pular.
//
//   const w = criarWizard({
//     etapas: 6,
//     opcionais: [4, 5],
//     validar: async (n) => true,      // devolve true para seguir; false bloqueia
//     aoEntrar: async (n) => {}        // prepara a etapa (dados, listas, etc.)
//   });
//   w.irPara(3);
//   w.avancar();
//   w.etapaAtual;                     // 1..etapas

export function criarWizard({ etapas, opcionais = [], validar, aoEntrar, aoSair, aoConcluir, rotulo }) {
  const secoes = $$('[data-etapa]');
  const barra = $('[data-progresso]');
  const preench = $('[data-progresso-preenchido]');
  const rotuloEl = $('[data-progresso-rotulo]');
  const btnVoltar = $('[data-nav="voltar"]');
  const btnAvancar = $('[data-nav="avancar"]');
  const btnPular = $('[data-nav="pular"]');
  const btnConcluir = $('[data-nav="concluir"]');

  const total = etapas;
  const opcional = new Set(opcionais);
  const estado = { atual: 1, ocupado: false };
  const ehOpcional = (n) => opcional.has(n);

  function tituloDa(n) {
    const s = secoes.find((el) => Number(el.dataset.etapa) === n);
    return s ? $('h2, h3', s) : null;
  }

  function pintarProgresso() {
    const pct = Math.round((estado.atual / total) * 100);
    if (barra) {
      barra.setAttribute('aria-valuenow', String(pct));
      barra.setAttribute('aria-valuemin', '0');
      barra.setAttribute('aria-valuemax', '100');
      barra.setAttribute('aria-valuetext', `Etapa ${estado.atual} de ${total}`);
    }
    if (preench) preench.style.width = pct + '%';
    if (rotuloEl) {
      rotuloEl.textContent = (rotulo && rotulo[estado.atual]) || `Etapa ${estado.atual} de ${total}`;
    }
  }

  function pintarBotoes() {
    const ultima = estado.atual >= total;
    if (btnVoltar) btnVoltar.hidden = estado.atual === 1;
    if (btnAvancar) btnAvancar.hidden = ultima;
    if (btnConcluir) btnConcluir.hidden = !ultima;
    if (btnPular) btnPular.hidden = ultima || !ehOpcional(estado.atual);
  }

  function ocupado(sim) {
    estado.ocupado = sim;
    for (const b of [btnVoltar, btnAvancar, btnPular, btnConcluir]) if (b) b.disabled = sim;
  }

  async function irPara(n, { foco = true } = {}) {
    const alvo = Math.min(Math.max(Number(n) || 1, 1), total);
    const anterior = estado.atual;
    if (alvo !== anterior && aoSair) await aoSair(anterior);

    estado.atual = alvo;
    for (const el of secoes) el.hidden = Number(el.dataset.etapa) !== alvo;
    pintarProgresso();
    pintarBotoes();
    if (aoEntrar) await aoEntrar(alvo);
    if (foco) {
      const t = tituloDa(alvo);
      // h2/h3 recebem tabindex="-1" para o foco não entrar na ordem do Tab.
      if (t) t.focus({ preventScroll: true });
      secoes.find((el) => Number(el.dataset.etapa) === alvo)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }

  async function tentarAvancar({ pular = false } = {}) {
    if (estado.ocupado) return false;
    ocupado(true);
    try {
      const ok = pular ? true : validar ? await validar(estado.atual) : true;
      if (!ok) return false;
      if (estado.atual >= total) return false;
      await irPara(estado.atual + 1);
      return true;
    } finally {
      ocupado(false);
    }
  }

  btnVoltar?.addEventListener('click', () => irPara(estado.atual - 1));
  btnPular?.addEventListener('click', () => tentarAvancar({ pular: true }));
  btnAvancar?.addEventListener('click', () => tentarAvancar());
  if (btnConcluir) {
    btnConcluir.addEventListener('click', async () => {
      if (estado.ocupado) return;
      ocupado(true);
      try {
        if (validar && !(await validar(estado.atual))) return;
        if (aoConcluir) await aoConcluir();
      } finally {
        ocupado(false);
      }
    });
  }

  return {
    get etapaAtual() {
      return estado.atual;
    },
    get total() {
      return total;
    },
    ehOpcional,
    irPara,
    avancar: () => tentarAvancar(),
    voltar: () => irPara(estado.atual - 1),
    ocupado,
    redesenhar: () => {
      pintarProgresso();
      pintarBotoes();
    }
  };
}
