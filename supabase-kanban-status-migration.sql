-- Update existing task lane values and constraint for the new 5-column Kanban board.

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_status_check;

UPDATE tasks
SET status = CASE
  WHEN status = 'todo' THEN 'outdated'
  WHEN status = 'in_progress' THEN 'next'
  WHEN status = 'qa' THEN 'review'
  ELSE status
END
WHERE status IN ('todo', 'in_progress', 'qa');

ALTER TABLE tasks
ADD CONSTRAINT tasks_status_check
CHECK (status IN ('outdated', 'next', 'review', 'done', 'present'));

ALTER TABLE tasks ALTER COLUMN status SET DEFAULT 'outdated';
