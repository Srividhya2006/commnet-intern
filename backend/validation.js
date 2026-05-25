const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const TASK_STATUSES = new Set(['outdated', 'next', 'review', 'done', 'present']);
const TASK_PHASES = new Set(['initiation', 'planning', 'execution', 'closure']);
const RISK_STATUSES = new Set(['open', 'mitigated', 'closed']);
const CR_STATUSES = new Set(['pending', 'approved', 'rejected']);

const pick = (body, keys) => {
  const out = {};
  for (const key of keys) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  return out;
};

const isUuid = (value) => typeof value === 'string' && UUID_RE.test(value);

const parseUuidParam = (res, value, label = 'id') => {
  if (!isUuid(value)) {
    res.status(400).json({ error: `Invalid ${label}` });
    return null;
  }
  return value;
};

const requireString = (res, value, field, { min = 1, max = 500 } = {}) => {
  if (typeof value !== 'string' || value.trim().length < min) {
    res.status(400).json({ error: `${field} is required` });
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    res.status(400).json({ error: `${field} is too long` });
    return null;
  }
  return trimmed;
};

const requireDate = (res, value, field) => {
  if (!value || typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    res.status(400).json({ error: `${field} must be YYYY-MM-DD` });
    return null;
  }
  return value;
};

const clampInt = (value, min, max, fallback) => {
  const n = Number(value);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

const mapSupabaseError = (error) => {
  const code = error?.code || '';
  const message = error?.message || 'Request failed';

  if (code === 'PGRST116') return { status: 404, message: 'Resource not found' };
  if (code === '23505') return { status: 409, message: 'Resource already exists' };
  if (code === '23503') return { status: 400, message: 'Referenced record does not exist' };
  if (code === '23514' || code === '22P02') return { status: 400, message: 'Invalid field value' };
  if (code === '42501') return { status: 403, message: 'Permission denied' };

  return { status: 500, message: process.env.NODE_ENV === 'production' ? 'Internal server error' : message };
};

module.exports = {
  UUID_RE,
  TASK_STATUSES,
  TASK_PHASES,
  RISK_STATUSES,
  CR_STATUSES,
  pick,
  isUuid,
  parseUuidParam,
  requireString,
  requireDate,
  clampInt,
  mapSupabaseError
};
