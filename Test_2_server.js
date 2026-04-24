// ============================================================
// Launchmen Task API
// Developer Candidate Test — Trial 2 (Fixed)
// ============================================================
// Run with: npm install && node Test_2_server.js
// Server starts on: http://localhost:3000
// ============================================================

const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

const DB_FILE = path.join(__dirname, 'Test_2_tasks.json');
const ALLOWED_STATUSES = ['pending', 'done'];

function loadTasks() {
  if (!fs.existsSync(DB_FILE)) return [];
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  return JSON.parse(raw || '[]');
}

function saveTasks(tasks) {
  fs.writeFileSync(DB_FILE, JSON.stringify(tasks, null, 2));
}

// GET /tasks
// Returns all tasks. Supports optional status filter.
app.get('/tasks', (req, res) => {
  const tasks = loadTasks();
  const { status } = req.query;

  // BUG FIX: Handle invalid status filter with 400.
  // Unknown status values silently returning [] can hide client mistakes, so we return a clear validation error.
  if (status && !ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `Invalid status. Use one of: ${ALLOWED_STATUSES.join(', ')}`,
    });
  }

  if (status) {
    const filtered = tasks.filter((t) => t.status === status);
    return res.json({ success: true, tasks: filtered });
  }

  return res.json({ success: true, tasks });
});

// POST /tasks
app.post('/tasks', (req, res) => {
  const { title, status } = req.body;
  const tasks = loadTasks();

  // BUG FIX: Validate missing title and return 400.
  // Creating tasks without a title breaks data integrity and should be rejected.
  if (!title || String(title).trim() === '') {
    return res.status(400).json({ success: false, message: 'title is required' });
  }

  const taskStatus = status || 'pending';

  // BUG FIX: Default status to "pending" and validate optional input.
  // The original code wrote undefined status; this ensures predictable task state.
  if (!ALLOWED_STATUSES.includes(taskStatus)) {
    return res.status(400).json({
      success: false,
      message: `Invalid status. Use one of: ${ALLOWED_STATUSES.join(', ')}`,
    });
  }

  const newTask = {
    id: Date.now(),
    title: String(title).trim(),
    status: taskStatus,
  };

  tasks.push(newTask);
  saveTasks(tasks);

  // BUG FIX: Return HTTP 201 for successful creation.
  // POST resource creation should use 201 Created, not the default 200.
  return res.status(201).json({ success: true, task: newTask });
});

// PATCH /tasks/:id
app.patch('/tasks/:id', (req, res) => {
  const tasks = loadTasks();
  const { status } = req.body;
  const id = Number(req.params.id);

  // BUG FIX: Compare IDs with matching number types.
  // req.params.id is a string, so strict compare against numeric IDs failed and always returned not found.
  const task = tasks.find((t) => t.id === id);
  if (!task) {
    return res.status(404).json({ success: false, message: 'Task not found' });
  }

  if (!status || !ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `status is required and must be one of: ${ALLOWED_STATUSES.join(', ')}`,
    });
  }

  task.status = status;
  saveTasks(tasks);
  return res.json({ success: true, task });
});

// DELETE /tasks/:id
app.delete('/tasks/:id', (req, res) => {
  const tasks = loadTasks();
  const id = Number(req.params.id);

  // BUG FIX: Compare IDs using numeric type for correct matching.
  // String-vs-number mismatch caused valid records to be missed.
  const index = tasks.findIndex((t) => t.id === id);

  // BUG FIX: Return 404 when task does not exist.
  // splice(-1, 1) would remove the last item when ID was missing, deleting the wrong task.
  if (index === -1) {
    return res.status(404).json({ success: false, message: 'Task not found' });
  }

  // BUG FIX: Mutate array without replacing it with removed items.
  // Assigning tasks = tasks.splice(...) saved only deleted rows; now we preserve remaining rows.
  tasks.splice(index, 1);
  saveTasks(tasks);
  return res.json({ success: true, message: 'Task deleted' });
});

app.listen(3000, () => {
  console.log('Launchmen Task API running on http://localhost:3000');
});

// ============================================================
// SQL PERFORMANCE REVIEW ANSWERS
// ============================================================
// Q1) Identify the issue:
// This code has an N+1 query problem:
// - It first queries recent posts once.
// - Then it runs one additional query per post to fetch author data.
// With 50 posts that becomes 51 DB round-trips, which increases latency and DB load.
// It also interpolates post.author_id directly into SQL, which is unsafe compared to parameterized SQL.
//
// Q2) How to fix:
// Fetch posts and their authors in one query using a JOIN (and parameterize values where needed):
//
// SELECT p.id, p.author_id, p.title, p.created_at, a.id AS author_id, a.name, a.email
// FROM posts p
// JOIN authors a ON a.id = p.author_id
// ORDER BY p.created_at DESC
// LIMIT 50;
//
// Example in code:
// const postsWithAuthors = await db.query(
//   `SELECT p.id, p.author_id, p.title, p.created_at,
//           a.id AS author_id, a.name, a.email
//    FROM posts p
//    JOIN authors a ON a.id = p.author_id
//    ORDER BY p.created_at DESC
//    LIMIT $1`,
//   [50]
// );
