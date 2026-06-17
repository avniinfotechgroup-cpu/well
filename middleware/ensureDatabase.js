const mongoose = require('mongoose');
const { errorResponse } = require('../utils/response');

const isDatabaseReady = () => mongoose.connection.readyState === 1;

const ensureDatabase = (req, res, next) => {
  if (isDatabaseReady()) {
    return next();
  }

  const state = mongoose.connection.readyState;
  const stateLabel = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  }[state] || 'unknown';

  console.error(`[Database] Request blocked — MongoDB is ${stateLabel} (readyState=${state})`);

  return errorResponse(
    res,
    'Database is temporarily unavailable. Please try again in a moment or contact support.',
    503
  );
};

module.exports = {
  ensureDatabase,
  isDatabaseReady,
};
