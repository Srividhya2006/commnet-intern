const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const supabase = require('./config/supabase');
const {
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
} = require('./validation');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 8000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('FATAL: SUPABASE_URL and SUPABASE_ANON_KEY must be set.');
  process.exit(1);
}

const corsOptions = {
  origin: CORS_ORIGIN.split(',').map((o) => o.trim()),
  credentials: true
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

app.disable('x-powered-by');

const getSupabaseForRequest = (accessToken) =>
  createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  });

const requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Missing bearer token' });
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    req.user = data.user;
    req.accessToken = token;
    next();
  } catch {
    res.status(401).json({ error: 'Authentication failed' });
  }
};

const runSupabase = async (req, res, operation, successStatus = 200) => {
  try {
    const db = getSupabaseForRequest(req.accessToken);
    const { data, error } = await operation(db);
    if (error) throw error;
    res.status(successStatus).json(data);
  } catch (error) {
    const mapped = mapSupabaseError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
};

const runDelete = async (req, res, table) => {
  const id = parseUuidParam(res, req.params.id);
  if (!id) return;

  try {
    const db = getSupabaseForRequest(req.accessToken);
    const { error } = await db.from(table).delete().eq('id', id);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    const mapped = mapSupabaseError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
};

app.get('/api/health', async (_req, res) => {
  try {
    const { error } = await supabase.from('projects').select('id').limit(1);
    if (error) throw error;
    res.json({ isOnline: true, database: 'connected' });
  } catch {
    res.status(503).json({ isOnline: false, database: 'disconnected' });
  }
});

app.use('/api', requireAuth);

// --- PROJECTS ---
app.get('/api/projects', async (req, res) => {
  await runSupabase(req, res, (db) =>
    db.from('projects').select('*').order('created_at', { ascending: true })
  );
});

app.post('/api/projects', async (req, res) => {
  let name = 'Untitled Project';
  if (req.body.name != null) {
    const parsed = requireString(res, req.body.name, 'name', { max: 200 });
    if (res.headersSent) return;
    name = parsed;
  }

  const newProject = {
    name,
    scope: typeof req.body.scope === 'string' ? req.body.scope : '',
    budget: Number(req.body.budget) || 0,
    budget_allocations: Array.isArray(req.body.budget_allocations) ? req.body.budget_allocations : [],
    metrics: req.body.metrics && typeof req.body.metrics === 'object' ? req.body.metrics : {},
    user_id: req.user.id
  };

  await runSupabase(
    req,
    res,
    (db) => db.from('projects').insert([newProject]).select().single(),
    201
  );
});

app.put('/api/projects/:id', async (req, res) => {
  const id = parseUuidParam(res, req.params.id);
  if (!id) return;

  const updates = pick(req.body, ['name', 'scope', 'budget', 'budget_allocations', 'metrics']);
  if (updates.budget !== undefined) updates.budget = Number(updates.budget) || 0;
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' });
  }

  await runSupabase(req, res, (db) =>
    db.from('projects').update(updates).eq('id', id).select().single()
  );
});

app.delete('/api/projects/:id', async (req, res) => {
  await runDelete(req, res, 'projects');
});

// --- TEAM MEMBERS ---
app.get('/api/team', async (req, res) => {
  await runSupabase(req, res, (db) => db.from('team_members').select('*').order('name'));
});

app.post('/api/team', async (req, res) => {
  const name = requireString(res, req.body.name, 'name');
  const role = requireString(res, req.body.role, 'role');
  const country = requireString(res, req.body.country, 'country');
  if (res.headersSent) return;

  const newMember = {
    name,
    role,
    skills: Array.isArray(req.body.skills) ? req.body.skills : [],
    country,
    workload_pct: clampInt(req.body.workload_pct, 0, 100, 0),
    timezone_offset: typeof req.body.timezone_offset === 'string' ? req.body.timezone_offset : '+0'
  };

  await runSupabase(req, res, (db) => db.from('team_members').insert([newMember]).select().single(), 201);
});

app.put('/api/team/:id', async (req, res) => {
  const id = parseUuidParam(res, req.params.id);
  if (!id) return;

  const updates = pick(req.body, ['workload_pct']);
  if (updates.workload_pct !== undefined) {
    updates.workload_pct = clampInt(updates.workload_pct, 0, 100, 0);
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'Only workload_pct can be updated' });
  }

  await runSupabase(req, res, (db) =>
    db.from('team_members').update(updates).eq('id', id).select().single()
  );
});

app.delete('/api/team/:id', async (req, res) => {
  await runDelete(req, res, 'team_members');
});

// --- TASKS / MILESTONES ---
const taskSelect = '*, team_members(id, name)';

app.get('/api/tasks', async (req, res) => {
  await runSupabase(req, res, (db) =>
    db.from('tasks').select(taskSelect).order('start_date', { ascending: true })
  );
});

app.post('/api/tasks', async (req, res) => {
  const project_id = req.body.project_id;
  const title = requireString(res, req.body.title, 'title');
  const start_date = requireDate(res, req.body.start_date, 'start_date');
  const end_date = requireDate(res, req.body.end_date, 'end_date');
  if (res.headersSent) return;

  if (!isUuid(project_id)) {
    return res.status(400).json({ error: 'Invalid project_id' });
  }

  const phase = req.body.phase || 'planning';
  if (!TASK_PHASES.has(phase)) {
    return res.status(400).json({ error: 'Invalid phase' });
  }

  const status = req.body.status || 'outdated';
  if (!TASK_STATUSES.has(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const newTask = {
    project_id,
    title,
    assigned_to: req.body.assigned_to && isUuid(req.body.assigned_to) ? req.body.assigned_to : null,
    skill_required: typeof req.body.skill_required === 'string' ? req.body.skill_required : null,
    start_date,
    end_date,
    progress: clampInt(req.body.progress, 0, 100, 0),
    status,
    phase
  };

  await runSupabase(
    req,
    res,
    (db) => db.from('tasks').insert([newTask]).select(taskSelect).single(),
    201
  );
});

app.put('/api/tasks/:id', async (req, res) => {
  const id = parseUuidParam(res, req.params.id);
  if (!id) return;

  const updates = pick(req.body, [
    'title',
    'assigned_to',
    'skill_required',
    'start_date',
    'end_date',
    'progress',
    'status',
    'phase',
    'project_id'
  ]);

  if (updates.progress !== undefined) updates.progress = clampInt(updates.progress, 0, 100, 0);
  if (updates.assigned_to === '') updates.assigned_to = null;
  if (updates.assigned_to && !isUuid(updates.assigned_to)) {
    return res.status(400).json({ error: 'Invalid assigned_to' });
  }
  if (updates.status && !TASK_STATUSES.has(updates.status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (updates.phase && !TASK_PHASES.has(updates.phase)) {
    return res.status(400).json({ error: 'Invalid phase' });
  }
  if (updates.start_date && !/^\d{4}-\d{2}-\d{2}$/.test(updates.start_date)) {
    return res.status(400).json({ error: 'start_date must be YYYY-MM-DD' });
  }
  if (updates.end_date && !/^\d{4}-\d{2}-\d{2}$/.test(updates.end_date)) {
    return res.status(400).json({ error: 'end_date must be YYYY-MM-DD' });
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' });
  }

  await runSupabase(req, res, (db) =>
    db.from('tasks').update(updates).eq('id', id).select(taskSelect).single()
  );
});

app.delete('/api/tasks/:id', async (req, res) => {
  await runDelete(req, res, 'tasks');
});

// --- RISKS ---
app.get('/api/risks', async (req, res) => {
  await runSupabase(req, res, (db) => db.from('risks').select('*').order('title'));
});

app.post('/api/risks', async (req, res) => {
  const project_id = req.body.project_id;
  const title = requireString(res, req.body.title, 'title');
  const mitigation = requireString(res, req.body.mitigation, 'mitigation', { max: 2000 });
  if (res.headersSent) return;

  if (!isUuid(project_id)) {
    return res.status(400).json({ error: 'Invalid project_id' });
  }

  const status = req.body.status || 'open';
  if (!RISK_STATUSES.has(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const newRisk = {
    project_id,
    title,
    likelihood: clampInt(req.body.likelihood, 1, 5, 1),
    impact: clampInt(req.body.impact, 1, 5, 1),
    mitigation,
    status
  };

  await runSupabase(req, res, (db) => db.from('risks').insert([newRisk]).select().single(), 201);
});

app.put('/api/risks/:id', async (req, res) => {
  const id = parseUuidParam(res, req.params.id);
  if (!id) return;

  const updates = pick(req.body, ['title', 'likelihood', 'impact', 'mitigation', 'status']);
  if (updates.likelihood !== undefined) updates.likelihood = clampInt(updates.likelihood, 1, 5, 1);
  if (updates.impact !== undefined) updates.impact = clampInt(updates.impact, 1, 5, 1);
  if (updates.status && !RISK_STATUSES.has(updates.status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' });
  }

  await runSupabase(req, res, (db) =>
    db.from('risks').update(updates).eq('id', id).select().single()
  );
});

app.delete('/api/risks/:id', async (req, res) => {
  await runDelete(req, res, 'risks');
});

// --- CHANGE REQUESTS ---
app.get('/api/change-requests', async (req, res) => {
  await runSupabase(req, res, (db) =>
    db.from('change_requests').select('*').order('created_at', { ascending: false })
  );
});

app.post('/api/change-requests', async (req, res) => {
  const project_id = req.body.project_id;
  const title = requireString(res, req.body.title, 'title');
  const description = requireString(res, req.body.description, 'description', { max: 5000 });
  const requested_by = requireString(res, req.body.requested_by, 'requested_by');
  if (res.headersSent) return;

  if (!isUuid(project_id)) {
    return res.status(400).json({ error: 'Invalid project_id' });
  }

  const status = req.body.status || 'pending';
  if (!CR_STATUSES.has(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const newChangeRequest = {
    project_id,
    title,
    description,
    budget_impact: Number(req.body.budget_impact) || 0,
    status,
    requested_by
  };

  await runSupabase(req, res, (db) =>
    db.from('change_requests').insert([newChangeRequest]).select().single(), 201
  );
});

app.put('/api/change-requests/:id', async (req, res) => {
  const id = parseUuidParam(res, req.params.id);
  if (!id) return;

  const updates = pick(req.body, ['title', 'description', 'budget_impact', 'status', 'requested_by']);
  if (updates.budget_impact !== undefined) updates.budget_impact = Number(updates.budget_impact) || 0;
  if (updates.status && !CR_STATUSES.has(updates.status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' });
  }

  await runSupabase(req, res, (db) =>
    db.from('change_requests').update(updates).eq('id', id).select().single()
  );
});

app.delete('/api/change-requests/:id', async (req, res) => {
  await runDelete(req, res, 'change_requests');
});

// --- REPORTS (stub — integrate email provider before production send) ---
app.post('/api/reports/send', async (req, res) => {
  const { reportContent, projectId } = req.body;

  if (!projectId || !reportContent) {
    return res.status(400).json({ error: 'Missing report content or project ID' });
  }
  if (!isUuid(projectId)) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }

  res.status(501).json({
    error: 'Email delivery is not configured. Copy the report from the Executive Report tab instead.',
    success: false
  });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: NODE_ENV === 'production' ? 'Internal server error' : err.message });
});

app.listen(PORT, () => {
  console.log(`Atlas PM API running on http://localhost:${PORT} (${NODE_ENV})`);
});
