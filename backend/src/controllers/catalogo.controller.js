const service = require('../services/catalogo.service');
const asyncHandler = require('../utils/asyncHandler');
const { sucesso } = require('../utils/response');

// Dados de referencia mudam raramente: cache curto no navegador.
const cache = (res) => res.set('Cache-Control', 'public, max-age=300');

const habilidades = asyncHandler(async (req, res) => {
  cache(res);
  sucesso(res, 200, await service.habilidades());
});

const areas = asyncHandler(async (req, res) => {
  cache(res);
  sucesso(res, 200, await service.areas());
});

const opcoes = asyncHandler(async (req, res) => {
  cache(res);
  sucesso(res, 200, await service.opcoes());
});

const relacionadas = asyncHandler(async (req, res) => {
  const limite = Math.min(Math.max(Number(req.query.limite) || 6, 1), 20);
  cache(res);
  sucesso(res, 200, await service.relacionadas(Number(req.params.id), limite));
});

module.exports = { habilidades, areas, opcoes, relacionadas };
