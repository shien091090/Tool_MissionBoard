import { elapsedMs } from './growth.js';

const KEEP_COMPLETED_MS = 3 * 24 * 3600_000;

export function emptyState() {
  return {
    tasks: [],
    completed: [],
    settings: { scale: 100, opacity: 100, autoStart: true, sound: true },
    ui: { collapsed: false, pos: null },
  };
}

export function addTask(state, title, now, id = crypto.randomUUID()) {
  const task = {
    id, title, parentId: null, growthStart: now, frozenMs: 0,
    hiddenAt: null, hiddenUntil: null, hiddenBy: null, isNew: false,
  };
  return { ...state, tasks: [task, ...state.tasks] };
}

export function renameTask(state, id, title) {
  return { ...state, tasks: state.tasks.map(t => (t.id === id ? { ...t, title } : t)) };
}

export function deleteTask(state, id) {
  return { ...state, tasks: state.tasks.filter(t => t.id !== id && t.parentId !== id) };
}

export function hasChildren(state, id) {
  return state.tasks.some(t => t.parentId === id);
}

export function completeTask(state, id, now) {
  const task = state.tasks.find(t => t.id === id);
  if (!task || hasChildren(state, id)) return state;
  const done = { id: task.id, title: task.title, completedAt: now, elapsedMs: elapsedMs(task, now) };
  return {
    ...state,
    tasks: state.tasks.filter(t => t.id !== id),
    completed: [done, ...state.completed],
  };
}

export function restoreCompleted(state, doneId, now) {
  const done = state.completed.find(d => d.id === doneId);
  if (!done) return state;
  const task = {
    id: done.id, title: done.title, parentId: null,
    growthStart: now - done.elapsedMs, frozenMs: 0,
    hiddenAt: null, hiddenUntil: null, hiddenBy: null, isNew: false,
  };
  return {
    ...state,
    tasks: [task, ...state.tasks],
    completed: state.completed.filter(d => d.id !== doneId),
  };
}

export function purgeCompleted(state, now) {
  return { ...state, completed: state.completed.filter(d => d.completedAt >= now - KEEP_COMPLETED_MS) };
}

export function visibleTasks(state) {
  return state.tasks.filter(t => t.hiddenUntil == null);
}
