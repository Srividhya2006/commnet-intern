-- ==========================================
-- Commnet PM Database Schema and Seed Data
-- Database: Supabase (PostgreSQL)
-- ==========================================

-- Enable pgcrypto for UUID generation if not already active
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Drop existing tables if they exist to allow clean setups
DROP TABLE IF EXISTS change_requests CASCADE;
DROP TABLE IF EXISTS risks CASCADE;
DROP TABLE IF EXISTS tasks CASCADE;
DROP TABLE IF EXISTS team_members CASCADE;
DROP TABLE IF EXISTS projects CASCADE;

-- 1. Projects Table
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  scope TEXT,
  budget NUMERIC(12, 2) DEFAULT 0.00,
  budget_allocations JSONB DEFAULT '[]'::jsonb,
  metrics JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_projects_user_id ON projects(user_id);

-- 2. Team Members Table
CREATE TABLE team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  skills TEXT[] NOT NULL,
  country TEXT NOT NULL,
  workload_pct INTEGER DEFAULT 0 CHECK (workload_pct BETWEEN 0 AND 100),
  timezone_offset TEXT NOT NULL -- e.g., "+4", "+5.5", "+8", "+3"
);

-- 3. Tasks / Milestones Table
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  assigned_to UUID REFERENCES team_members(id) ON DELETE SET NULL,
  skill_required TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  progress INTEGER DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  status TEXT DEFAULT 'outdated' CHECK (status IN ('outdated', 'next', 'review', 'done', 'present')),
  phase TEXT DEFAULT 'planning' CHECK (phase IN ('initiation', 'planning', 'execution', 'closure'))
);

-- 4. Risks Table
CREATE TABLE risks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  likelihood INTEGER CHECK (likelihood BETWEEN 1 AND 5),
  impact INTEGER CHECK (impact BETWEEN 1 AND 5),
  mitigation TEXT NOT NULL,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'mitigated', 'closed'))
);

-- 5. Change Requests Table
CREATE TABLE change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  budget_impact NUMERIC(12, 2) DEFAULT 0.00,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_by TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- ==========================================
-- SEED DATA SETUP
-- ==========================================

-- No seed projects: each authenticated user creates their own via the app.

-- Seed Team Members across UAE, India, Singapore, Qatar
INSERT INTO team_members (id, name, role, skills, country, workload_pct, timezone_offset) VALUES
  ('b1111111-1111-1111-1111-111111111111', 'Fatima Al-Mansoori', 'Global Lead PM', ARRAY['PMP Certified', 'Agile Product Owner', 'Stakeholder Management', 'Risk Management'], 'UAE', 85, '+4'),
  ('b2222222-2222-2222-2222-222222222222', 'Rahul Dev', 'Senior Architect', ARRAY['React Expert', 'Node.js', 'System Design', 'PostgreSQL'], 'India', 65, '+5.5'),
  ('b3333333-3333-3333-3333-333333333333', 'Li Wei', 'DevOps & Infrastructure Lead', ARRAY['Kubernetes', 'Supabase Cloud', 'AWS Architect', 'CI/CD Pipelines'], 'Singapore', 40, '+8'),
  ('b4444444-4444-4444-4444-444444444444', 'Tariq Mahmood', 'QA Automation Lead', ARRAY['E2E Testing', 'Cypress', 'Load Testing', 'PRINCE2 Framework'], 'Qatar', 50, '+3'),
  ('b5555555-5555-5555-5555-555555555555', 'Priya Sharma', 'UI/UX & Frontend Engineer', ARRAY['React Expert', 'CSS Animations', 'Figma Prototyping', 'Vanilla CSS'], 'India', 90, '+5.5');

-- Tasks, risks, and change requests start empty and are entered through the app.

-- ==========================================
-- ROW LEVEL SECURITY (production)
-- Run supabase-production-migration.sql on existing databases.
-- ==========================================

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE risks ENABLE ROW LEVEL SECURITY;
ALTER TABLE change_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY projects_select_own ON projects FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY projects_insert_own ON projects FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY projects_update_own ON projects FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY projects_delete_own ON projects FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY team_members_select_auth ON team_members FOR SELECT TO authenticated USING (true);
CREATE POLICY team_members_insert_auth ON team_members FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY team_members_update_auth ON team_members FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY team_members_delete_auth ON team_members FOR DELETE TO authenticated USING (true);

CREATE POLICY tasks_select_own ON tasks FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = tasks.project_id AND p.user_id = auth.uid()));
CREATE POLICY tasks_insert_own ON tasks FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM projects p WHERE p.id = tasks.project_id AND p.user_id = auth.uid()));
CREATE POLICY tasks_update_own ON tasks FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = tasks.project_id AND p.user_id = auth.uid()));
CREATE POLICY tasks_delete_own ON tasks FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = tasks.project_id AND p.user_id = auth.uid()));

CREATE POLICY risks_select_own ON risks FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = risks.project_id AND p.user_id = auth.uid()));
CREATE POLICY risks_insert_own ON risks FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM projects p WHERE p.id = risks.project_id AND p.user_id = auth.uid()));
CREATE POLICY risks_update_own ON risks FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = risks.project_id AND p.user_id = auth.uid()));
CREATE POLICY risks_delete_own ON risks FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = risks.project_id AND p.user_id = auth.uid()));

CREATE POLICY change_requests_select_own ON change_requests FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = change_requests.project_id AND p.user_id = auth.uid()));
CREATE POLICY change_requests_insert_own ON change_requests FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM projects p WHERE p.id = change_requests.project_id AND p.user_id = auth.uid()));
CREATE POLICY change_requests_update_own ON change_requests FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = change_requests.project_id AND p.user_id = auth.uid()));
CREATE POLICY change_requests_delete_own ON change_requests FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = change_requests.project_id AND p.user_id = auth.uid()));


