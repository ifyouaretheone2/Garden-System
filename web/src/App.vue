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

const editMode = ref(null)
const editingItem = ref(null)

const plotForm = reactive({ name: '', areaM2: 10, location: '' })
const cropForm = reactive({ name: '', plotId: '', variety: '', plantedAt: '', note: '' })
const taskForm = reactive({ title: '', dueDate: '', plotId: '', cropId: '', done: false })
const harvestForm = reactive({ cropId: '', harvestedAt: '', amountKg: 1, note: '' })

const cropFilterPlotId = ref('')
const taskFilterStatus = ref('all')
const searchKeyword = ref('')

const harvestSortBy = ref('harvestedAt')
const harvestSortOrder = ref('desc')

const plotOptions = computed(() => plots.value.map((p) => ({ id: p.id, label: `${p.name}（${p.areaM2}㎡）` })))
const cropOptions = computed(() => crops.value.map((c) => ({ id: c.id, label: `${c.name}${c.variety ? ' - ' + c.variety : ''}` })))
const plotNameById = computed(() => new Map(plots.value.map((p) => [p.id, p.name])))
const cropNameById = computed(() => new Map(crops.value.map((c) => [c.id, c.name])))

function today() {
  return new Date().toISOString().slice(0, 10)
}

function startOfWeek() {
  const now = new Date()
  const day = now.getDay()
  const diff = now.getDate() - day + (day === 0 ? -6 : 1)
  const monday = new Date(now.setDate(diff))
  return monday.toISOString().slice(0, 10)
}

function startOfMonth() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
}

function isOverdue(dueDate) {
  if (!dueDate) return false
  return dueDate < today()
}

function resetForms() {
  editMode.value = null
  editingItem.value = null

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

function startEdit(type, item) {
  editMode.value = type
  editingItem.value = { ...item }

  if (type === 'plot') {
    plotForm.name = item.name
    plotForm.areaM2 = item.areaM2
    plotForm.location = item.location || ''
  } else if (type === 'crop') {
    cropForm.name = item.name
    cropForm.plotId = item.plotId
    cropForm.variety = item.variety || ''
    cropForm.plantedAt = item.plantedAt
    cropForm.note = item.note || ''
  } else if (type === 'task') {
    taskForm.title = item.title
    taskForm.dueDate = item.dueDate
    taskForm.plotId = item.plotId || ''
    taskForm.cropId = item.cropId || ''
    taskForm.done = item.done
  } else if (type === 'harvest') {
    harvestForm.cropId = item.cropId
    harvestForm.harvestedAt = item.harvestedAt
    harvestForm.amountKg = item.amountKg
    harvestForm.note = item.note || ''
  }
}

function cancelEdit() {
  resetForms()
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
  plotForm.areaM2 = 10
  plotForm.location = ''
}

async function updatePlot() {
  await api(`/api/plots/${editingItem.value.id}`, { method: 'PUT', body: JSON.stringify(plotForm) })
  await refreshAll()
  cancelEdit()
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

async function updateCrop() {
  await api(`/api/crops/${editingItem.value.id}`, { method: 'PUT', body: JSON.stringify(cropForm) })
  await refreshAll()
  cancelEdit()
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

async function updateTask() {
  const payload = { ...taskForm }
  payload.plotId = payload.plotId === '' ? null : payload.plotId
  payload.cropId = payload.cropId === '' ? null : payload.cropId
  await api(`/api/tasks/${editingItem.value.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
  await refreshAll()
  cancelEdit()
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

async function updateHarvest() {
  await api(`/api/harvests/${editingItem.value.id}`, { method: 'PUT', body: JSON.stringify(harvestForm) })
  await refreshAll()
  cancelEdit()
}

async function deleteHarvest(id) {
  await api(`/api/harvests/${id}`, { method: 'DELETE' })
  await refreshAll()
}

const filteredCrops = computed(() => {
  let result = crops.value
  if (cropFilterPlotId.value) {
    result = result.filter((c) => c.plotId === cropFilterPlotId.value)
  }
  if (searchKeyword.value) {
    const kw = searchKeyword.value.toLowerCase()
    result = result.filter((c) =>
      c.name.toLowerCase().includes(kw) ||
      (c.variety && c.variety.toLowerCase().includes(kw)) ||
      (c.note && c.note.toLowerCase().includes(kw))
    )
  }
  return result
})

const filteredTasks = computed(() => {
  let result = tasks.value
  if (taskFilterStatus.value === 'open') {
    result = result.filter((t) => !t.done)
  } else if (taskFilterStatus.value === 'overdue') {
    result = result.filter((t) => !t.done && isOverdue(t.dueDate))
  } else if (taskFilterStatus.value === 'done') {
    result = result.filter((t) => t.done)
  }
  if (searchKeyword.value) {
    const kw = searchKeyword.value.toLowerCase()
    result = result.filter((t) => t.title.toLowerCase().includes(kw))
  }
  return result
})

const filteredHarvests = computed(() => {
  let result = [...harvests.value]
  if (searchKeyword.value) {
    const kw = searchKeyword.value.toLowerCase()
    result = result.filter((h) => {
      const cropName = cropNameById.value.get(h.cropId) || ''
      return cropName.toLowerCase().includes(kw) || (h.note && h.note.toLowerCase().includes(kw))
    })
  }
  result.sort((a, b) => {
    let aVal, bVal
    if (harvestSortBy.value === 'harvestedAt') {
      aVal = a.harvestedAt
      bVal = b.harvestedAt
    } else if (harvestSortBy.value === 'amountKg') {
      aVal = a.amountKg
      bVal = b.amountKg
    }
    if (harvestSortOrder.value === 'asc') {
      return aVal > bVal ? 1 : -1
    }
    return aVal < bVal ? 1 : -1
  })
  return result
})

const harvestStatsThisWeek = computed(() => {
  const weekStart = startOfWeek()
  const weekHarvests = harvests.value.filter((h) => h.harvestedAt >= weekStart)
  const byCrop = new Map()
  const byPlot = new Map()
  weekHarvests.forEach((h) => {
    const cropName = cropNameById.value.get(h.cropId) || h.cropId
    const crop = crops.value.find((c) => c.id === h.cropId)
    const plotName = crop ? (plotNameById.value.get(crop.plotId) || crop.plotId) : '—'

    if (!byCrop.has(cropName)) byCrop.set(cropName, 0)
    byCrop.set(cropName, byCrop.get(cropName) + h.amountKg)

    if (!byPlot.has(plotName)) byPlot.set(plotName, 0)
    byPlot.set(plotName, byPlot.get(plotName) + h.amountKg)
  })
  return {
    total: weekHarvests.reduce((sum, h) => sum + h.amountKg, 0),
    byCrop: Array.from(byCrop.entries()).map(([name, amount]) => ({ name, amount })),
    byPlot: Array.from(byPlot.entries()).map(([name, amount]) => ({ name, amount })),
  }
})

const harvestStatsThisMonth = computed(() => {
  const monthStart = startOfMonth()
  const monthHarvests = harvests.value.filter((h) => h.harvestedAt >= monthStart)
  const byCrop = new Map()
  const byPlot = new Map()
  monthHarvests.forEach((h) => {
    const cropName = cropNameById.value.get(h.cropId) || h.cropId
    const crop = crops.value.find((c) => c.id === h.cropId)
    const plotName = crop ? (plotNameById.value.get(crop.plotId) || crop.plotId) : '—'

    if (!byCrop.has(cropName)) byCrop.set(cropName, 0)
    byCrop.set(cropName, byCrop.get(cropName) + h.amountKg)

    if (!byPlot.has(plotName)) byPlot.set(plotName, 0)
    byPlot.set(plotName, byPlot.get(plotName) + h.amountKg)
  })
  return {
    total: monthHarvests.reduce((sum, h) => sum + h.amountKg, 0),
    byCrop: Array.from(byCrop.entries()).map(([name, amount]) => ({ name, amount })),
    byPlot: Array.from(byPlot.entries()).map(([name, amount]) => ({ name, amount })),
  }
})

function toggleHarvestSort() {
  if (harvestSortBy.value === 'harvestedAt') {
    harvestSortBy.value = 'amountKg'
    harvestSortOrder.value = 'desc'
  } else {
    harvestSortBy.value = 'harvestedAt'
    harvestSortOrder.value = harvestSortOrder.value === 'asc' ? 'desc' : 'asc'
  }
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
        <button class="tab" :class="{ active: tab === 'overview' }" @click="tab = 'overview'; resetForms()">总览</button>
        <button class="tab" :class="{ active: tab === 'plots' }" @click="tab = 'plots'; resetForms()">地块</button>
        <button class="tab" :class="{ active: tab === 'crops' }" @click="tab = 'crops'; resetForms()">作物</button>
        <button class="tab" :class="{ active: tab === 'tasks' }" @click="tab = 'tasks'; resetForms()">任务</button>
        <button class="tab" :class="{ active: tab === 'harvests' }" @click="tab = 'harvests'; resetForms()">收成</button>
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
            <li>点击列表项的「编辑」按钮可修改记录，点击「详情」查看完整信息。</li>
            <li>数据保存在 <code>server/data/db.json</code>，可直接备份。</li>
          </ul>
        </div>

        <div class="card">
          <div class="card-title">本周收成汇总</div>
          <div class="harvest-summary">
            <div class="summary-total">总计：<span class="highlight">{{ harvestStatsThisWeek.total.toFixed(2) }} kg</span></div>
            <div v-if="harvestStatsThisWeek.byCrop.length > 0" class="summary-section">
              <div class="summary-label">按作物：</div>
              <div class="summary-items">
                <span v-for="item in harvestStatsThisWeek.byCrop" :key="item.name" class="summary-item">
                  {{ item.name }}: <strong>{{ item.amount.toFixed(2) }} kg</strong>
                </span>
              </div>
            </div>
            <div v-if="harvestStatsThisWeek.byPlot.length > 0" class="summary-section">
              <div class="summary-label">按地块：</div>
              <div class="summary-items">
                <span v-for="item in harvestStatsThisWeek.byPlot" :key="item.name" class="summary-item">
                  {{ item.name }}: <strong>{{ item.amount.toFixed(2) }} kg</strong>
                </span>
              </div>
            </div>
            <div v-if="harvestStatsThisWeek.byCrop.length === 0" class="empty">本周暂无收成记录</div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">本月收成汇总</div>
          <div class="harvest-summary">
            <div class="summary-total">总计：<span class="highlight">{{ harvestStatsThisMonth.total.toFixed(2) }} kg</span></div>
            <div v-if="harvestStatsThisMonth.byCrop.length > 0" class="summary-section">
              <div class="summary-label">按作物：</div>
              <div class="summary-items">
                <span v-for="item in harvestStatsThisMonth.byCrop" :key="item.name" class="summary-item">
                  {{ item.name }}: <strong>{{ item.amount.toFixed(2) }} kg</strong>
                </span>
              </div>
            </div>
            <div v-if="harvestStatsThisMonth.byPlot.length > 0" class="summary-section">
              <div class="summary-label">按地块：</div>
              <div class="summary-items">
                <span v-for="item in harvestStatsThisMonth.byPlot" :key="item.name" class="summary-item">
                  {{ item.name }}: <strong>{{ item.amount.toFixed(2) }} kg</strong>
                </span>
              </div>
            </div>
            <div v-if="harvestStatsThisMonth.byCrop.length === 0" class="empty">本月暂无收成记录</div>
          </div>
        </div>
      </section>

      <section v-else-if="tab === 'plots'" class="split">
        <div class="card">
          <div class="card-title">{{ editMode === 'plot' ? '编辑地块' : '新增地块' }}</div>
          <form class="form" @submit.prevent="editMode === 'plot' ? updatePlot() : createPlot()">
            <label>名称<input v-model="plotForm.name" placeholder="例如：东边1号" required /></label>
            <label>面积（㎡）<input v-model.number="plotForm.areaM2" type="number" min="0.1" step="0.1" required /></label>
            <label>位置<input v-model="plotForm.location" placeholder="可选" /></label>
            <div class="form-actions">
              <button v-if="editMode === 'plot'" type="button" class="btn" @click="cancelEdit">取消</button>
              <button class="btn primary" :disabled="loading">{{ editMode === 'plot' ? '更新' : '保存' }}</button>
            </div>
          </form>
        </div>

        <div class="card">
          <div class="card-title">地块列表（{{ plots.length }}）</div>
          <div class="list">
            <div v-for="p in plots" :key="p.id" class="row">
              <div class="row-main" @click="startEdit('plot', p)" role="button" tabindex="0">
                <div class="row-title">{{ p.name }}</div>
                <div class="row-sub">{{ p.areaM2 }}㎡ · {{ p.location || '—' }}</div>
              </div>
              <div class="row-actions">
                <button class="btn" :disabled="loading" @click.stop="startEdit('plot', p)">编辑</button>
                <button class="btn danger" :disabled="loading" @click.stop="deletePlot(p.id)">删除</button>
              </div>
            </div>
            <div v-if="plots.length === 0" class="empty">暂无地块</div>
          </div>
        </div>
      </section>

      <section v-else-if="tab === 'crops'" class="split">
        <div class="card">
          <div class="card-title">{{ editMode === 'crop' ? '编辑作物' : '新增作物' }}</div>
          <form class="form" @submit.prevent="editMode === 'crop' ? updateCrop() : createCrop()">
            <label>名称<input v-model="cropForm.name" placeholder="例如：番茄" required /></label>
            <label>地块
              <select v-model="cropForm.plotId" required>
                <option v-for="p in plotOptions" :key="p.id" :value="p.id">{{ p.label }}</option>
              </select>
            </label>
            <label>品种<input v-model="cropForm.variety" placeholder="可选" /></label>
            <label>种植日期<input v-model="cropForm.plantedAt" type="date" required /></label>
            <label>备注<input v-model="cropForm.note" placeholder="可选" /></label>
            <div class="form-actions">
              <button v-if="editMode === 'crop'" type="button" class="btn" @click="cancelEdit">取消</button>
              <button class="btn primary" :disabled="loading || plots.length === 0">{{ editMode === 'crop' ? '更新' : '保存' }}</button>
            </div>
            <div v-if="plots.length === 0" class="hint">先去“地块”创建至少 1 个地块。</div>
          </form>
        </div>

        <div class="card">
          <div class="card-title">作物列表（{{ filteredCrops.length }}）</div>
          <div class="filters">
            <div class="filter-group">
              <span class="filter-label">按地块：</span>
              <select v-model="cropFilterPlotId" class="filter-select">
                <option value="">全部</option>
                <option v-for="p in plotOptions" :key="p.id" :value="p.id">{{ p.label }}</option>
              </select>
            </div>
            <div class="filter-group">
              <span class="filter-label">搜索：</span>
              <input v-model="searchKeyword" placeholder="名称/品种/备注" class="filter-input" />
            </div>
          </div>
          <div class="list">
            <div v-for="c in filteredCrops" :key="c.id" class="row">
              <div class="row-main" @click="startEdit('crop', c)" role="button" tabindex="0">
                <div class="row-title">
                  {{ c.name }} <span v-if="c.variety" class="tag">{{ c.variety }}</span>
                </div>
                <div class="row-sub">
                  地块：{{ plotNameById.get(c.plotId) || c.plotId }} · 种植：{{ c.plantedAt }}
                  <span v-if="c.note"> · {{ c.note }}</span>
                </div>
              </div>
              <div class="row-actions">
                <button class="btn" :disabled="loading" @click.stop="startEdit('crop', c)">编辑</button>
                <button class="btn danger" :disabled="loading" @click.stop="deleteCrop(c.id)">删除</button>
              </div>
            </div>
            <div v-if="filteredCrops.length === 0" class="empty">暂无作物</div>
          </div>
        </div>
      </section>

      <section v-else-if="tab === 'tasks'" class="split">
        <div class="card">
          <div class="card-title">{{ editMode === 'task' ? '编辑任务' : '新增任务' }}</div>
          <form class="form" @submit.prevent="editMode === 'task' ? updateTask() : createTask()">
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
            <label v-if="editMode === 'task'">
              状态
              <select v-model="taskForm.done">
                <option :value="false">待办</option>
                <option :value="true">已完成</option>
              </select>
            </label>
            <div class="form-actions">
              <button v-if="editMode === 'task'" type="button" class="btn" @click="cancelEdit">取消</button>
              <button class="btn primary" :disabled="loading">{{ editMode === 'task' ? '更新' : '保存' }}</button>
            </div>
          </form>
        </div>

        <div class="card">
          <div class="card-title">任务列表（{{ filteredTasks.length }}）</div>
          <div class="filters">
            <div class="filter-group">
              <span class="filter-label">状态：</span>
              <select v-model="taskFilterStatus" class="filter-select">
                <option value="all">全部</option>
                <option value="open">未完成</option>
                <option value="overdue">已逾期</option>
                <option value="done">已完成</option>
              </select>
            </div>
            <div class="filter-group">
              <span class="filter-label">搜索：</span>
              <input v-model="searchKeyword" placeholder="任务标题" class="filter-input" />
            </div>
          </div>
          <div class="list">
            <div v-for="t in filteredTasks" :key="t.id" class="row" :class="{ overdue: !t.done && isOverdue(t.dueDate) }">
              <div class="row-main" @click="startEdit('task', t)" role="button" tabindex="0">
                <div class="row-title">
                  <span class="check" :class="{ done: t.done }" @click.stop="toggleTask(t)" role="button" tabindex="0">
                    {{ t.done ? '已完成' : '待办' }}
                  </span>
                  {{ t.title }}
                  <span v-if="!t.done && isOverdue(t.dueDate)" class="tag danger">逾期</span>
                </div>
                <div class="row-sub">
                  截止：{{ t.dueDate }}
                  <span v-if="t.plotId"> · 地块：{{ plotNameById.get(t.plotId) || t.plotId }}</span>
                  <span v-if="t.cropId"> · 作物：{{ cropNameById.get(t.cropId) || t.cropId }}</span>
                </div>
              </div>
              <div class="row-actions">
                <button class="btn" :disabled="loading" @click.stop="startEdit('task', t)">编辑</button>
                <button class="btn danger" :disabled="loading" @click.stop="deleteTask(t.id)">删除</button>
              </div>
            </div>
            <div v-if="filteredTasks.length === 0" class="empty">暂无任务</div>
          </div>
        </div>
      </section>

      <section v-else class="split">
        <div class="card">
          <div class="card-title">{{ editMode === 'harvest' ? '编辑收成' : '新增收成' }}</div>
          <form class="form" @submit.prevent="editMode === 'harvest' ? updateHarvest() : createHarvest()">
            <label>作物
              <select v-model="harvestForm.cropId" required>
                <option v-for="c in cropOptions" :key="c.id" :value="c.id">{{ c.label }}</option>
              </select>
            </label>
            <label>收获日期<input v-model="harvestForm.harvestedAt" type="date" required /></label>
            <label>重量（kg）<input v-model.number="harvestForm.amountKg" type="number" min="0.01" step="0.01" required /></label>
            <label>备注<input v-model="harvestForm.note" placeholder="可选" /></label>
            <div class="form-actions">
              <button v-if="editMode === 'harvest'" type="button" class="btn" @click="cancelEdit">取消</button>
              <button class="btn primary" :disabled="loading || crops.length === 0">{{ editMode === 'harvest' ? '更新' : '保存' }}</button>
            </div>
            <div v-if="crops.length === 0" class="hint">先去“作物”创建至少 1 个作物。</div>
          </form>
        </div>

        <div class="card">
          <div class="card-title">收成记录（{{ filteredHarvests.length }}）</div>
          <div class="filters">
            <div class="filter-group">
              <span class="filter-label">搜索：</span>
              <input v-model="searchKeyword" placeholder="作物名称/备注" class="filter-input" />
            </div>
            <div class="filter-group">
              <button class="btn" @click="toggleHarvestSort">
                排序：{{ harvestSortBy === 'harvestedAt' ? '日期' : '重量' }}
                <span class="sort-arrow">{{ harvestSortOrder === 'asc' ? '↑' : '↓' }}</span>
              </button>
            </div>
          </div>
          <div class="list">
            <div v-for="h in filteredHarvests" :key="h.id" class="row">
              <div class="row-main" @click="startEdit('harvest', h)" role="button" tabindex="0">
                <div class="row-title">{{ cropNameById.get(h.cropId) || h.cropId }} · <span class="highlight">{{ h.amountKg }} kg</span></div>
                <div class="row-sub">日期：{{ h.harvestedAt }} · {{ h.note || '—' }}</div>
              </div>
              <div class="row-actions">
                <button class="btn" :disabled="loading" @click.stop="startEdit('harvest', h)">编辑</button>
                <button class="btn danger" :disabled="loading" @click.stop="deleteHarvest(h.id)">删除</button>
              </div>
            </div>
            <div v-if="filteredHarvests.length === 0" class="empty">暂无收成</div>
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
