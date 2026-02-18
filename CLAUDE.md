# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

这是一个交易复盘卡片管理应用 (Trading Card)，用于记录和整理交易笔记。用户可以在虚拟桌面上创建、编辑和管理交易卡片，支持 Long/Short/复盘/想法 四种类型。

## Commands

```bash
# 运行开发服务器
go run main.go

# 构建生产版本
go build -o server.exe

# 安装依赖
go mod tidy
```

## Architecture

```
├── main.go           # 服务器入口，chi 路由配置，中间件设置
├── config/config.go  # 配置管理（端口、路径、数据库）
├── db/db.go          # SQLite 数据库初始化和表结构
├── models/models.go  # 数据模型 (Card, Pile, Image)
├── handlers/         # API 处理器
│   ├── cards.go      # 卡片 CRUD
│   ├── piles.go     # 牌堆管理
│   ├── images.go    # 图片上传
│   ├── sync.go      # 数据同步
│   └── import_export.go
├── index.html        # 前端页面
├── index.js         # 前端逻辑
└── style.css        # 样式
```

## API Routes

所有 API 挂载在 `/api/v1` 下：

- **Cards**: `GET/POST /cards`, `GET/PUT/DELETE /cards/{id}`
- **Piles**: `GET/POST /piles`, `GET/PUT/DELETE /piles/{id}`
- **Images**: `GET/POST /images/{id}`, `DELETE /images/{id}`
- **Sync**: `GET /sync`, `POST /sync/push`, `POST /sync/pull`
- **Import/Export**: `GET /export`, `POST /import`

## Database

SQLite 数据库位于 `./data/vesper.db`，包含以下表：
- `cards`: 交易卡片
- `piles`: 卡片牌堆
- `images`: 图片存储
- `sync_meta`: 同步元数据

## Configuration

通过环境变量配置：
- `PORT`: 服务器端口 (默认 8080)
- `DB_PATH`: 数据库路径 (默认 ./data/vesper.db)
- `IMAGE_PATH`: 图片存储路径 (默认 ./storage/images)
- `FRONTEND_PATH`: 前端文件路径 (默认 .)

## Development Notes

- 前端使用原生 JavaScript，无框架依赖
- 卡片支持 Markdown 语法，使用 marked.js 渲染
- 支持拖拽放置卡片到桌面
- 牌堆功能允许将多张卡片分组
- 数据同步支持 push/pull 机制
