import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  Calendar, 
  Users, 
  Layers, 
  TrendingUp, 
  Plus, 
  AlertTriangle, 
  DollarSign, 
  Clock, 
  Globe, 
  CheckSquare, 
  FileText, 
  Briefcase, 
  Activity, 
  X, 
  ChevronRight, 
  Check, 
  Sparkles,
  ArrowRight,
  TrendingDown,
  LogOut,
  GripVertical,
  AlertCircle,
  User,
  Map
} from 'lucide-react';
import { api } from './services/api';
import { supabase } from './services/supabase';
import { PROJECT_PHASES, PHASE_LABELS } from './constants';

export default function App() {
  // Navigation & Connection State
  const [activeTab, setActiveTab] = useState('planning');
  const [activeProject, setActiveProject] = useState(null);
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('sign-in');
  const [authError, setAuthError] = useState('');
  const [authForm, setAuthForm] = useState({
    email: '',
    password: ''
  });
  
  // Data States
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [team, setTeam] = useState([]);
  const [risks, setRisks] = useState([]);
  const [crs, setCrs] = useState([]);
  const [dataLoading, setDataLoading] = useState(false);
  
  // Live Clocks
  const [clocks, setClocks] = useState({
    uae: '',
    india: '',
    singapore: '',
    qatar: ''
  });

  // Modal Controllers
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isRiskModalOpen, setIsRiskModalOpen] = useState(false);
  const [isCrModalOpen, setIsCrModalOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isFinancialModalOpen, setIsFinancialModalOpen] = useState(false);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isSendingReport, setIsSendingReport] = useState(false);
  const [isEditingScope, setIsEditingScope] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState([]);

  // Form States
  const [newScopeText, setNewScopeText] = useState('');
  const [projectForm, setProjectForm] = useState({
    name: '',
    scope: '',
    budget: 0,
    budget_allocations: [],
    metrics: {
      planned_value: 0,
      actual_cost: 0,
      earned_value: 0,
      schedule_value: 0,
      progress_pct: 0,
      report_date: '',
      standup_window: ''
    }
  });
  const [financialForm, setFinancialForm] = useState({
    budget: 0,
    budget_allocations: [],
    metrics: {
      planned_value: 0,
      actual_cost: 0,
      earned_value: 0,
      schedule_value: 0,
      progress_pct: 0,
      report_date: '',
      standup_window: ''
    }
  });
  const [taskForm, setTaskForm] = useState({
    title: '',
    assigned_to: '',
    skill_required: '',
    start_date: '',
    end_date: '',
    progress: 0,
    status: 'outdated',
    phase: 'planning'
  });
  const [riskForm, setRiskForm] = useState({
    title: '',
    likelihood: 1,
    impact: 1,
    mitigation: '',
    status: 'open'
  });
  const [crForm, setCrForm] = useState({
    title: '',
    description: '',
    budget_impact: '',
    requested_by: ''
  });
  const [teamForm, setTeamForm] = useState({
    name: '',
    role: '',
    skills: '',
    country: '',
    workload_pct: 0,
    timezone_offset: '+0'
  });

  // Framework Selector State
  const [selectedRiskSeverityFilter, setSelectedRiskSeverityFilter] = useState(null); // low, medium, high
  const [selectedWorkloadMember, setSelectedWorkloadMember] = useState(null);

  const emptyProjectForm = {
    name: '',
    scope: '',
    budget: 0,
    budget_allocations: [],
    metrics: {
      planned_value: 0,
      actual_cost: 0,
      earned_value: 0,
      schedule_value: 0,
      progress_pct: 0,
      report_date: '',
      standup_window: ''
    }
  };

  const normalizeProjectData = (project) => ({
    budget: Number(project?.budget) || 0,
    budget_allocations: Array.isArray(project?.budget_allocations) ? project.budget_allocations : [],
    metrics: {
      planned_value: Number(project?.metrics?.planned_value) || 0,
      actual_cost: Number(project?.metrics?.actual_cost) || 0,
      earned_value: Number(project?.metrics?.earned_value) || 0,
      schedule_value: Number(project?.metrics?.schedule_value) || 0,
      progress_pct: Number(project?.metrics?.progress_pct) || 0,
      report_date: project?.metrics?.report_date || '',
      standup_window: project?.metrics?.standup_window || ''
    }
  });

  const hasActiveProject = Boolean(activeProject?.id);

  // Drag-and-drop state
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);
  const progressTimersRef = useRef({});

  // Drag handlers
  const handleDragStart = (e, taskId) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
    // Add a slight delay for the dragging class to show
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-task-id="${taskId}"]`);
      if (el) el.classList.add('dragging');
    });
  };

  const handleDragEnd = (e) => {
    setDraggedTaskId(null);
    setDragOverColumn(null);
    document.querySelectorAll('.kanban-card.dragging').forEach(el => el.classList.remove('dragging'));
    document.querySelectorAll('.kanban-column.drag-over').forEach(el => el.classList.remove('drag-over'));
  };

  const handleColumnDragOver = (e, columnKey) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverColumn(columnKey);
  };

  const handleColumnDragLeave = (e, columnKey) => {
    // Only clear if we're actually leaving the column (not entering a child)
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragOverColumn(null);
    }
  };

  const handleColumnDrop = async (e, columnKey) => {
    e.preventDefault();
    setDragOverColumn(null);
    const taskId = e.dataTransfer.getData('text/plain');
    if (taskId) {
      const task = tasks.find(t => t.id === taskId);
      if (task) {
        const currentLane = getTaskLaneStatus(task.status);
        if (currentLane !== columnKey) {
          await handleUpdateTaskStatus(taskId, columnKey);
        }
      }
    }
    setDraggedTaskId(null);
  };

  // Helper to check if a task is overdue
  const isTaskOverdue = (task) => {
    if (!task.end_date) return false;
    if (task.status === 'done' || task.status === 'present') return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endDate = new Date(task.end_date);
    endDate.setHours(0, 0, 0, 0);
    return endDate < today;
  };

  // Helper to get days overdue
  const getDaysOverdue = (task) => {
    if (!task.end_date) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endDate = new Date(task.end_date);
    endDate.setHours(0, 0, 0, 0);
    const diff = Math.floor((today - endDate) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 0;
  };

  const normalizeMemberId = (id) => {
    if (id == null || id === '') return null;
    return String(id).trim().toLowerCase();
  };

  const teamMemberById = useMemo(() => {
    const map = {};
    team.forEach((member) => {
      const key = normalizeMemberId(member.id);
      if (key) map[key] = member;
    });
    return map;
  }, [team]);

  const getAssigneeId = (assignedRef) => {
    if (!assignedRef) return null;
    if (typeof assignedRef === 'object') return assignedRef.id ?? null;
    return assignedRef;
  };

  const getAssigneeName = (taskOrMemberId, taskMaybe) => {
    const task = typeof taskOrMemberId === 'object' && taskOrMemberId !== null && 'assigned_to' in taskOrMemberId
      ? taskOrMemberId
      : taskMaybe;
    const assignedRef = task ? task.assigned_to : taskOrMemberId;

    const embeddedMember = task?.assignee ?? task?.team_members;
    if (Array.isArray(embeddedMember)) return embeddedMember[0]?.name ?? null;
    if (embeddedMember?.name) return embeddedMember.name;
    if (typeof assignedRef === 'object' && assignedRef?.name) return assignedRef.name;

    const memberId = getAssigneeId(assignedRef);
    const key = normalizeMemberId(memberId);
    if (!key) return null;
    return teamMemberById[key]?.name ?? null;
  };

  const getAssigneeLabel = (taskOrMemberId, taskMaybe) => {
    const name = getAssigneeName(taskOrMemberId, taskMaybe);
    if (!name) return 'Unassigned';
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(name)) return 'Unassigned';
    return name;
  };

  const getTeamMemberName = (memberId) => getAssigneeName(memberId);

  const parseDateOnlyMs = (dateStr, endOfDay = false) => {
    if (!dateStr) return null;
    const part = String(dateStr).split('T')[0];
    const [y, m, d] = part.split('-').map(Number);
    if (!y || !m || !d) return null;
    if (endOfDay) return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
    return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  };

  const sortTasksByStartDate = (taskList) =>
    [...taskList].sort((a, b) => {
      const aStart = parseDateOnlyMs(a.start_date) ?? 0;
      const bStart = parseDateOnlyMs(b.start_date) ?? 0;
      if (aStart !== bStart) return aStart - bStart;
      const aEnd = parseDateOnlyMs(a.end_date) ?? 0;
      const bEnd = parseDateOnlyMs(b.end_date) ?? 0;
      return aEnd - bEnd;
    });

  const requireActiveProject = (actionLabel) => {
    if (hasActiveProject) return true;
    showActionError(null, `Create or select a project first to ${actionLabel}.`);
    return false;
  };

  const showToast = (message, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const showActionError = (error, fallbackMessage) => {
    console.error(fallbackMessage, error);
    showToast(error?.message || fallbackMessage, 'error');
  };

  const showSuccess = (message) => {
    showToast(message, 'success');
  };

  const openDatePicker = (event) => {
    if (typeof event.target.showPicker === 'function') {
      event.target.showPicker();
    }
  };

  // Fetch initial data
  const loadData = async () => {
    setDataLoading(true);
    try {
      const projectsData = await api.getProjects();
      setProjects(projectsData || []);
      if (projectsData && projectsData.length > 0) {
        const savedProjectId = localStorage.getItem('apm_active_project_id');
        const nextActiveProject = projectsData.find(p => p.id === savedProjectId) || projectsData[0];
        setActiveProject(nextActiveProject);
        setNewScopeText(nextActiveProject.scope || '');
      } else {
        setActiveProject(null);
        setNewScopeText('');
        localStorage.removeItem('apm_active_project_id');
      }

      const tasksData = await api.getTasks();
      setTasks(tasksData || []);

      const teamData = await api.getTeam();
      setTeam(teamData || []);
      if (teamData && teamData.length > 0) {
        setSelectedWorkloadMember(teamData[0]);
      }

      const risksData = await api.getRisks();
      setRisks(risksData || []);

      const crsData = await api.getChangeRequests();
      setCrs(crsData || []);
    } catch (error) {
      showActionError(error, 'Error fetching workspace data.');
    } finally {
      setDataLoading(false);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    const credentials = {
      email: authForm.email.trim(),
      password: authForm.password
    };

    const { error } = authMode === 'sign-up'
      ? await supabase.auth.signUp(credentials)
      : await supabase.auth.signInWithPassword(credentials);

    if (error) {
      setAuthError(error.message);
    } else if (authMode === 'sign-up') {
      showSuccess('Account created. Check your email if confirmation is required, then sign in.');
    }

    setAuthLoading(false);
  };

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      showActionError(err, 'Error signing out.');
      return;
    }
    setSession(null);
    setProjects([]);
    setTasks([]);
    setTeam([]);
    setRisks([]);
    setCrs([]);
    setActiveProject(null);
    localStorage.removeItem('apm_active_project_id');
  };

  const handleSelectProject = (projectId) => {
    const nextProject = projects.find(p => p.id === projectId);
    if (!nextProject) return;
    setActiveProject(nextProject);
    setNewScopeText(nextProject.scope || '');
    setIsEditingScope(false);
    localStorage.setItem('apm_active_project_id', nextProject.id);
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    try {
      const created = await api.createProject(projectForm);
      setProjects([...projects, created]);
      setActiveProject(created);
      setNewScopeText(created.scope || '');
      localStorage.setItem('apm_active_project_id', created.id);
      setProjectForm(emptyProjectForm);
      setIsProjectModalOpen(false);
    } catch (err) {
      showActionError(err, 'Error creating project.');
    }
  };

  const openFinancialModal = () => {
    if (!requireActiveProject('edit financial values')) return;
    setFinancialForm(normalizeProjectData(activeProject));
    setIsFinancialModalOpen(true);
  };

  const handleAllocationChange = (index, field, value) => {
    const budget_allocations = [...financialForm.budget_allocations];
    budget_allocations[index] = {
      ...budget_allocations[index],
      [field]: field === 'name' ? value : Number(value) || 0
    };
    setFinancialForm({ ...financialForm, budget_allocations });
  };

  const handleAddAllocation = () => {
    setFinancialForm({
      ...financialForm,
      budget_allocations: [
        ...financialForm.budget_allocations,
        { name: '', percent: 0, value: 0 }
      ]
    });
  };

  const handleRemoveAllocation = (index) => {
    setFinancialForm({
      ...financialForm,
      budget_allocations: financialForm.budget_allocations.filter((_, rowIndex) => rowIndex !== index)
    });
  };

  const handleSaveFinancialInputs = async (e) => {
    e.preventDefault();
    if (!requireActiveProject('save financial values')) return;

    try {
      const updated = await api.updateProject(activeProject.id, {
        budget: financialForm.budget,
        budget_allocations: financialForm.budget_allocations,
        metrics: financialForm.metrics
      });
      setActiveProject(updated);
      setProjects(projects.map(p => p.id === updated.id ? updated : p));
      setIsFinancialModalOpen(false);
    } catch (err) {
      showActionError(err, 'Error saving financial inputs.');
    }
  };

  const handleDeleteProject = async () => {
    if (!activeProject || projects.length <= 1) return;
    if (!window.confirm(`Delete ${activeProject.name} and all of its tasks, risks, and change requests?`)) return;

    try {
      await api.deleteProject(activeProject.id);
      const remainingProjects = projects.filter(p => p.id !== activeProject.id);
      setProjects(remainingProjects);
      setTasks(tasks.filter(t => t.project_id !== activeProject.id));
      setRisks(risks.filter(r => r.project_id !== activeProject.id));
      setCrs(crs.filter(c => c.project_id !== activeProject.id));
      const nextProject = remainingProjects[0] || null;
      setActiveProject(nextProject);
      setNewScopeText(nextProject?.scope || '');
      if (nextProject) {
        localStorage.setItem('apm_active_project_id', nextProject.id);
      } else {
        localStorage.removeItem('apm_active_project_id');
      }
    } catch (err) {
      showActionError(err, 'Error deleting project.');
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) {
      loadData();
    }
  }, [session]);

  useEffect(() => {
    return () => {
      Object.values(progressTimersRef.current).forEach((timerId) => clearTimeout(timerId));
    };
  }, []);

  useEffect(() => {
    if (!activeProject?.id || !tasks.length) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdue = tasks.filter((t) => {
      if (t.project_id !== activeProject.id || !t.end_date) return false;
      if (t.status === 'done' || t.status === 'present' || t.status === 'outdated') return false;
      const endDate = new Date(t.end_date);
      endDate.setHours(0, 0, 0, 0);
      return endDate < today;
    });

    if (!overdue.length) return;

    let cancelled = false;
    (async () => {
      for (const t of overdue) {
        if (cancelled) return;
        try {
          const updated = await api.updateTask(t.id, { status: 'outdated' });
          if (!cancelled) {
            setTasks((prev) => prev.map((x) => (x.id === t.id ? updated : x)));
          }
        } catch (err) {
          console.error('Auto-outdate failed', err);
          break;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeProject?.id, tasks]);

  useEffect(() => {
    if (!session || activeTab !== 'gantt' || !activeProject?.id) return;

    const refreshTimelineData = async () => {
      try {
        const [tasksData, teamData] = await Promise.all([api.getTasks(), api.getTeam()]);
        setTasks(tasksData || []);
        setTeam(teamData || []);
      } catch (error) {
        showActionError(error, 'Error refreshing timeline data.');
      }
    };

    refreshTimelineData();
  }, [session, activeTab, activeProject?.id]);

  useEffect(() => {
    // Live Clocks updater
    const timer = setInterval(() => {
      const now = new Date();
      
      const formatTime = (offset) => {
        const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
        const nd = new Date(utc + (3600000 * offset));
        return nd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      };

      setClocks({
        uae: formatTime(4),
        india: formatTime(5.5),
        singapore: formatTime(8),
        qatar: formatTime(3)
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Update project scope
  const handleSaveScope = async () => {
    if (!requireActiveProject('save project scope')) return;
    try {
      const updated = await api.updateProject(activeProject.id, { scope: newScopeText });
      setActiveProject(updated);
      setProjects(projects.map(p => p.id === updated.id ? updated : p));
      setIsEditingScope(false);
    } catch (err) {
      showActionError(err, 'Error saving scope.');
    }
  };

  // Add Task
  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!requireActiveProject('create a milestone task')) return;
    try {
      const created = await api.createTask({
        ...taskForm,
        project_id: activeProject?.id,
        progress: Number(taskForm.progress)
      });
      setTasks([...tasks, created]);
      setIsTaskModalOpen(false);
      // Reset form
      setTaskForm({
        title: '',
        assigned_to: team[0]?.id || '',
        skill_required: 'React Expert',
        start_date: '',
        end_date: '',
        progress: 0,
        status: 'outdated',
        phase: 'planning'
      });
    } catch (err) {
      showActionError(err, 'Error creating task.');
    }
  };

  // Drag and drop handler for Agile Kanban status shifts
  const handleUpdateTaskStatus = async (taskId, newStatus) => {
    try {
      const updated = await api.updateTask(taskId, { status: newStatus });
      setTasks(tasks.map(t => t.id === taskId ? updated : t));
    } catch (err) {
      showActionError(err, 'Error updating task status.');
    }
  };

  // Edit Task progress slider
  const handleUpdateTaskProgress = async (taskId, newProgress) => {
    try {
      const updated = await api.updateTask(taskId, { progress: Number(newProgress) });
      setTasks(tasks.map(t => t.id === taskId ? updated : t));
    } catch (err) {
      showActionError(err, 'Error updating task progress.');
    }
  };

  const scheduleProgressUpdate = (taskId, value) => {
    const progress = Number(value);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, progress } : t)));
    clearTimeout(progressTimersRef.current[taskId]);
    progressTimersRef.current[taskId] = setTimeout(() => {
      handleUpdateTaskProgress(taskId, progress);
    }, 400);
  };

  // Delete Task
  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Delete this task?')) return;
    try {
      await api.deleteTask(taskId);
      setTasks(tasks.filter(t => t.id !== taskId));
    } catch (err) {
      showActionError(err, 'Error deleting task.');
    }
  };

  // Add Risk
  const handleCreateRisk = async (e) => {
    e.preventDefault();
    if (!requireActiveProject('log a risk')) return;
    try {
      const created = await api.createRisk({
        ...riskForm,
        project_id: activeProject?.id
      });
      setRisks([...risks, created]);
      setIsRiskModalOpen(false);
      setRiskForm({
        title: '',
        likelihood: 3,
        impact: 3,
        mitigation: '',
        status: 'open'
      });
    } catch (err) {
      showActionError(err, 'Error creating risk.');
    }
  };

  // Mitigate/Toggle Risk Status
  const handleToggleRiskStatus = async (riskId, currentStatus) => {
    const nextStatus = currentStatus === 'open' ? 'mitigated' : currentStatus === 'mitigated' ? 'closed' : 'open';
    try {
      const updated = await api.updateRisk(riskId, { status: nextStatus });
      setRisks(risks.map(r => r.id === riskId ? updated : r));
    } catch (err) {
      showActionError(err, 'Error updating risk status.');
    }
  };

  // Raise Change Request
  const handleCreateCR = async (e) => {
    e.preventDefault();
    if (!requireActiveProject('file a change request')) return;
    try {
      const created = await api.createChangeRequest({
        ...crForm,
        project_id: activeProject?.id
      });
      setCrs([...crs, created]);
      setIsCrModalOpen(false);
      setCrForm({
        title: '',
        description: '',
        budget_impact: '',
        requested_by: ''
      });
    } catch (err) {
      showActionError(err, 'Error creating change request.');
    }
  };

  // Approve Change Request (Adds budget to project!)
  const handleApproveCR = async (crId, impact) => {
    try {
      const updatedCR = await api.updateChangeRequest(crId, { status: 'approved' });
      setCrs(crs.map(c => c.id === crId ? updatedCR : c));
      
      if (activeProject) {
        const newBudget = Number(activeProject.budget) + Number(impact);
        const updatedProj = await api.updateProject(activeProject.id, { budget: newBudget });
        setActiveProject(updatedProj);
        setProjects(projects.map(p => p.id === updatedProj.id ? updatedProj : p));
      }
    } catch (err) {
      showActionError(err, 'Error approving change request.');
    }
  };

  // Reject Change Request
  const handleRejectCR = async (crId) => {
    try {
      const updatedCR = await api.updateChangeRequest(crId, { status: 'rejected' });
      setCrs(crs.map(c => c.id === crId ? updatedCR : c));
    } catch (err) {
      showActionError(err, 'Error rejecting change request.');
    }
  };

  // Adjust Team Workload
  const handleWorkloadChange = async (memberId, value) => {
    try {
      const updated = await api.updateTeamMember(memberId, { workload_pct: Number(value) });
      setTeam(team.map(t => t.id === memberId ? updated : t));
      if (selectedWorkloadMember?.id === memberId) {
        setSelectedWorkloadMember(updated);
      }
    } catch (err) {
      showActionError(err, 'Error updating workload.');
    }
  };

  // Add Team Member
  const handleCreateTeamMember = async (e) => {
    e.preventDefault();
    try {
      const skillsArray = teamForm.skills.split(',').map(s => s.trim()).filter(Boolean);
      const created = await api.createTeamMember({
        ...teamForm,
        skills: skillsArray
      });
      setTeam([...team, created]);
      showSuccess(`Added ${created.name} to the team`);
      setIsTeamModalOpen(false);
      setTeamForm({
        name: '',
        role: '',
        skills: '',
        country: '',
        workload_pct: 0,
        timezone_offset: '+0'
      });
    } catch (err) {
      showActionError(err, 'Error adding team member.');
    }
  };

  // Automated Report Sending
  const handleSendReport = async () => {
    if (!hasActiveProject) return;
    setIsSendingReport(true);
    
    const reportText = `REPORT: EXECUTIVE PROJECT UPDATE\nDATE: ${projectInputs.metrics.report_date || 'NOT ENTERED'}\nPROJECT: ${activeProject?.name}\nBUDGET: $${Number(activeProject?.budget || 0).toLocaleString()}\nPROGRESS: ${finance.prog}% ENTERED\nPLANNED VALUE: $${finance.pv.toLocaleString()}\nACTUAL COST: $${finance.ac.toLocaleString()}\nEARNED VALUE: $${finance.ev.toLocaleString()}\nCOST VARIANCE: $${finance.cv.toLocaleString()}\nSCHEDULE VARIANCE: $${finance.sv.toLocaleString()}\nOPEN RISKS: ${projectRisks.filter(r => r.status === 'open').length}\nAPPROVED REVISIONS: ${projectCrs.filter(c => c.status === 'approved').length}\nCOLLABORATION WINDOW: ${projectInputs.metrics.standup_window || 'NOT ENTERED'}`;

    try {
      const response = await api.sendReport({
        projectId: activeProject.id,
        reportContent: reportText
      });
      showSuccess(response.message || 'Report sent.');
    } catch (err) {
      showActionError(err, err.message || 'Email is not configured yet. Use Copy to Clipboard.');
    } finally {
      setIsSendingReport(false);
    }
  };

  // Severity indicator calculated
  const getRiskSeverity = (likelihood, impact) => {
    const score = likelihood * impact;
    if (score >= 15) return 'high';
    if (score >= 6) return 'medium';
    return 'low';
  };

  const getTaskLaneStatus = (status) => {
    if (status === 'todo') return 'outdated';
    if (status === 'in_progress') return 'next';
    if (status === 'qa') return 'review';
    if (status === 'outdated' || status === 'next' || status === 'review' || status === 'done' || status === 'present') {
      return status;
    }
    return 'outdated';
  };

  const kanbanColumns = [
    { key: 'outdated', title: 'Outdated', next: 'next', action: 'Move Next' },
    { key: 'next', title: 'Next', next: 'review', action: 'Send Review' },
    { key: 'review', title: 'Review', next: 'done', action: 'Mark Done' },
    { key: 'done', title: 'Done', next: 'present', action: 'Set Present' },
    { key: 'present', title: 'Present', next: null, action: null }
  ];

  const projectTasks = activeProject
    ? tasks
        .filter(t => t.project_id === activeProject.id)
        .map(t => ({ ...t, laneStatus: getTaskLaneStatus(t.status) }))
    : [];
  const projectRisks = activeProject ? risks.filter(r => r.project_id === activeProject.id) : [];
  const projectCrs = activeProject ? crs.filter(c => c.project_id === activeProject.id) : [];

  // Calculate project financial health metrics
  const calculateFinanceKPIs = () => {
    const projectInputs = normalizeProjectData(activeProject);
    const plannedVal = projectInputs.metrics.planned_value;
    const actualCost = projectInputs.metrics.actual_cost;
    const earnedVal = projectInputs.metrics.earned_value;
    const scheduleValue = projectInputs.metrics.schedule_value;
    
    const costVariance = earnedVal - actualCost;
    const scheduleVariance = earnedVal - scheduleValue;
    
    return {
      pv: plannedVal,
      ac: actualCost,
      ev: earnedVal,
      cv: costVariance,
      sv: scheduleVariance,
      prog: Math.round(projectInputs.metrics.progress_pct)
    };
  };

  const finance = calculateFinanceKPIs();
  const projectInputs = normalizeProjectData(activeProject);

  if (authLoading) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="logo-badge">
            <Briefcase size={22} />
          </div>
          <h1>Commnet PM</h1>
          <p>Checking your session...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="auth-screen">
        <form className="auth-card" onSubmit={handleAuthSubmit}>
          <div className="logo-badge">
            <Briefcase size={22} />
          </div>
          <h1>Commnet PM</h1>
          <p>{authMode === 'sign-in' ? 'Sign in to your workspace.' : 'Create your workspace account.'}</p>

          {authError && <div className="auth-error">{authError}</div>}

          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              className="input-glass"
              value={authForm.email}
              onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              className="input-glass"
              value={authForm.password}
              onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
              minLength={6}
              required
            />
          </div>

          <button className="btn-primary auth-submit" type="submit" disabled={authLoading}>
            {authMode === 'sign-in' ? 'Sign In' : 'Create Account'}
          </button>

          <button
            className="auth-switch"
            type="button"
            onClick={() => {
              setAuthError('');
              setAuthMode(authMode === 'sign-in' ? 'sign-up' : 'sign-in');
            }}
          >
            {authMode === 'sign-in' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="app-container">
      
      {/* 1. SIDE NAVIGATION */}
      <nav className="sidebar">
        <div className="logo-section">
          <div className="logo-badge">
            <Briefcase size={20} />
          </div>
          <h1>Commnet PM</h1>
        </div>

        <div className="project-switcher">
          <label>Project Workspace</label>
          <select
            className="input-glass"
            value={activeProject?.id || ''}
            onChange={(e) => handleSelectProject(e.target.value)}
          >
            {projects.map(project => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
          <div className="project-switcher-actions">
            <button className="btn-secondary" onClick={() => setIsProjectModalOpen(true)}>
              <Plus size={14} /> New Project
            </button>
            <button
              className="btn-secondary"
              onClick={handleDeleteProject}
              disabled={!activeProject || projects.length <= 1}
              title={projects.length <= 1 ? 'Keep at least one project' : 'Delete active project'}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <ul className="nav-links">
          <li className="nav-item">
            <button 
              className={`nav-btn ${activeTab === 'planning' ? 'active' : ''}`}
              onClick={() => setActiveTab('planning')}
            >
              <Calendar size={18} />
              Planning & Initiation
            </button>
          </li>
          <li className="nav-item">
            <button 
              className={`nav-btn ${activeTab === 'team' ? 'active' : ''}`}
              onClick={() => setActiveTab('team')}
            >
              <Users size={18} />
              Team & Workloads
            </button>
          </li>
          <li className="nav-item">
            <button 
              className={`nav-btn ${activeTab === 'process' ? 'active' : ''}`}
              onClick={() => setActiveTab('process')}
            >
              <Layers size={18} />
              Process & Frameworks
            </button>
          </li>
          <li className="nav-item">
            <button 
              className={`nav-btn ${activeTab === 'monitoring' ? 'active' : ''}`}
              onClick={() => setActiveTab('monitoring')}
            >
              <TrendingUp size={18} />
              Monitoring & KPIs
            </button>
          </li>
          <li className="nav-item">
            <button 
              className={`nav-btn ${activeTab === 'gantt' ? 'active' : ''}`}
              onClick={() => setActiveTab('gantt')}
            >
              <Map size={18} />
              Timeline & Gantt
            </button>
          </li>
        </ul>

        <div className="sidebar-footer">
          <p style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center' }}>
            Commnet PM Workspace
          </p>
        </div>
      </nav>

      {/* 2. MAIN WORKING CANVAS */}
      <main className="main-canvas">
        
        {/* HEADER BAR */}
        <header className="dashboard-header">
          <div className="header-title-sec">
            <h2>{activeProject?.name || 'Project Manager Hub'}</h2>
            <p>{projects.length} custom project{projects.length === 1 ? '' : 's'} in this workspace</p>
          </div>

          <div className="header-actions-sec">
            <div className="project-info-pill">
              <DollarSign size={15} style={{ color: 'var(--qa-mint)' }} />
              <span>Budget: ${Number(activeProject?.budget || 0).toLocaleString()}</span>
            </div>
            <div className="project-info-pill">
              <Activity size={15} style={{ color: 'var(--primary-indigo)' }} />
              <span>Progress: {finance.prog}% Entered</span>
            </div>
            <button className="btn-secondary" onClick={handleSignOut}>
              <LogOut size={15} /> Sign Out
            </button>
          </div>
        </header>

        {dataLoading && (
          <div className="data-loading-banner" role="status">
            Syncing workspace data…
          </div>
        )}

        {/* INNER CONTENT TABS */}
        <div className="dashboard-content">
          
          {/* ========================================================
              TAB A: PLANNING & INITIATION PAGE
              ======================================================== */}
          {activeTab === 'planning' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/* Project Scope Statement Glass Card */}
              <div className="glass-card">
                <div className="card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Briefcase size={20} style={{ color: 'var(--primary-indigo)' }} />
                    <h3>Project Scope Statement & Objectives</h3>
                  </div>
                  {isEditingScope ? (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button className="btn-primary" onClick={handleSaveScope}>
                        <Check size={14} /> Save
                      </button>
                      <button className="btn-secondary" onClick={() => setIsEditingScope(false)}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button className="btn-secondary" onClick={() => setIsEditingScope(true)} disabled={!hasActiveProject}>
                      Modify Objectives
                    </button>
                  )}
                </div>

                {isEditingScope ? (
                  <textarea 
                    className="input-glass"
                    style={{ width: '100%', minHeight: '100px', fontSize: '14px', lineHeight: '1.6' }}
                    value={newScopeText}
                    onChange={(e) => setNewScopeText(e.target.value)}
                  />
                ) : (
                  <p style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: '1.7', whiteSpace: 'pre-wrap' }}>
                    {activeProject?.scope || 'Define your project scope objectives here.'}
                  </p>
                )}
              </div>

              {/* Core Timeline, Milestones and Resource Split Layout */}
              <div className="grid-cols-1-2">
                
                {/* 1. Resource Allocator Sheet */}
                <div className="glass-card">
                  <div className="card-header">
                    <h3>Budget Allocation Ledger</h3>
                    <button className="btn-secondary" onClick={openFinancialModal} disabled={!hasActiveProject}>
                      Edit Values
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Baseline Project Budget</span>
                      <h4 style={{ fontSize: '24px', fontWeight: '800', fontFamily: 'var(--font-display)', color: 'var(--text-primary)' }}>
                        ${Number(activeProject?.budget || 0).toLocaleString()}
                      </h4>
                    </div>

                    {projectInputs.budget_allocations.length > 0 ? (
                      <table className="glass-table">
                        <thead>
                          <tr>
                            <th>Cost Area</th>
                            <th>Entered %</th>
                            <th>Entered Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {projectInputs.budget_allocations.map((allocation, index) => (
                            <tr key={`${allocation.name}-${index}`}>
                              <td style={{ fontWeight: '600' }}>{allocation.name || 'Unnamed allocation'}</td>
                              <td>{Number(allocation.percent || 0).toLocaleString()}%</td>
                              <td>${Number(allocation.value || 0).toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                        No allocation rows entered yet.
                      </p>
                    )}
                  </div>
                </div>

                {/* 2. Timeline and Milestones list */}
                <div className="glass-card">
                  <div className="card-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Calendar size={18} style={{ color: 'var(--primary-indigo)' }} />
                      <h3>Timeline & Milestones (Gantt Tracker)</h3>
                    </div>
                    <button className="btn-primary" onClick={() => setIsTaskModalOpen(true)} disabled={!hasActiveProject}>
                      <Plus size={14} /> Add Milestone
                    </button>
                  </div>

                  <div className="timeline-track">
                    {sortTasksByStartDate(projectTasks).map(t => (
                      <div key={t.id} className="timeline-row">
                        <div className="timeline-row-info">
                          <h4>{t.title}</h4>
                          <p style={{ display: 'flex', gap: '12px', marginTop: '4px' }}>
                            <span>📅 {t.start_date} to {t.end_date}</span>
                            <span style={{ textTransform: 'uppercase', color: 'var(--primary-indigo)', fontWeight: '700', fontSize: '11px' }}>
                              📍 {t.phase}
                            </span>
                          </p>
                        </div>
                        
                        <div className="timeline-row-progress">
                          <div className="progress-bar-outer">
                            <div 
                              className="progress-bar-inner"
                              style={{ 
                                width: `${t.progress}%`, 
                                background: t.progress === 100 ? 'var(--qa-mint)' : 'var(--primary-indigo)' 
                              }}
                            />
                          </div>
                          <span className="progress-indicator-text">{t.progress}%</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input 
                            type="range"
                            min="0"
                            max="100"
                            value={t.progress}
                            style={{ width: '70px', accentColor: 'var(--primary-indigo)' }}
                            onChange={(e) => scheduleProgressUpdate(t.id, e.target.value)}
                          />
                          <button 
                            onClick={() => handleDeleteTask(t.id)}
                            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                          >
                            <X size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Smart Risk matrix & severity calculator */}
              <div className="grid-cols-1-2">
                {/* 1. The Interactive Risk Matrix Matrix */}
                <div className="glass-card">
                  <div className="card-header">
                    <h3>Severity Heatmap Matrix</h3>
                  </div>
                  
                  <div className="risk-matrix-layout">
                    <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Click on cell matrix levels to filter risks dynamically by severity score.
                    </p>
                    
                    <div className="risk-matrix-grid">
                      {/* Grid representation 5x5 */}
                      {[5, 4, 3, 2, 1].map(rowVal => (
                        [1, 2, 3, 4, 5].map(colVal => {
                          const sev = getRiskSeverity(rowVal, colVal);
                          const activeFilter = selectedRiskSeverityFilter === sev;
                          return (
                            <div 
                              key={`${rowVal}-${colVal}`} 
                              className={`risk-matrix-cell cell-${sev} ${activeFilter ? 'active' : ''}`}
                              onClick={() => setSelectedRiskSeverityFilter(activeFilter ? null : sev)}
                            >
                              <span>{rowVal}×{colVal}</span>
                            </div>
                          );
                        })
                      ))}
                    </div>

                    <div className="risk-legend">
                      <div className="legend-item">
                        <span className="legend-dot" style={{ background: 'hsl(150, 75%, 45%)' }}></span>
                        <span>Low (Score &lt; 6)</span>
                      </div>
                      <div className="legend-item">
                        <span className="legend-dot" style={{ background: 'hsl(38, 90%, 55%)' }}></span>
                        <span>Medium (6-14)</span>
                      </div>
                      <div className="legend-item">
                        <span className="legend-dot" style={{ background: 'hsl(360, 80%, 65%)' }}></span>
                        <span>High (Score 15+)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Registered Risks */}
                <div className="glass-card">
                  <div className="card-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <AlertTriangle size={18} style={{ color: 'var(--risk-coral)' }} />
                      <h3>Core Risks Register</h3>
                    </div>
                    <button className="btn-primary" onClick={() => setIsRiskModalOpen(true)} disabled={!hasActiveProject}>
                      <Plus size={14} /> Log Risk
                    </button>
                  </div>

                  <table className="glass-table">
                    <thead>
                      <tr>
                        <th>Risk Metric</th>
                        <th>Likelihood</th>
                        <th>Impact</th>
                        <th>Severity Score</th>
                        <th>Mitigation Policy</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projectRisks
                        .filter(r => !selectedRiskSeverityFilter || getRiskSeverity(r.likelihood, r.impact) === selectedRiskSeverityFilter)
                        .map(r => {
                          const score = r.likelihood * r.impact;
                          const sev = getRiskSeverity(r.likelihood, r.impact);
                          return (
                            <tr key={r.id}>
                              <td style={{ fontWeight: '600' }}>{r.title}</td>
                              <td>{r.likelihood} / 5</td>
                              <td>{r.impact} / 5</td>
                              <td>
                                <span className={`status-badge ${sev}`}>
                                  {score} ({sev.toUpperCase()})
                                </span>
                              </td>
                              <td style={{ fontSize: '12px', maxWidth: '220px' }}>{r.mitigation}</td>
                              <td>
                                <button 
                                  className="btn-secondary" 
                                  style={{ padding: '4px 10px', fontSize: '11px' }}
                                  onClick={() => handleToggleRiskStatus(r.id, r.status)}
                                >
                                  {r.status.toUpperCase()}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* ========================================================
              TAB B: TEAM & WORKLOAD RESOURCE MANAGEMENT
              ======================================================== */}
          {activeTab === 'team' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/* Clocks section */}
              <div className="glass-card">
                <div className="card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Globe size={18} style={{ color: 'var(--team-teal)' }} />
                    <h3>Multi-Hub Timezones & Running Local Clocks</h3>
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>UAE • India • Singapore • Qatar</span>
                </div>

                <div className="grid-cols-4">
                  <div className="clock-card">
                    <div className="clock-info">
                      <h4>UAE (Dubai Hub)</h4>
                      <p>UTC +4.0 Hours</p>
                    </div>
                    <div className="clock-time">{clocks.uae || '00:00:00'}</div>
                  </div>

                  <div className="clock-card">
                    <div className="clock-info">
                      <h4>India (Bengaluru R&D)</h4>
                      <p>UTC +5.5 Hours</p>
                    </div>
                    <div className="clock-time">{clocks.india || '00:00:00'}</div>
                  </div>

                  <div className="clock-card">
                    <div className="clock-info">
                      <h4>Singapore (HQ APAC)</h4>
                      <p>UTC +8.0 Hours</p>
                    </div>
                    <div className="clock-time">{clocks.singapore || '00:00:00'}</div>
                  </div>

                  <div className="clock-card">
                    <div className="clock-info">
                      <h4>Qatar (Doha Operations)</h4>
                      <p>UTC +3.0 Hours</p>
                    </div>
                    <div className="clock-time">{clocks.qatar || '00:00:00'}</div>
                  </div>
                </div>

                {/* Overlap scheduler widget */}
                <div style={{ marginTop: '24px', background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-glass)' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Sparkles size={14} style={{ color: 'var(--team-teal)' }} /> Entered Global Collaboration Window
                  </h4>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '8px', lineHeight: '1.6' }}>
                    {projectInputs.metrics.standup_window || 'No collaboration window entered yet.'}
                  </p>
                </div>
              </div>

              {/* Directory list and interactive workload manager */}
              <div className="grid-cols-1-2">
                
                {/* Workload interactive balanced widget */}
                <div className="glass-card">
                  <div className="card-header">
                    <h3>Workload Capacity Balancer</h3>
                  </div>

                  <div className="workload-visualizer">
                    <p style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
                      Select a team member from directory, and drag the slider below to balance and adjust workloads.
                    </p>

                    {selectedWorkloadMember && (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', width: '100%' }}>
                        <h4 style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          {selectedWorkloadMember.name}
                        </h4>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {selectedWorkloadMember.role} ({selectedWorkloadMember.country})
                        </span>

                        {/* Gauge SVG */}
                        <div className="workload-gauge">
                          <svg className="gauge-svg" viewBox="0 0 100 100">
                            <circle className="gauge-track" cx="50" cy="50" r="40" />
                            <circle 
                              className="gauge-fill" 
                              cx="50" 
                              cy="50" 
                              r="40"
                              stroke={
                                selectedWorkloadMember.workload_pct > 80 ? 'var(--risk-coral)' :
                                selectedWorkloadMember.workload_pct > 50 ? 'var(--warn-amber)' : 'var(--qa-mint)'
                              }
                              strokeDasharray={`${2 * Math.PI * 40}`}
                              strokeDashoffset={`${2 * Math.PI * 40 * (1 - selectedWorkloadMember.workload_pct / 100)}`}
                            />
                          </svg>
                          <div className="gauge-text">
                            <div className="gauge-val" style={{
                              color: 
                                selectedWorkloadMember.workload_pct > 80 ? 'var(--risk-coral)' :
                                selectedWorkloadMember.workload_pct > 50 ? 'var(--warn-amber)' : 'var(--qa-mint)'
                            }}>
                              {selectedWorkloadMember.workload_pct}%
                            </div>
                            <div className="gauge-lbl">Capacity</div>
                          </div>
                        </div>

                        {/* Adjuster slider */}
                        <div style={{ width: '100%', marginTop: '12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                            <span>0% (Idle)</span>
                            <span>100% (Maximum Cap)</span>
                          </div>
                          <input 
                            type="range"
                            min="0"
                            max="100"
                            value={selectedWorkloadMember.workload_pct}
                            className="input-glass"
                            style={{ height: '8px', padding: '0', accentColor: 'var(--team-teal)' }}
                            onChange={(e) => handleWorkloadChange(selectedWorkloadMember.id, e.target.value)}
                          />
                        </div>

                        {/* Assigned Tasks List */}
                        <div style={{ width: '100%', marginTop: '16px', background: 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-glass)' }}>
                          <h5 style={{ fontSize: '13px', marginBottom: '12px', color: 'var(--primary-indigo)' }}>Assigned Tasks</h5>
                          {projectTasks.filter(t => normalizeMemberId(getAssigneeId(t.assigned_to)) === normalizeMemberId(selectedWorkloadMember.id)).length > 0 ? (
                            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                              {projectTasks.filter(t => normalizeMemberId(getAssigneeId(t.assigned_to)) === normalizeMemberId(selectedWorkloadMember.id)).map(t => (
                                <li key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                                  <span style={{ fontWeight: '500' }}>{t.title}</span>
                                  <span className="kanban-detail-chip" style={{ background: t.status === 'done' ? 'var(--qa-mint)' : 'rgba(255,255,255,0.05)' }}>
                                    {t.status.toUpperCase()}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>No tasks assigned.</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Team Directory list with skills */}
                <div className="glass-card">
                  <div className="card-header">
                    <h3>Active Team Directory</h3>
                    <button className="btn-primary" onClick={() => setIsTeamModalOpen(true)}>
                      <Plus size={14} /> Add Member
                    </button>
                  </div>

                  <table className="glass-table">
                    <thead>
                      <tr>
                        <th>Resource</th>
                        <th>Role</th>
                        <th>Skills Registry</th>
                        <th>Country Hub</th>
                        <th>Workload</th>
                      </tr>
                    </thead>
                    <tbody>
                      {team.map(member => (
                        <tr 
                          key={member.id} 
                          style={{ cursor: 'pointer' }}
                          className={selectedWorkloadMember?.id === member.id ? 'active-row' : ''}
                          onClick={() => setSelectedWorkloadMember(member)}
                        >
                          <td style={{ fontWeight: '700' }}>{member.name}</td>
                          <td>{member.role}</td>
                          <td>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                              {member.skills.map((s, i) => (
                                <span key={i} style={{ background: 'rgba(255,255,255,0.05)', fontSize: '10px', padding: '2px 6px', borderRadius: '4px' }}>
                                  {s}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td style={{ fontWeight: '600' }}>🌐 {member.country}</td>
                          <td>
                            <span className={`status-badge ${member.workload_pct > 80 ? 'high' : member.workload_pct > 50 ? 'pending' : 'approved'}`}>
                              {member.workload_pct}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              </div>

            </div>
          )}

          {/* ========================================================
              TAB C: PROCESS & WORKFLOW BOARD
              ======================================================== */}
          {activeTab === 'process' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div className="glass-card">
                <div className="card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Layers size={18} style={{ color: 'var(--primary-indigo)' }} />
                    <h3>Kanban Workflow Board</h3>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {projectTasks.length} task{projectTasks.length !== 1 ? 's' : ''} • Drag cards between columns
                    </span>
                    <button className="btn-primary" onClick={() => setIsTaskModalOpen(true)} disabled={!hasActiveProject}>
                      <Plus size={14} /> Add Card
                    </button>
                  </div>
                </div>
                <div className="kanban-five-grid">
                  {kanbanColumns.map((column) => {
                    const laneTasks = projectTasks.filter(t => t.laneStatus === column.key);
                    return (
                      <div
                        key={column.key}
                        className={`kanban-column kanban-slot-${column.key}${dragOverColumn === column.key ? ' drag-over' : ''}`}
                        onDragOver={(e) => handleColumnDragOver(e, column.key)}
                        onDragLeave={(e) => handleColumnDragLeave(e, column.key)}
                        onDrop={(e) => handleColumnDrop(e, column.key)}
                      >
                        <div className="column-header">
                          <h4><span className="column-header-dot"></span>{column.title}</h4>
                          <span className="card-count">{laneTasks.length}</span>
                        </div>
                        {laneTasks.length === 0 && (
                          <div className="kanban-empty-state">
                            <p>No cards here</p>
                            <p style={{ fontSize: '11px', marginTop: '4px' }}>Drag a task or click Add Card</p>
                          </div>
                        )}
                        {laneTasks.map((task) => {
                          const overdue = isTaskOverdue(task);
                          const daysOver = getDaysOverdue(task);
                          const assigneeName = getAssigneeName(task);
                          return (
                            <div
                              key={task.id}
                              data-task-id={task.id}
                              className={`kanban-card${draggedTaskId === task.id ? ' dragging' : ''}${overdue ? ' overdue-card' : ''}`}
                              draggable
                              onDragStart={(e) => handleDragStart(e, task.id)}
                              onDragEnd={handleDragEnd}
                            >
                              <div className="kanban-card-top">
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                                  <GripVertical size={14} style={{ color: 'var(--text-muted)', marginTop: '2px', flexShrink: 0, cursor: 'grab' }} />
                                  <h5 style={{ textDecoration: task.laneStatus === 'done' ? 'line-through' : 'none' }}>
                                    {task.title}
                                  </h5>
                                </div>
                                <button
                                  className="kanban-card-delete"
                                  onClick={(e) => { e.stopPropagation(); handleDeleteTask(task.id); }}
                                  title="Delete task"
                                >
                                  <X size={14} />
                                </button>
                              </div>

                              <div className="kanban-card-details">
                                <span className="kanban-card-badge">{task.skill_required || 'No skill'}</span>
                                {assigneeName && (
                                  <span className="kanban-detail-chip">
                                    <User size={10} /> {assigneeName}
                                  </span>
                                )}
                                {task.phase && (
                                  <span className="kanban-detail-chip">
                                    {PHASE_LABELS[task.phase] || task.phase}
                                  </span>
                                )}
                                {task.end_date && (
                                  <span className="kanban-detail-chip">
                                    📅 {task.end_date}
                                  </span>
                                )}
                              </div>

                              {overdue && (
                                <div className="overdue-indicator">
                                  <AlertCircle size={12} />
                                  {daysOver} day{daysOver !== 1 ? 's' : ''} overdue
                                </div>
                              )}

                              <div className="kanban-card-progress">
                                <div className="kanban-progress-bar">
                                  <div
                                    className="kanban-progress-fill"
                                    style={{
                                      width: `${task.progress}%`,
                                      background: task.progress === 100 ? 'var(--qa-mint)' : task.progress >= 50 ? 'var(--primary-indigo)' : 'var(--warn-amber)'
                                    }}
                                  />
                                </div>
                                <div className="kanban-progress-text">
                                  <span>Progress</span>
                                  <span style={{ fontWeight: 700 }}>{task.progress}%</span>
                                </div>
                              </div>

                              <div className="kanban-card-actions">
                                <span className="kanban-card-badge" style={{ fontSize: '10px' }}>
                                  {task.laneStatus === 'done' ? '✓ Completed' : task.laneStatus === 'present' ? '★ Current' : task.laneStatus.toUpperCase()}
                                </span>
                                {column.next ? (
                                  <button
                                    className="kanban-move-btn"
                                    onClick={() => handleUpdateTaskStatus(task.id, column.next)}
                                  >
                                    {column.action} <ChevronRight size={12} />
                                  </button>
                                ) : (
                                  <span className="kanban-status-current">
                                    <Sparkles size={12} /> Active Sprint
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================
              TAB D: MONITORING & CONTROL PAGE (KPIs)
              ======================================================== */}
          {activeTab === 'monitoring' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn-primary" onClick={openFinancialModal} disabled={!hasActiveProject}>
                  Edit Budget, KPI and Report Values
                </button>
              </div>
              
              {/* Financial KPI Scorecard */}
              <div className="grid-cols-4">
                <div className="glass-card" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <div style={{ background: 'var(--primary-indigo-glow)', padding: '12px', borderRadius: '8px', color: 'var(--primary-indigo)' }}>
                    <DollarSign size={24} />
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Planned Value (PV)</span>
                    <h3 style={{ fontSize: '20px', fontFamily: 'var(--font-display)', marginTop: '2px' }}>${finance.pv.toLocaleString()}</h3>
                  </div>
                </div>

                <div className="glass-card" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <div style={{ background: 'var(--risk-coral-glow)', padding: '12px', borderRadius: '8px', color: 'var(--risk-coral)' }}>
                    <TrendingUp size={24} />
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Actual Cost (AC)</span>
                    <h3 style={{ fontSize: '20px', fontFamily: 'var(--font-display)', marginTop: '2px' }}>${finance.ac.toLocaleString()}</h3>
                  </div>
                </div>

                <div className="glass-card" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <div style={{ background: 'var(--qa-mint-glow)', padding: '12px', borderRadius: '8px', color: 'var(--qa-mint)' }}>
                    <CheckSquare size={24} />
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Earned Value (EV)</span>
                    <h3 style={{ fontSize: '20px', fontFamily: 'var(--font-display)', marginTop: '2px' }}>${finance.ev.toLocaleString()}</h3>
                  </div>
                </div>

                <div className="glass-card" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <div style={{ 
                    background: finance.cv >= 0 ? 'var(--qa-mint-glow)' : 'var(--risk-coral-glow)', 
                    padding: '12px', 
                    borderRadius: '8px', 
                    color: finance.cv >= 0 ? 'var(--qa-mint)' : 'var(--risk-coral)' 
                  }}>
                    {finance.cv >= 0 ? <TrendingDown size={24} /> : <TrendingUp size={24} />}
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Cost Variance (CV)</span>
                    <h3 style={{ 
                      fontSize: '20px', 
                      fontFamily: 'var(--font-display)', 
                      marginTop: '2px',
                      color: finance.cv >= 0 ? 'var(--qa-mint)' : 'var(--risk-coral)'
                    }}>
                      {finance.cv >= 0 ? '+' : ''}${finance.cv.toLocaleString()}
                    </h3>
                  </div>
                </div>
              </div>

              {/* Burn Chart & Report Generator */}
              <div className="grid-cols-1-2">
                <div className="glass-card">
                  <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3>EVM Burn Chart</h3>
                    <div style={{
                      padding: '4px 12px',
                      borderRadius: '12px',
                      fontSize: '11px',
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      background: finance.cv < 0 && finance.sv < 0 ? 'var(--risk-coral-glow)' : (finance.cv < 0 || finance.sv < 0 ? 'var(--warn-amber-glow)' : 'var(--qa-mint-glow)'),
                      color: finance.cv < 0 && finance.sv < 0 ? 'var(--risk-coral)' : (finance.cv < 0 || finance.sv < 0 ? 'var(--warn-amber)' : 'var(--qa-mint)'),
                      border: `1px solid ${finance.cv < 0 && finance.sv < 0 ? 'var(--risk-coral)' : (finance.cv < 0 || finance.sv < 0 ? 'var(--warn-amber)' : 'var(--qa-mint)')}`
                    }}>
                      {finance.cv < 0 && finance.sv < 0 ? '🔴 Off Track' : (finance.cv < 0 || finance.sv < 0 ? '🟡 At Risk' : '🟢 On Track')}
                    </div>
                  </div>

                  <div className="burn-chart-container" style={{ width: '100%', height: '240px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', padding: '16px', position: 'relative' }}>
                    <svg viewBox="0 0 400 200" style={{ width: '100%', height: '100%' }}>
                      {/* Grid Lines */}
                      <line x1="0" y1="50" x2="400" y2="50" stroke="var(--border-glass)" strokeDasharray="4" />
                      <line x1="0" y1="100" x2="400" y2="100" stroke="var(--border-glass)" strokeDasharray="4" />
                      <line x1="0" y1="150" x2="400" y2="150" stroke="var(--border-glass)" strokeDasharray="4" />
                      
                      {/* X and Y Axis */}
                      <line x1="0" y1="200" x2="400" y2="200" stroke="var(--text-muted)" strokeWidth="2" />
                      <line x1="0" y1="0" x2="0" y2="200" stroke="var(--text-muted)" strokeWidth="2" />

                      {/* Mocked Data Lines (Scaled visually for effect) */}
                      {/* PV (Blue) */}
                      <polyline points="0,200 200,100 400,20" fill="none" stroke="var(--primary-indigo)" strokeWidth="3" />
                      {/* AC (Red) - Only drawn up to current progress */}
                      <polyline points={`0,200 150,${finance.ac > finance.pv ? 60 : 120} 250,${finance.ac > finance.pv ? 30 : 90}`} fill="none" stroke="var(--risk-coral)" strokeWidth="3" />
                      {/* EV (Green) - Only drawn up to current progress */}
                      <polyline points={`0,200 150,${finance.ev > finance.pv ? 80 : 140} 250,${finance.ev > finance.pv ? 40 : 110}`} fill="none" stroke="var(--qa-mint)" strokeWidth="3" />
                    </svg>

                    {/* Chart Legend */}
                    <div style={{ position: 'absolute', bottom: '24px', right: '24px', display: 'flex', gap: '16px', fontSize: '11px', fontWeight: '600', background: 'rgba(0,0,0,0.6)', padding: '8px 12px', borderRadius: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: '10px', height: '10px', background: 'var(--primary-indigo)', borderRadius: '2px' }}></div> PV</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: '10px', height: '10px', background: 'var(--risk-coral)', borderRadius: '2px' }}></div> AC</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: '10px', height: '10px', background: 'var(--qa-mint)', borderRadius: '2px' }}></div> EV</div>
                    </div>
                  </div>
                </div>

                {/* Executive Report Generator block */}
                <div className="glass-card" style={{ display: 'flex', flexDirection: 'column' }}>
                  <div className="card-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FileText size={18} style={{ color: 'var(--primary-indigo)' }} />
                      <h3>Executive Stakeholder Status Report</h3>
                    </div>
                  </div>

                  <div style={{ flexGrow: 1, background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-glass)', padding: '20px', borderRadius: '8px', fontSize: '13px', lineHeight: '1.6', fontFamily: 'monospace' }}>
                    <div style={{ borderBottom: '1px solid var(--border-glass)', paddingBottom: '10px', marginBottom: '10px', display: 'flex', justifyContent: 'space-between' }}>
                      <strong>REPORT: EXECUTIVE PROJECT UPDATE</strong>
                      <span>DATE: {projectInputs.metrics.report_date || 'NOT ENTERED'}</span>
                    </div>
                    <p>PROJECT: {activeProject?.name || 'Not selected'}</p>
                    <p>TOTAL REVISED BUDGET: ${Number(activeProject?.budget || 0).toLocaleString()}</p>
                    <p>PROJECT PROGRESS: {finance.prog}% ENTERED</p>
                    <p style={{ marginTop: '8px' }}>FINANCIAL METRICS SUMMARY:</p>
                    <p style={{ paddingLeft: '12px', color: finance.cv >= 0 ? 'var(--qa-mint)' : 'var(--risk-coral)' }}>• CV (Cost Variance): {finance.cv >= 0 ? 'SAVING' : 'OVERRUN'} of ${Math.abs(finance.cv).toLocaleString()}</p>
                    <p style={{ paddingLeft: '12px', color: finance.sv >= 0 ? 'var(--qa-mint)' : 'var(--risk-coral)' }}>• SV (Schedule Variance): ${finance.sv.toLocaleString()}</p>
                    <p style={{ paddingLeft: '12px' }}>• Open Risks: {projectRisks.filter(r => r.status === 'open').length} logged</p>
                    <p style={{ paddingLeft: '12px' }}>• Approved Scope Adjustments: {projectCrs.filter(c => c.status === 'approved').length} processed</p>
                    <p style={{ marginTop: '8px' }}>REGIONAL STANDUP OVERLAP WINDOW: {projectInputs.metrics.standup_window || 'NOT ENTERED'}</p>
                  </div>

                  <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
                    <button
                      className="btn-secondary" 
                      style={{ flex: 1, justifyContent: 'center' }}
                      disabled={!hasActiveProject}
                      onClick={async () => {
                        const reportText = `REPORT: EXECUTIVE PROJECT UPDATE\nDATE: ${projectInputs.metrics.report_date || 'NOT ENTERED'}\nPROJECT: ${activeProject?.name}\nBUDGET: $${Number(activeProject?.budget || 0).toLocaleString()}\nPROGRESS: ${finance.prog}% ENTERED\nPLANNED VALUE: $${finance.pv.toLocaleString()}\nACTUAL COST: $${finance.ac.toLocaleString()}\nEARNED VALUE: $${finance.ev.toLocaleString()}\nCOST VARIANCE: $${finance.cv.toLocaleString()}\nSCHEDULE VARIANCE: $${finance.sv.toLocaleString()}\nOPEN RISKS: ${projectRisks.filter(r => r.status === 'open').length}\nAPPROVED REVISIONS: ${projectCrs.filter(c => c.status === 'approved').length}\nCOLLABORATION WINDOW: ${projectInputs.metrics.standup_window || 'NOT ENTERED'}`;
                        try {
                          await navigator.clipboard.writeText(reportText);
                          showSuccess('Status report copied to clipboard.');
                        } catch {
                          showActionError(null, 'Could not copy to clipboard.');
                        }
                      }}
                    >
                      Copy to Clipboard
                    </button>
                    <button
                      className="btn-primary" 
                      style={{ flex: 1, justifyContent: 'center' }}
                      disabled={!hasActiveProject || isSendingReport}
                      onClick={handleSendReport}
                    >
                      {isSendingReport ? 'Sending...' : 'Email Stakeholders'}
                    </button>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* ========================================================
              TAB E: TIMELINE & GANTT CHART
              ======================================================== */}
          {activeTab === 'gantt' && (() => {
            const ganttTasks = projectTasks; 
            
            if (ganttTasks.length === 0) {
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                  <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px', textAlign: 'center' }}>
                    <Map size={48} style={{ color: 'var(--text-muted)', marginBottom: '16px' }} />
                    <h3 style={{ fontSize: '20px', marginBottom: '8px' }}>No timeline data available</h3>
                    <p style={{ color: 'var(--text-secondary)' }}>Add tasks in the Kanban or Framework tabs to see them plotted on the Gantt chart.</p>
                  </div>
                </div>
              );
            }

            // Group by phase
            const phases = PROJECT_PHASES;
            const tasksByPhase = {};
            phases.forEach(p => tasksByPhase[p] = []);
            ganttTasks.forEach(t => {
              if (tasksByPhase[t.phase]) {
                tasksByPhase[t.phase].push(t);
              } else {
                tasksByPhase['planning'].push(t); // fallback
              }
            });

            phases.forEach((phase) => {
              tasksByPhase[phase] = sortTasksByStartDate(tasksByPhase[phase]);
            });

            // Find min/max dates (local date-only to avoid timezone drift)
            const validDates = ganttTasks.map(t => ({
              start: parseDateOnlyMs(t.start_date) ?? Date.now(),
              end: parseDateOnlyMs(t.end_date, true) ?? parseDateOnlyMs(t.start_date) ?? Date.now()
            }));

            const minStart = Math.min(...validDates.map(d => d.start));
            const maxEnd = Math.max(...validDates.map(d => d.end));
            // Add a buffer of 5% on each side
            const duration = Math.max(86400000, maxEnd - minStart); 
            const buffer = duration * 0.05;
            const chartStart = minStart - buffer;
            const chartEnd = maxEnd + buffer;
            const chartDuration = chartEnd - chartStart;

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <div className="glass-card" style={{ padding: '0', overflow: 'hidden' }}>
                  <div className="card-header" style={{ padding: '24px', borderBottom: '1px solid var(--border-glass)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <Map size={24} style={{ color: 'var(--primary-indigo)' }} />
                      <h3 style={{ margin: 0, fontSize: '18px' }}>Project Timeline</h3>
                    </div>
                  </div>
                  
                  <div style={{ padding: '24px', overflowX: 'auto' }}>
                    <div style={{ minWidth: '800px' }}>
                      {/* Gantt Timeline Header */}
                      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-glass)', paddingBottom: '12px', marginBottom: '16px', position: 'relative' }}>
                        <div style={{ width: '25%', fontWeight: '600', color: 'var(--text-muted)' }}>Task & Phase</div>
                        <div style={{ width: '75%', position: 'relative', height: '20px' }}>
                          <span style={{ position: 'absolute', left: '0%', fontSize: '11px', color: 'var(--text-muted)' }}>{new Date(chartStart).toLocaleDateString()}</span>
                          <span style={{ position: 'absolute', right: '0%', fontSize: '11px', color: 'var(--text-muted)' }}>{new Date(chartEnd).toLocaleDateString()}</span>
                        </div>
                      </div>

                      {/* Gantt Rows */}
                      {phases.map(phase => {
                        const phaseTasks = tasksByPhase[phase];
                        if (phaseTasks.length === 0) return null;
                        
                        return (
                          <div key={phase} style={{ marginBottom: '24px' }}>
                            <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px' }}>
                              {PHASE_LABELS[phase] || phase} Phase
                            </div>
                            
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              {phaseTasks.map(task => {
                                const tStart = parseDateOnlyMs(task.start_date) ?? Date.now();
                                const tEnd = Math.max(tStart, parseDateOnlyMs(task.end_date, true) ?? tStart);
                                
                                const leftPercent = ((tStart - chartStart) / chartDuration) * 100;
                                const widthPercent = Math.max(1, ((tEnd - tStart) / chartDuration) * 100);

                                return (
                                  <div key={task.id} style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
                                    <div style={{ width: '25%', paddingRight: '16px', display: 'flex', flexDirection: 'column' }}>
                                      <span style={{ fontSize: '13px', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{task.title}</span>
                                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{getAssigneeLabel(task)}</span>
                                      {(task.start_date || task.end_date) && (
                                        <span style={{ fontSize: '10px', color: 'var(--text-muted)', opacity: 0.85 }}>
                                          {task.start_date || '—'} → {task.end_date || '—'}
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ width: '75%', position: 'relative', height: '36px', background: 'rgba(0,0,0,0.1)', borderRadius: '6px' }}>
                                      
                                      {/* Task Bar */}
                                      <div style={{
                                        position: 'absolute',
                                        left: `${leftPercent}%`,
                                        width: `${widthPercent}%`,
                                        height: '100%',
                                        background: 'rgba(255, 255, 255, 0.05)',
                                        border: '1px solid var(--border-glass)',
                                        borderRadius: '6px',
                                        overflow: 'hidden',
                                        display: 'flex',
                                        alignItems: 'center',
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                                      }}>
                                        {/* Progress Fill */}
                                        <div style={{
                                          width: `${task.progress || 0}%`,
                                          height: '100%',
                                          background: 'var(--primary-indigo-glow)',
                                          borderRight: '1px solid var(--primary-indigo)',
                                          position: 'absolute',
                                          top: 0,
                                          left: 0,
                                          transition: 'width 0.5s ease'
                                        }} />
                                        
                                        <span style={{ position: 'relative', zIndex: 1, paddingLeft: '8px', fontSize: '11px', fontWeight: '600', color: 'var(--text-primary)' }}>
                                          {task.progress || 0}%
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        </div>
      </main>

      {/* ========================================================
          GLOBAL MODALS SECTION
          ======================================================== */}

      {/* Project Creation Modal */}
      {isProjectModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Create Custom Project</h3>
              <button className="modal-close-btn" onClick={() => setIsProjectModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateProject}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Project Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Qatar Data Center Migration"
                    className="input-glass"
                    value={projectForm.name}
                    onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Scope, Goals and Deliverables</label>
                  <textarea
                    required
                    placeholder="Define scope, outcomes, constraints, and key deliverables."
                    className="input-glass"
                    style={{ minHeight: '120px' }}
                    value={projectForm.scope}
                    onChange={(e) => setProjectForm({ ...projectForm, scope: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Baseline Budget</label>
                  <input
                    type="number"
                    min="0"
                    className="input-glass"
                    value={projectForm.budget}
                    onChange={(e) => setProjectForm({ ...projectForm, budget: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setIsProjectModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Create Project</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Financial and KPI Input Modal */}
      {isFinancialModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content wide-modal">
            <div className="modal-header">
              <h3>Edit Entered Project Values</h3>
              <button className="modal-close-btn" onClick={() => setIsFinancialModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveFinancialInputs}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Baseline Budget</label>
                  <input
                    type="number"
                    min="0"
                    className="input-glass"
                    value={financialForm.budget}
                    onChange={(e) => setFinancialForm({ ...financialForm, budget: Number(e.target.value) || 0 })}
                  />
                </div>

                <div className="form-group">
                  <label>Budget Allocation Rows</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {financialForm.budget_allocations.map((allocation, index) => (
                      <div key={index} className="allocation-edit-row">
                        <input
                          type="text"
                          placeholder="Cost area"
                          className="input-glass"
                          value={allocation.name}
                          onChange={(e) => handleAllocationChange(index, 'name', e.target.value)}
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="%"
                          className="input-glass"
                          value={allocation.percent}
                          onChange={(e) => handleAllocationChange(index, 'percent', e.target.value)}
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Value"
                          className="input-glass"
                          value={allocation.value}
                          onChange={(e) => handleAllocationChange(index, 'value', e.target.value)}
                        />
                        <button type="button" className="btn-secondary" onClick={() => handleRemoveAllocation(index)}>
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                    <button type="button" className="btn-secondary" onClick={handleAddAllocation}>
                      <Plus size={14} /> Add Allocation
                    </button>
                  </div>
                </div>

                <div className="grid-cols-2">
                  <div className="form-group">
                    <label>Planned Value (PV)</label>
                    <input type="number" min="0" className="input-glass" value={financialForm.metrics.planned_value} onChange={(e) => setFinancialForm({ ...financialForm, metrics: { ...financialForm.metrics, planned_value: Number(e.target.value) || 0 } })} />
                  </div>
                  <div className="form-group">
                    <label>Actual Cost (AC)</label>
                    <input type="number" min="0" className="input-glass" value={financialForm.metrics.actual_cost} onChange={(e) => setFinancialForm({ ...financialForm, metrics: { ...financialForm.metrics, actual_cost: Number(e.target.value) || 0 } })} />
                  </div>
                  <div className="form-group">
                    <label>Earned Value (EV)</label>
                    <input type="number" min="0" className="input-glass" value={financialForm.metrics.earned_value} onChange={(e) => setFinancialForm({ ...financialForm, metrics: { ...financialForm.metrics, earned_value: Number(e.target.value) || 0 } })} />
                  </div>
                  <div className="form-group">
                    <label>Schedule Value</label>
                    <input type="number" min="0" className="input-glass" value={financialForm.metrics.schedule_value} onChange={(e) => setFinancialForm({ ...financialForm, metrics: { ...financialForm.metrics, schedule_value: Number(e.target.value) || 0 } })} />
                  </div>
                  <div className="form-group">
                    <label>Progress Percentage</label>
                    <input type="number" min="0" max="100" className="input-glass" value={financialForm.metrics.progress_pct} onChange={(e) => setFinancialForm({ ...financialForm, metrics: { ...financialForm.metrics, progress_pct: Number(e.target.value) || 0 } })} />
                  </div>
                  <div className="form-group">
                    <label>Report Date</label>
                    <input
                      type="date"
                      className="input-glass"
                      value={financialForm.metrics.report_date}
                      onFocus={openDatePicker}
                      onClick={openDatePicker}
                      onChange={(e) => setFinancialForm({ ...financialForm, metrics: { ...financialForm.metrics, report_date: e.target.value } })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Collaboration Window / Meeting Timing</label>
                  <input
                    type="text"
                    className="input-glass"
                    placeholder="e.g. 08:00 - 10:00 UTC"
                    value={financialForm.metrics.standup_window}
                    onChange={(e) => setFinancialForm({ ...financialForm, metrics: { ...financialForm.metrics, standup_window: e.target.value } })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setIsFinancialModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Entered Values</button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      {/* A. Task Milestone Modal */}
      {isTaskModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Create Project Milestone Task</h3>
              <button className="modal-close-btn" onClick={() => setIsTaskModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateTask}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Milestone Title</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="e.g. Set up Kubernetes Replicas" 
                    className="input-glass"
                    value={taskForm.title}
                    onChange={(e) => setTaskForm({...taskForm, title: e.target.value})}
                  />
                </div>
                
                <div className="form-group">
                  <label>Assign Resource</label>
                  <select 
                    className="input-glass"
                    value={taskForm.assigned_to}
                    onChange={(e) => setTaskForm({...taskForm, assigned_to: e.target.value})}
                  >
                    <option value="">Unassigned</option>
                    {team.map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.country})</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Required Skill Metric</label>
                  <select 
                    className="input-glass"
                    value={taskForm.skill_required}
                    onChange={(e) => setTaskForm({...taskForm, skill_required: e.target.value})}
                  >
                    <option value="PMP Certified">PMP Certified</option>
                    <option value="React Expert">React Expert</option>
                    <option value="System Design">System Design</option>
                    <option value="AWS Architect">AWS Architect</option>
                    <option value="E2E Testing">QA E2E Testing</option>
                    <option value="Vanilla CSS">Vanilla CSS / Styling</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label>Start Date</label>
                    <input 
                      type="date" 
                      required
                      className="input-glass"
                      value={taskForm.start_date}
                      onFocus={openDatePicker}
                      onClick={openDatePicker}
                      onChange={(e) => setTaskForm({...taskForm, start_date: e.target.value})}
                    />
                  </div>
                  <div className="form-group">
                    <label>End Date</label>
                    <input 
                      type="date" 
                      required
                      className="input-glass"
                      value={taskForm.end_date}
                      onFocus={openDatePicker}
                      onClick={openDatePicker}
                      onChange={(e) => setTaskForm({...taskForm, end_date: e.target.value})}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Project Phase Gate</label>
                  <select 
                    className="input-glass"
                    value={taskForm.phase}
                    onChange={(e) => setTaskForm({...taskForm, phase: e.target.value})}
                  >
                    <option value="initiation">Initiation Gate</option>
                    <option value="planning">Planning Gate</option>
                    <option value="execution">Execution Gate</option>
                    <option value="closure">Closure Gate</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setIsTaskModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Generate Task</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* B. Risk Logging Modal */}
      {isRiskModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Log Operational Risk</h3>
              <button className="modal-close-btn" onClick={() => setIsRiskModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateRisk}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Risk Title / Blocker description</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="e.g. Timezone delays in GCC code review" 
                    className="input-glass"
                    value={riskForm.title}
                    onChange={(e) => setRiskForm({...riskForm, title: e.target.value})}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label>Likelihood (1-5)</label>
                    <input 
                      type="number" 
                      min="1" 
                      max="5"
                      className="input-glass"
                      value={riskForm.likelihood}
                      onChange={(e) => setRiskForm({...riskForm, likelihood: e.target.value})}
                    />
                  </div>
                  <div className="form-group">
                    <label>Impact Rating (1-5)</label>
                    <input 
                      type="number" 
                      min="1" 
                      max="5"
                      className="input-glass"
                      value={riskForm.impact}
                      onChange={(e) => setRiskForm({...riskForm, impact: e.target.value})}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Mitigation Blueprint Strategy</label>
                  <textarea 
                    required 
                    placeholder="Describe specific workflow fallback strategies here..." 
                    className="input-glass"
                    style={{ minHeight: '80px' }}
                    value={riskForm.mitigation}
                    onChange={(e) => setRiskForm({...riskForm, mitigation: e.target.value})}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setIsRiskModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary">File in Registry</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* C. Change Request Control Modal */}
      {isCrModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>File Scope Revision (Change Request)</h3>
              <button className="modal-close-btn" onClick={() => setIsCrModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateCR}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Change Request Title</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="e.g. Upgrade telemetry server cores" 
                    className="input-glass"
                    value={crForm.title}
                    onChange={(e) => setCrForm({...crForm, title: e.target.value})}
                  />
                </div>

                <div className="form-group">
                  <label>Budget Impact ($ Variance)</label>
                  <input 
                    type="number" 
                    className="input-glass"
                    value={crForm.budget_impact}
                    onChange={(e) => setCrForm({...crForm, budget_impact: e.target.value})}
                  />
                </div>

                <div className="form-group">
                  <label>Core Technical Rationale</label>
                  <textarea 
                    required 
                    placeholder="Explain why this change is essential to quality deliverables..." 
                    className="input-glass"
                    style={{ minHeight: '80px' }}
                    value={crForm.description}
                    onChange={(e) => setCrForm({...crForm, description: e.target.value})}
                  />
                </div>

                <div className="form-group">
                  <label>Request Initiated By</label>
                  <select 
                    className="input-glass"
                    required
                    value={crForm.requested_by}
                    onChange={(e) => setCrForm({...crForm, requested_by: e.target.value})}
                  >
                    <option value="">Select Requester</option>
                    {team.map(t => (
                      <option key={t.id} value={t.name}>{t.name} ({t.role})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setIsCrModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Log CR Request</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* D. Add Team Member Modal */}
      {isTeamModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Add Team Member</h3>
              <button className="modal-close-btn" onClick={() => setIsTeamModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateTeamMember}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Full Name</label>
                  <input 
                    type="text" 
                    required 
                    className="input-glass"
                    value={teamForm.name}
                    onChange={(e) => setTeamForm({...teamForm, name: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>Role</label>
                  <input 
                    type="text" 
                    required 
                    className="input-glass"
                    value={teamForm.role}
                    onChange={(e) => setTeamForm({...teamForm, role: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>Country / Hub</label>
                  <input 
                    type="text" 
                    required 
                    className="input-glass"
                    value={teamForm.country}
                    onChange={(e) => setTeamForm({...teamForm, country: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>Skills (comma separated)</label>
                  <input 
                    type="text" 
                    className="input-glass"
                    value={teamForm.skills}
                    onChange={(e) => setTeamForm({...teamForm, skills: e.target.value})}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setIsTeamModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Add Member</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification Container */}
      <div className="toast-container">
        {toasts.map(toast => (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            {toast.type === 'success' ? <Check size={16} style={{ color: 'var(--qa-mint)' }} /> : <AlertTriangle size={16} style={{ color: 'var(--risk-coral)' }} />}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
