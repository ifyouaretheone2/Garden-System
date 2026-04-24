const express = require("express");
const cors = require("cors");
const { nanoid } = require("nanoid");
const { readDb, writeDb } = require("./storage");
const { PlotSchema, CropSchema, TaskSchema, HarvestSchema } = require("./validators");

const app = express();
app.use(cors());
app.use(express.json({ limit: "200kb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));

function badRequest(res, message, details) {
  return res.status(400).json({ error: message, details });
}

function notFound(res, message = "Not found") {
  return res.status(404).json({ error: message });
}

app.get("/api/overview", async (_req, res) => {
  const db = await readDb();
  res.json({
    plots: db.plots.length,
    crops: db.crops.length,
    tasks: db.tasks.length,
    tasksOpen: db.tasks.filter((t) => !t.done).length,
    harvests: db.harvests.length,
  });
});

// Plots
app.get("/api/plots", async (_req, res) => {
  const db = await readDb();
  res.json(db.plots);
});

app.post("/api/plots", async (req, res) => {
  const parsed = PlotSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid plot", parsed.error.flatten());

  const db = await readDb();
  const now = new Date().toISOString();
  const item = { id: nanoid(), ...parsed.data, createdAt: now, updatedAt: now };
  db.plots.unshift(item);
  await writeDb(db);
  res.status(201).json(item);
});

app.put("/api/plots/:id", async (req, res) => {
  const parsed = PlotSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid plot", parsed.error.flatten());

  const db = await readDb();
  const idx = db.plots.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return notFound(res, "Plot not found");

  const updated = { ...db.plots[idx], ...parsed.data, updatedAt: new Date().toISOString() };
  db.plots[idx] = updated;
  await writeDb(db);
  res.json(updated);
});

app.delete("/api/plots/:id", async (req, res) => {
  const db = await readDb();
  const id = req.params.id;

  const exists = db.plots.some((p) => p.id === id);
  if (!exists) return notFound(res, "Plot not found");

  // Cascade delete related crops/tasks/harvests to keep data consistent
  const cropIds = new Set(db.crops.filter((c) => c.plotId === id).map((c) => c.id));
  db.plots = db.plots.filter((p) => p.id !== id);
  db.crops = db.crops.filter((c) => c.plotId !== id);
  db.tasks = db.tasks.filter((t) => t.plotId !== id && (!t.cropId || !cropIds.has(t.cropId)));
  db.harvests = db.harvests.filter((h) => !cropIds.has(h.cropId));

  await writeDb(db);
  res.status(204).end();
});

// Crops
app.get("/api/crops", async (_req, res) => {
  const db = await readDb();
  res.json(db.crops);
});

app.post("/api/crops", async (req, res) => {
  const parsed = CropSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid crop", parsed.error.flatten());

  const db = await readDb();
  if (!db.plots.some((p) => p.id === parsed.data.plotId)) return badRequest(res, "plotId not exists");

  const now = new Date().toISOString();
  const item = { id: nanoid(), ...parsed.data, createdAt: now, updatedAt: now };
  db.crops.unshift(item);
  await writeDb(db);
  res.status(201).json(item);
});

app.put("/api/crops/:id", async (req, res) => {
  const parsed = CropSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid crop", parsed.error.flatten());

  const db = await readDb();
  if (!db.plots.some((p) => p.id === parsed.data.plotId)) return badRequest(res, "plotId not exists");

  const idx = db.crops.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return notFound(res, "Crop not found");

  const updated = { ...db.crops[idx], ...parsed.data, updatedAt: new Date().toISOString() };
  db.crops[idx] = updated;
  await writeDb(db);
  res.json(updated);
});

app.delete("/api/crops/:id", async (req, res) => {
  const db = await readDb();
  const id = req.params.id;
  const exists = db.crops.some((c) => c.id === id);
  if (!exists) return notFound(res, "Crop not found");

  db.crops = db.crops.filter((c) => c.id !== id);
  db.tasks = db.tasks.filter((t) => t.cropId !== id);
  db.harvests = db.harvests.filter((h) => h.cropId !== id);
  await writeDb(db);
  res.status(204).end();
});

// Tasks
app.get("/api/tasks", async (_req, res) => {
  const db = await readDb();
  res.json(db.tasks);
});

app.post("/api/tasks", async (req, res) => {
  const parsed = TaskSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid task", parsed.error.flatten());

  const db = await readDb();
  if (parsed.data.plotId && !db.plots.some((p) => p.id === parsed.data.plotId)) {
    return badRequest(res, "plotId not exists");
  }
  if (parsed.data.cropId && !db.crops.some((c) => c.id === parsed.data.cropId)) {
    return badRequest(res, "cropId not exists");
  }

  const now = new Date().toISOString();
  const item = { id: nanoid(), ...parsed.data, createdAt: now, updatedAt: now };
  db.tasks.unshift(item);
  await writeDb(db);
  res.status(201).json(item);
});

app.patch("/api/tasks/:id", async (req, res) => {
  const body = req.body ?? {};
  const allowed = ["title", "dueDate", "plotId", "cropId", "done"];
  const unknown = Object.keys(body).filter((k) => !allowed.includes(k));
  if (unknown.length) return badRequest(res, "Unknown fields", unknown);

  const db = await readDb();
  const idx = db.tasks.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return notFound(res, "Task not found");

  const next = { ...db.tasks[idx], ...body, updatedAt: new Date().toISOString() };
  const parsed = TaskSchema.safeParse(next);
  if (!parsed.success) return badRequest(res, "Invalid task", parsed.error.flatten());

  if (parsed.data.plotId && !db.plots.some((p) => p.id === parsed.data.plotId)) {
    return badRequest(res, "plotId not exists");
  }
  if (parsed.data.cropId && !db.crops.some((c) => c.id === parsed.data.cropId)) {
    return badRequest(res, "cropId not exists");
  }

  db.tasks[idx] = next;
  await writeDb(db);
  res.json(next);
});

app.delete("/api/tasks/:id", async (req, res) => {
  const db = await readDb();
  const id = req.params.id;
  const exists = db.tasks.some((t) => t.id === id);
  if (!exists) return notFound(res, "Task not found");
  db.tasks = db.tasks.filter((t) => t.id !== id);
  await writeDb(db);
  res.status(204).end();
});

// Harvests
app.get("/api/harvests", async (_req, res) => {
  const db = await readDb();
  res.json(db.harvests);
});

app.post("/api/harvests", async (req, res) => {
  const parsed = HarvestSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid harvest", parsed.error.flatten());

  const db = await readDb();
  if (!db.crops.some((c) => c.id === parsed.data.cropId)) return badRequest(res, "cropId not exists");

  const now = new Date().toISOString();
  const item = { id: nanoid(), ...parsed.data, createdAt: now, updatedAt: now };
  db.harvests.unshift(item);
  await writeDb(db);
  res.status(201).json(item);
});

app.put("/api/harvests/:id", async (req, res) => {
  const parsed = HarvestSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, "Invalid harvest", parsed.error.flatten());

  const db = await readDb();
  if (!db.crops.some((c) => c.id === parsed.data.cropId)) return badRequest(res, "cropId not exists");

  const idx = db.harvests.findIndex((h) => h.id === req.params.id);
  if (idx === -1) return notFound(res, "Harvest not found");

  const updated = { ...db.harvests[idx], ...parsed.data, updatedAt: new Date().toISOString() };
  db.harvests[idx] = updated;
  await writeDb(db);
  res.json(updated);
});

app.delete("/api/harvests/:id", async (req, res) => {
  const db = await readDb();
  const id = req.params.id;
  const exists = db.harvests.some((h) => h.id === id);
  if (!exists) return notFound(res, "Harvest not found");
  db.harvests = db.harvests.filter((h) => h.id !== id);
  await writeDb(db);
  res.status(204).end();
});

const port = Number(process.env.PORT || 5177);
app.listen(port, () => {
  console.log(`[server] http://localhost:${port}`);
});

