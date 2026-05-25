/** Shared enums — must match supabase-schema.sql CHECK constraints */

export const PROJECT_PHASES = ['initiation', 'planning', 'execution', 'closure'];

export const PHASE_LABELS = {
  initiation: 'Initiation',
  planning: 'Planning',
  execution: 'Execution',
  closure: 'Closure'
};

export const KANBAN_STATUSES = ['outdated', 'next', 'review', 'done', 'present'];

export const RISK_STATUSES = ['open', 'mitigated', 'closed'];

export const CR_STATUSES = ['pending', 'approved', 'rejected'];
