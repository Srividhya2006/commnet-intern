-- Production migration: per-user project ownership + Row Level Security
-- Run this in Supabase SQL Editor AFTER initial schema setup.
-- Safe to re-run: uses IF NOT EXISTS / DROP POLICY IF EXISTS

-- 1. Add owner to projects (links to Supabase Auth user)
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

-- 2. Enable RLS on all application tables
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE risks ENABLE ROW LEVEL SECURITY;
ALTER TABLE change_requests ENABLE ROW LEVEL SECURITY;

-- 3. Drop legacy policies if present
DROP POLICY IF EXISTS projects_select_own ON projects;
DROP POLICY IF EXISTS projects_insert_own ON projects;
DROP POLICY IF EXISTS projects_update_own ON projects;
DROP POLICY IF EXISTS projects_delete_own ON projects;

DROP POLICY IF EXISTS team_members_select_auth ON team_members;
DROP POLICY IF EXISTS team_members_insert_auth ON team_members;
DROP POLICY IF EXISTS team_members_update_auth ON team_members;
DROP POLICY IF EXISTS team_members_delete_auth ON team_members;

DROP POLICY IF EXISTS tasks_select_own ON tasks;
DROP POLICY IF EXISTS tasks_insert_own ON tasks;
DROP POLICY IF EXISTS tasks_update_own ON tasks;
DROP POLICY IF EXISTS tasks_delete_own ON tasks;

DROP POLICY IF EXISTS risks_select_own ON risks;
DROP POLICY IF EXISTS risks_insert_own ON risks;
DROP POLICY IF EXISTS risks_update_own ON risks;
DROP POLICY IF EXISTS risks_delete_own ON risks;

DROP POLICY IF EXISTS change_requests_select_own ON change_requests;
DROP POLICY IF EXISTS change_requests_insert_own ON change_requests;
DROP POLICY IF EXISTS change_requests_update_own ON change_requests;
DROP POLICY IF EXISTS change_requests_delete_own ON change_requests;

-- 4. Projects: users only see and manage their own projects
CREATE POLICY projects_select_own ON projects
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY projects_insert_own ON projects
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY projects_update_own ON projects
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY projects_delete_own ON projects
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- 5. Team members: shared read for assignee dropdowns; authenticated write
CREATE POLICY team_members_select_auth ON team_members
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY team_members_insert_auth ON team_members
  FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY team_members_update_auth ON team_members
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY team_members_delete_auth ON team_members
  FOR DELETE TO authenticated
  USING (true);

-- 6. Tasks: scoped through owned projects
CREATE POLICY tasks_select_own ON tasks
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = tasks.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY tasks_insert_own ON tasks
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = tasks.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY tasks_update_own ON tasks
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = tasks.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY tasks_delete_own ON tasks
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = tasks.project_id AND p.user_id = auth.uid()
    )
  );

-- 7. Risks: scoped through owned projects
CREATE POLICY risks_select_own ON risks
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = risks.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY risks_insert_own ON risks
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = risks.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY risks_update_own ON risks
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = risks.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY risks_delete_own ON risks
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = risks.project_id AND p.user_id = auth.uid()
    )
  );

-- 8. Change requests: scoped through owned projects
CREATE POLICY change_requests_select_own ON change_requests
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = change_requests.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY change_requests_insert_own ON change_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = change_requests.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY change_requests_update_own ON change_requests
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = change_requests.project_id AND p.user_id = auth.uid()
    )
  );

CREATE POLICY change_requests_delete_own ON change_requests
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = change_requests.project_id AND p.user_id = auth.uid()
    )
  );
