<script setup>
import { computed, onMounted, reactive, ref } from 'vue'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5177'

async function api(path, options) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  })
  if (!res.ok) {
    let payload = null
    try {
      payload = await res.json()
    } catch {
      // ignore
    }
    const msg = payload?.error ? `${payload.error}` : `HTTP ${res.status}`
    throw new Error(msg)
  }
  if (res.status === 204) return null
  return await res.json()
}

const tab = ref('overview')
const loading = ref(false)
const errorMsg = ref('')

const overview = reactive({ plots: 0, crops: 0, tasks: 0, tasksOpen: 0, harvests: 0 })
const plots = ref([])
const crops = ref([])
const tasks = ref([])
const harvests = ref([])

const plotForm = reactive({ name: '', areaM2: 10, location: '' })
const cropForm = reactive({ name: '', plotId: '', variety: '', plantedAt: '', note: '' })
const taskForm = reactive({ title: '', dueDate: '', plotId: '', cropId: '', done: false })
const harvestForm = reactive({ cropId: '', harvestedAt: '', amountKg: 1, note: '' })

const plotOptions = computed(() => plots.value.map((p) => ({ id: p.id, label: `${p.name}（${p.areaM2}㎡）` })))
const cropOptions = computed(() => crops.value.map((c) => ({ id: c.id, label: `${c.name}${c.variety ? ' - ' + c.variety : ''}` })))
const plotNameById = computed(() => new Map(plots.value.map((p) => [p.id, p.name])))
const cropNameById = computed(() => new Map(crops.value.map((c) => [c.id, c.name])))

function today() {
  return new Date().toISOString().slice(0, 10)
}

function resetForms() {
  plotForm.name = ''
  plotForm.areaM2 = 10
  plotForm.location = ''

  cropForm.name = ''
  cropForm.plotId = plotOptions.value[0]?.id || ''
  cropForm.variety = ''
  cropForm.plantedAt = today()
  cropForm.note = ''

  taskForm.title = ''
  taskForm.dueDate = today()
  taskForm.plotId = ''
  taskForm.cropId = ''
  taskForm.done = false

  harvestForm.cropId = cropOptions.value[0]?.id || ''
  harvestForm.harvestedAt = today()
  harvestForm.amountKg = 1
  harvestForm.note = ''
}

async function refreshAll() {
  loading.value = true
  errorMsg.value = ''
  try {
    const [ov, ps, cs, ts, hs] = await Promise.all([
      api('/api/overview'),
      api('/api/plots'),
      api('/api/crops'),
      api('/api/tasks'),
      api('/api/harvests'),
    ])
    Object.assign(overview, ov)
    plots.value = ps
    crops.value = cs
    tasks.value = ts
    harvests.value = hs
    if (!cropForm.plantedAt) cropForm.plantedAt = today()
    if (!taskForm.dueDate) taskForm.dueDate = today()
    if (!harvestForm.harvestedAt) harvestForm.harvestedAt = today()
    if (!cropForm.plotId) cropForm.plotId = plotOptions.value[0]?.id || ''
    if (!harvestForm.cropId) harvestForm.cropId = cropOptions.value[0]?.id || ''
  } catch (e) {
    errorMsg.value = e?.message || String(e)
  } finally {
    loading.value = false
  }
}

async function createPlot() {
  await api('/api/plots', { method: 'POST', body: JSON.stringify(plotForm) })
  await refreshAll()
  plotForm.name = ''
}

async function deletePlot(id) {
  await api(`/api/plots/${id}`, { method: 'DELETE' })
  await refreshAll()
}

async function createCrop() {
  await api('/api/crops', { method: 'POST', body: JSON.stringify(cropForm) })
  await refreshAll()
  cropForm.name = ''
  cropForm.variety = ''
  cropForm.note = ''
}

async function deleteCrop(id) {
  await api(`/api/crops/${id}`, { method: 'DELETE' })
  await refreshAll()
}

async function createTask() {
  const payload = { ...taskForm }
  if (!payload.plotId) delete payload.plotId
  if (!payload.cropId) delete payload.cropId
  await api('/api/tasks', { method: 'POST', body: JSON.stringify(payload) })
  await refreshAll()
  taskForm.title = ''
  taskForm.plotId = ''
  taskForm.cropId = ''
  taskForm.done = false
}

async function toggleTask(task) {
  await api(`/api/tasks/${task.id}`, { method: 'PATCH', body: JSON.stringify({ done: !task.done }) })
  await refreshAll()
}

async function deleteTask(id) {
  await api(`/api/tasks/${id}`, { method: 'DELETE' })
  await refreshAll()
}

async function createHarvest() {
  await api('/api/harvests', { method: 'POST', body: JSON.stringify(harvestForm) })
  await refreshAll()
  harvestForm.amountKg = 1
  harvestForm.note = ''
}

async function deleteHarvest(id) {
  await api(`/api/harvests/${id}`, { method: 'DELETE' })
  await refreshAll()
}

onMounted(async () => {
  resetForms()
  await refreshAll()
})
</script>

<template>
  <div class="app">
    <header class="topbar">
      <div class="brand">
        <div class="logo">菜</div>
        <div>
          <div class="title">小体量菜园管理</div>
          <div class="sub">Node.js + Vue｜本地 JSON 存储（无数据库）</div>
        </div>
      </div>

      <nav class="tabs">
        <button class="tab" :class="{ active: tab === 'overview' }" @click="tab = 'overview'">总览</button>
        <button class="tab" :class="{ active: tab === 'plots' }" @click="tab = 'plots'">地块</button>
        <button class="tab" :class="{ active: tab === 'crops' }" @click="tab = 'crops'">作物</button>
        <button class="tab" :class="{ active: tab === 'tasks' }" @click="tab = 'tasks'">任务</button>
        <button class="tab" :class="{ active: tab === 'harvests' }" @click="tab = 'harvests'">收成</button>
      </nav>

      <div class="actions">
        <div class="pill" title="后端地址">{{ API_BASE }}</div>
        <button class="btn" :disabled="loading" @click="refreshAll">刷新</button>
      </div>
    </header>

    <main class="main">
      <div v-if="errorMsg" class="alert">
        <div class="alert-title">请求失败</div>
        <div class="alert-body">{{ errorMsg }}</div>
      </div>

      <section v-if="tab === 'overview'" class="grid">
        <div class="card">
          <div class="card-title">统计</div>
          <div class="stats">
            <div class="stat"><div class="k">地块</div><div class="v">{{ overview.plots }}</div></div>
            <div class="stat"><div class="k">作物</div><div class="v">{{ overview.crops }}</div></div>
            <div class="stat"><div class="k">任务</div><div class="v">{{ overview.tasks }}</div></div>
            <div class="stat"><div class="k">未完成</div><div class="v">{{ overview.tasksOpen }}</div></div>
            <div class="stat"><div class="k">收成</div><div class="v">{{ overview.harvests }}</div></div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">快速提示</div>
          <ul class="tips">
            <li>先建地块，再添加作物；任务和收成可以关联作物/地块。</li>
            <li>删除地块会级联删除该地块下作物，以及相关任务/收成。</li>
            <li>数据保存在 <code>server/data/db.json</code>，可直接备份。</li>
          </ul>
        </div>
      </section>

      <section v-else-if="tab === 'plots'" class="split">
        <div class="card">
          <div class="card-title">新增地块</div>
          <form class="form" @submit.prevent="createPlot">
            <label>名称<input v-model="plotForm.name" placeholder="例如：东边1号" required /></label>
            <label>面积（㎡）<input v-model.number="plotForm.areaM2" type="number" min="0.1" step="0.1" required /></label>
            <label>位置<input v-model="plotForm.location" placeholder="可选" /></label>
            <button class="btn primary" :disabled="loading">保存</button>
          </form>
        </div>

        <div class="card">
          <div class="card-title">地块列表（{{ plots.length }}）</div>
          <div class="list">
            <div v-for="p in plots" :key="p.id" class="row">
              <div class="row-main">
                <div class="row-title">{{ p.name }}</div>
                <div class="row-sub">{{ p.areaM2 }}㎡ · {{ p.location || '—' }}</div>
              </div>
              <button class="btn danger" :disabled="loading" @click="deletePlot(p.id)">删除</button>
            </div>
            <div v-if="plots.length === 0" class="empty">暂无地块</div>
          </div>
        </div>
      </section>

      <section v-else-if="tab === 'crops'" class="split">
        <div class="card">
          <div class="card-title">新增作物</div>
          <form class="form" @submit.prevent="createCrop">
            <label>名称<input v-model="cropForm.name" placeholder="例如：番茄" required /></label>
            <label>地块
              <select v-model="cropForm.plotId" required>
                <option v-for="p in plotOptions" :key="p.id" :value="p.id">{{ p.label }}</option>
              </select>
            </label>
            <label>品种<input v-model="cropForm.variety" placeholder="可选" /></label>
            <label>种植日期<input v-model="cropForm.plantedAt" type="date" required /></label>
            <label>备注<input v-model="cropForm.note" placeholder="可选" /></label>
            <button class="btn primary" :disabled="loading || plots.length === 0">保存</button>
            <div v-if="plots.length === 0" class="hint">先去“地块”创建至少 1 个地块。</div>
          </form>
        </div>

        <div class="card">
          <div class="card-title">作物列表（{{ crops.length }}）</div>
          <div class="list">
            <div v-for="c in crops" :key="c.id" class="row">
              <div class="row-main">
                <div class="row-title">
                  {{ c.name }} <span v-if="c.variety" class="tag">{{ c.variety }}</span>
                </div>
                <div class="row-sub">
                  地块：{{ plotNameById.get(c.plotId) || c.plotId }} · 种植：{{ c.plantedAt }}
                </div>
              </div>
              <button class="btn danger" :disabled="loading" @click="deleteCrop(c.id)">删除</button>
            </div>
            <div v-if="crops.length === 0" class="empty">暂无作物</div>
          </div>
        </div>
      </section>

      <section v-else-if="tab === 'tasks'" class="split">
        <div class="card">
          <div class="card-title">新增任务</div>
          <form class="form" @submit.prevent="createTask">
            <label>标题<input v-model="taskForm.title" placeholder="例如：浇水、除草、施肥" required /></label>
            <label>截止日期<input v-model="taskForm.dueDate" type="date" required /></label>
            <label>关联地块（可选）
              <select v-model="taskForm.plotId">
                <option value="">不关联</option>
                <option v-for="p in plotOptions" :key="p.id" :value="p.id">{{ p.label }}</option>
              </select>
            </label>
            <label>关联作物（可选）
              <select v-model="taskForm.cropId">
                <option value="">不关联</option>
                <option v-for="c in cropOptions" :key="c.id" :value="c.id">{{ c.label }}</option>
              </select>
            </label>
            <button class="btn primary" :disabled="loading">保存</button>
          </form>
        </div>

        <div class="card">
          <div class="card-title">任务列表（{{ tasks.length }}）</div>
          <div class="list">
            <div v-for="t in tasks" :key="t.id" class="row">
              <div class="row-main">
                <div class="row-title">
                  <span class="check" :class="{ done: t.done }" @click="toggleTask(t)" role="button" tabindex="0">
                    {{ t.done ? '已完成' : '待办' }}
                  </span>
                  {{ t.title }}
                </div>
                <div class="row-sub">
                  截止：{{ t.dueDate }}
                  <span v-if="t.plotId"> · 地块：{{ plotNameById.get(t.plotId) || t.plotId }}</span>
                  <span v-if="t.cropId"> · 作物：{{ cropNameById.get(t.cropId) || t.cropId }}</span>
                </div>
              </div>
              <div class="row-actions">
                <button class="btn" :disabled="loading" @click="toggleTask(t)">{{ t.done ? '标为未完成' : '完成' }}</button>
                <button class="btn danger" :disabled="loading" @click="deleteTask(t.id)">删除</button>
              </div>
            </div>
            <div v-if="tasks.length === 0" class="empty">暂无任务</div>
          </div>
        </div>
      </section>

      <section v-else class="split">
        <div class="card">
          <div class="card-title">新增收成</div>
          <form class="form" @submit.prevent="createHarvest">
            <label>作物
              <select v-model="harvestForm.cropId" required>
                <option v-for="c in cropOptions" :key="c.id" :value="c.id">{{ c.label }}</option>
              </select>
            </label>
            <label>收获日期<input v-model="harvestForm.harvestedAt" type="date" required /></label>
            <label>重量（kg）<input v-model.number="harvestForm.amountKg" type="number" min="0.01" step="0.01" required /></label>
            <label>备注<input v-model="harvestForm.note" placeholder="可选" /></label>
            <button class="btn primary" :disabled="loading || crops.length === 0">保存</button>
            <div v-if="crops.length === 0" class="hint">先去“作物”创建至少 1 个作物。</div>
          </form>
        </div>

        <div class="card">
          <div class="card-title">收成记录（{{ harvests.length }}）</div>
          <div class="list">
            <div v-for="h in harvests" :key="h.id" class="row">
              <div class="row-main">
                <div class="row-title">{{ cropNameById.get(h.cropId) || h.cropId }} · {{ h.amountKg }} kg</div>
                <div class="row-sub">日期：{{ h.harvestedAt }} · {{ h.note || '—' }}</div>
              </div>
              <button class="btn danger" :disabled="loading" @click="deleteHarvest(h.id)">删除</button>
            </div>
            <div v-if="harvests.length === 0" class="empty">暂无收成</div>
          </div>
        </div>
      </section>
    </main>

    <footer class="footer">
      <span>数据文件：<code>server/data/db.json</code></span>
      <span>提示：先启动后端，再启动前端。</span>
    </footer>
  </div>
</template>
