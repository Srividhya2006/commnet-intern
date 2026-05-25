import { supabase } from './supabase';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

const getAccessToken = async () => {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error('You must be signed in to use the API.');
  return token;
};

const parseResponseBody = (text) => {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const request = async (path, options = {}) => {
  const token = await getAccessToken();

  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
      }
    });
  } catch {
    throw new Error('Unable to reach the API server. Check your connection and VITE_API_BASE_URL.');
  }

  const text = await res.text();
  const data = parseResponseBody(text);

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }

  return data;
};

const jsonBody = (payload) => JSON.stringify(payload);

export const api = {
  getProjects: () => request('/projects'),
  createProject: (payload) => request('/projects', { method: 'POST', body: jsonBody(payload) }),
  updateProject: (id, payload) => request(`/projects/${id}`, { method: 'PUT', body: jsonBody(payload) }),
  deleteProject: (id) => request(`/projects/${id}`, { method: 'DELETE' }),

  getTeam: () => request('/team'),
  createTeamMember: (payload) => request('/team', { method: 'POST', body: jsonBody(payload) }),
  updateTeamMember: (id, payload) => request(`/team/${id}`, { method: 'PUT', body: jsonBody(payload) }),
  deleteTeamMember: (id) => request(`/team/${id}`, { method: 'DELETE' }),

  getTasks: () => request('/tasks'),
  createTask: (payload) => request('/tasks', { method: 'POST', body: jsonBody(payload) }),
  updateTask: (id, payload) => request(`/tasks/${id}`, { method: 'PUT', body: jsonBody(payload) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  getRisks: () => request('/risks'),
  createRisk: (payload) => request('/risks', { method: 'POST', body: jsonBody(payload) }),
  updateRisk: (id, payload) => request(`/risks/${id}`, { method: 'PUT', body: jsonBody(payload) }),
  deleteRisk: (id) => request(`/risks/${id}`, { method: 'DELETE' }),

  getChangeRequests: () => request('/change-requests'),
  createChangeRequest: (payload) => request('/change-requests', { method: 'POST', body: jsonBody(payload) }),
  updateChangeRequest: (id, payload) => request(`/change-requests/${id}`, { method: 'PUT', body: jsonBody(payload) }),
  deleteChangeRequest: (id) => request(`/change-requests/${id}`, { method: 'DELETE' }),

  sendReport: (payload) => request('/reports/send', { method: 'POST', body: jsonBody(payload) })
};
