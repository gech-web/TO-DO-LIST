// js/script.js

/* ============================================================
   TaskFlow – To-Do List Application
   ============================================================
   Features:
   - Add / Edit / Delete tasks
   - Toggle complete / pending
   - Priority (low / medium / high) & due dates
   - Filters: all, pending, completed, high priority
   - Search tasks by text
   - Delete all completed tasks
   - LocalStorage persistence (auto save & restore)
   - Dashboard stats + completion percentage
   - Confirmation before deleting a task
   - Friendly empty state
   ============================================================ */

// ---------- State ----------
let tasks = [];              // array of task objects
let currentFilter = 'all';   // 'all' | 'pending' | 'completed' | 'high'
let searchQuery = '';

// ---------- DOM References ----------
const taskListEl = document.getElementById('taskList');
const emptyStateEl = document.getElementById('emptyState');
const addTaskForm = document.getElementById('addTaskForm');
const taskInput = document.getElementById('taskInput');
const prioritySelect = document.getElementById('prioritySelect');
const dueDateInput = document.getElementById('dueDateInput');

const searchInput = document.getElementById('searchInput');
const filterButtons = document.querySelectorAll('.filter-btn');
const clearCompletedBtn = document.getElementById('clearCompletedBtn');

// Stats
const totalTasksEl = document.getElementById('totalTasks');
const completedTasksEl = document.getElementById('completedTasks');
const pendingTasksEl = document.getElementById('pendingTasks');
const completionPercentEl = document.getElementById('completionPercent');
const progressFillEl = document.getElementById('progressFill');

// Edit modal
const editModal = document.getElementById('editModal');
const editForm = document.getElementById('editForm');
const editTaskInput = document.getElementById('editTaskInput');
const editPriority = document.getElementById('editPriority');
const editDueDate = document.getElementById('editDueDate');
const cancelEditBtn = document.getElementById('cancelEditBtn');

// Currently editing task id
let editingTaskId = null;

// ---------- LocalStorage Helpers ----------
const STORAGE_KEY = 'taskflow_tasks';

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadTasks() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try {
      tasks = JSON.parse(stored);
      // Ensure every task has required fields (migration safety)
      tasks = tasks.map(t => ({
        id: t.id || Date.now() + Math.random(),
        text: t.text || '',
        completed: !!t.completed,
        priority: t.priority || 'medium',
        dueDate: t.dueDate || '',
        createdAt: t.createdAt || new Date().toISOString(),
      }));
    } catch {
      tasks = [];
    }
  } else {
    // Seed with a couple of sample tasks on first visit (optional)
    tasks = [
      {
        id: 'sample-1',
        text: 'Welcome to TaskFlow! 👋',
        completed: false,
        priority: 'medium',
        dueDate: '',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'sample-2',
        text: 'Try adding your first task above',
        completed: false,
        priority: 'high',
        dueDate: new Date(Date.now() + 86400000).toISOString().split('T')[0], // tomorrow
        createdAt: new Date().toISOString(),
      },
    ];
    saveTasks();
  }
}

// ---------- Utility: format date ----------
function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d)) return dateStr;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function isOverdue(dateStr) {
  if (!dateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dateStr + 'T00:00:00');
  return due < today;
}

// ---------- Dashboard Stats ----------
function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const pending = total - completed;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  totalTasksEl.textContent = total;
  completedTasksEl.textContent = completed;
  pendingTasksEl.textContent = pending;
  completionPercentEl.textContent = percent + '%';
  progressFillEl.style.width = percent + '%';
}

// ---------- Filter & Search Logic ----------
function getVisibleTasks() {
  let filtered = tasks;

  // Apply filter tab
  if (currentFilter === 'pending') {
    filtered = filtered.filter(t => !t.completed);
  } else if (currentFilter === 'completed') {
    filtered = filtered.filter(t => t.completed);
  } else if (currentFilter === 'high') {
    filtered = filtered.filter(t => t.priority === 'high');
  }

  // Apply search (case‑insensitive)
  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    filtered = filtered.filter(t => t.text.toLowerCase().includes(q));
  }

  // Sort: pending first, then by priority (high > medium > low), then by due date
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  filtered.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    }
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return 0;
  });

  return filtered;
}

// ---------- Render Task List ----------
function renderTasks() {
  const visible = getVisibleTasks();
  taskListEl.innerHTML = '';

  if (visible.length === 0) {
    emptyStateEl.classList.remove('hidden');
    taskListEl.classList.add('hidden');
  } else {
    emptyStateEl.classList.add('hidden');
    taskListEl.classList.remove('hidden');

    visible.forEach(task => {
      const li = document.createElement('li');
      li.className = `task-item${task.completed ? ' completed' : ''}`;
      li.dataset.id = task.id;

      const overdue = isOverdue(task.dueDate) && !task.completed;
      const dueDateHtml = task.dueDate
        ? `<span class="due-date${overdue ? ' overdue' : ''}">📅 ${formatDate(task.dueDate)}${overdue ? ' (overdue)' : ''}</span>`
        : '';

      li.innerHTML = `
        <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} aria-label="Toggle task completion">
        <span class="priority-dot ${task.priority}" title="Priority: ${task.priority}"></span>
        <div class="task-content">
          <span class="task-text">${escapeHtml(task.text)}</span>
          <div class="task-meta">
            <span class="priority-badge ${task.priority}">${task.priority}</span>
            ${dueDateHtml}
          </div>
        </div>
        <div class="task-actions">
          <button class="icon-btn edit-btn" title="Edit task">✏️</button>
          <button class="icon-btn delete-btn" title="Delete task">🗑️</button>
        </div>
      `;

      // Attach event listeners
      const checkbox = li.querySelector('.task-checkbox');
      checkbox.addEventListener('change', () => toggleTask(task.id));

      const editBtn = li.querySelector('.edit-btn');
      editBtn.addEventListener('click', () => openEditModal(task.id));

      const deleteBtn = li.querySelector('.delete-btn');
      deleteBtn.addEventListener('click', () => deleteTask(task.id));

      taskListEl.appendChild(li);
    });
  }

  updateStats();
}

// Prevent XSS by escaping HTML
function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[m]));
}

// ---------- CRUD Operations ----------
function addTask(text, priority, dueDate) {
  const newTask = {
    id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
    text: text.trim(),
    completed: false,
    priority,
    dueDate: dueDate || '',
    createdAt: new Date().toISOString(),
  };
  tasks.push(newTask);
  saveTasks();
  renderTasks();
}

function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  saveTasks();
  renderTasks();
}

function deleteTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  const confirmed = confirm(`Delete task: "${task.text}"?`);
  if (!confirmed) return;
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  renderTasks();
}

function updateTask(id, updates) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  Object.assign(task, updates);
  saveTasks();
  renderTasks();
}

function clearCompleted() {
  const completedCount = tasks.filter(t => t.completed).length;
  if (completedCount === 0) {
    alert('No completed tasks to clear.');
    return;
  }
  const confirmed = confirm(`Delete all ${completedCount} completed task(s)?`);
  if (!confirmed) return;
  tasks = tasks.filter(t => !t.completed);
  saveTasks();
  renderTasks();
}

// ---------- Edit Modal ----------
function openEditModal(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  editingTaskId = id;
  editTaskInput.value = task.text;
  editPriority.value = task.priority;
  editDueDate.value = task.dueDate || '';

  editModal.classList.remove('hidden');
  editModal.setAttribute('aria-hidden', 'false');
  editTaskInput.focus();
}

function closeEditModal() {
  editingTaskId = null;
  editModal.classList.add('hidden');
  editModal.setAttribute('aria-hidden', 'true');
}

// ---------- Event Listeners ----------
// Add task form
addTaskForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = taskInput.value.trim();
  if (!text) return; // required attribute handles it, but extra guard

  addTask(text, prioritySelect.value, dueDateInput.value);

  // Reset form
  taskInput.value = '';
  prioritySelect.value = 'medium';
  dueDateInput.value = '';
  taskInput.focus();
});

// Filter buttons
filterButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    filterButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderTasks();
  });
});

// Search input
searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderTasks();
});

// Clear completed
clearCompletedBtn.addEventListener('click', clearCompleted);

// Edit form submit
editForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!editingTaskId) return;

  const newText = editTaskInput.value.trim();
  if (!newText) return;

  updateTask(editingTaskId, {
    text: newText,
    priority: editPriority.value,
    dueDate: editDueDate.value,
  });

  closeEditModal();
});

// Cancel edit
cancelEditBtn.addEventListener('click', closeEditModal);

// Close modal on overlay click (but not content)
editModal.addEventListener('click', (e) => {
  if (e.target === editModal) closeEditModal();
});

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !editModal.classList.contains('hidden')) {
    closeEditModal();
  }
});

// ---------- Initialisation ----------
function init() {
  loadTasks();
  renderTasks();
}

init();
