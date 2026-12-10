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

// ---- 鬧鐘隱藏 / 到期回來 / 放回 ----

export function snooze(state, id, until, now) {
  const target = state.tasks.find(t => t.id === id);
  if (!target) return state;
  const isMain = target.parentId == null;
  return {
    ...state,
    tasks: state.tasks.map(t => {
      if (t.id === id) return { ...t, hiddenAt: now, hiddenUntil: until, hiddenBy: null };
      if (isMain && t.parentId === id && t.hiddenUntil == null) {
        return { ...t, hiddenAt: now, hiddenUntil: until, hiddenBy: id };
      }
      return t;
    }),
  };
}

export function wake(task, now) {
  const span = task.hiddenAt != null ? now - task.hiddenAt : 0;
  return { ...task, frozenMs: task.frozenMs + span, hiddenAt: null, hiddenUntil: null, hiddenBy: null };
}

export function tick(state, now) {
  const woke = [];
  let tasks = state.tasks.map(t => {
    if (t.hiddenUntil != null && t.hiddenUntil <= now) {
      woke.push(t.id);
      return { ...wake(t, now), isNew: true };
    }
    return t;
  });
  const ids = new Set(tasks.map(t => t.id));
  const wokeSet = new Set(woke);
  const orphans = [];
  const rest = [];
  for (const t of tasks) {
    if (wokeSet.has(t.id) && t.parentId != null && !ids.has(t.parentId)) {
      orphans.push({ ...t, parentId: null });
    } else {
      rest.push(t);
    }
  }
  tasks = [...orphans, ...rest];
  return { state: purgeCompleted({ ...state, tasks }, now), woke };
}

export function restoreHidden(state, id, now) {
  const target = state.tasks.find(t => t.id === id);
  if (!target || target.hiddenUntil == null) return state;
  if (target.parentId != null) {
    const woken = { ...wake(target, now), parentId: null };
    return { ...state, tasks: [woken, ...state.tasks.filter(t => t.id !== id)] };
  }
  return {
    ...state,
    tasks: state.tasks.map(t =>
      t.id === id || (t.hiddenBy === id && t.hiddenUntil != null) ? wake(t, now) : t),
  };
}

export function displayRows(state) {
  const byId = new Map(state.tasks.map(t => [t.id, t]));
  return state.tasks
    .filter(t => t.hiddenUntil == null)
    .map(t => {
      const parent = t.parentId != null ? byId.get(t.parentId) : null;
      const depth = parent && parent.hiddenUntil == null ? 1 : 0;
      return { task: t, depth };
    });
}

export function clearNew(state, id) {
  return { ...state, tasks: state.tasks.map(t => (t.id === id ? { ...t, isNew: false } : t)) };
}

export function anyNew(state) {
  return state.tasks.some(t => t.isNew);
}

export function hiddenList(state, now) {
  return state.tasks
    .filter(t => t.hiddenUntil != null && t.hiddenBy == null)
    .map(t => ({
      task: t,
      remainingMs: Math.max(0, t.hiddenUntil - now),
      children: state.tasks.filter(c => c.hiddenBy === t.id && c.hiddenUntil != null),
    }));
}
