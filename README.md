# 小体量菜园管理系统（无数据库）

技术栈：**Node.js(Express) + Vue3(Vite)**  
数据存储：**本地 JSON 文件**（`server/data/db.json`），不使用数据库。

## 功能

- 地块：新增 / 删除（删除会级联清理相关作物、任务、收成）
- 作物：新增 / 删除（关联地块）
- 任务：新增 / 完成切换 / 删除（可选关联地块/作物）
- 收成：新增 / 删除（关联作物）
- 总览：统计数量

## 运行方式（Windows PowerShell）

先启动后端：

```bash
cd server
npm run dev
```

再启动前端：

```bash
cd ..\web
npm run dev
```

打开前端：`http://localhost:5173`  
后端地址：`http://localhost:5177`

## 可选：自定义后端地址

在 `web` 目录新增 `.env`：

```bash
VITE_API_BASE=http://localhost:5177
```

## 数据文件

后端启动后会自动创建：

- `server/data/db.json`

