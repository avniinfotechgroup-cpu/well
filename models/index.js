/**
 * Models index file
 * Exports all Mongoose models for the MoHUA Well Documentation System
 */

const User = require('./User');
const Well = require('./Well');
const Honorarium = require('./Honorarium');

module.exports = {
  User,
  Well,
  Honorarium
};