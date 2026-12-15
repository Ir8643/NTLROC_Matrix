const { validation: badRequest } = require('../common/errors');

// Rejects keys that are not allowed, so typos and attempts to set ids fail loudly.
function onlyKeys(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('Expected a JSON object');
  const extra = Object.keys(body).filter((k) => !allowed.includes(k));
  if (extra.length) throw badRequest(`Unexpected field: ${extra.join(', ')}`);
  return body;
}

function requiredText(value, field, { max = 200 } = {}) {
  if (typeof value !== 'string' || value.trim() === '') throw badRequest(`${field} is required`);
  if (value.trim().length > max) throw badRequest(`${field} is too long`);
  return value.trim();
}

function optionalText(value, field, opts) {
  if (value === undefined || value === null || value === '') return null;
  return requiredText(value, field, opts);
}

function oneOf(value, field, options) {
  if (!options.includes(value)) throw badRequest(`${field} must be one of ${options.join(', ')}`);
  return value;
}

function positiveInt(value, field) {
  if (!Number.isInteger(value) || value <= 0) throw badRequest(`${field} must be a positive whole number`);
  return value;
}

function isoDate(value, field) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw badRequest(`${field} must be a date like 2026-12-15`);
  }
  return value;
}

module.exports = { onlyKeys, requiredText, optionalText, oneOf, positiveInt, isoDate };
