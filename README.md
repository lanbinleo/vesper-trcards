# Trading Card - 交易复盘卡片管理系统

一个基于 Web 的交易复盘卡片管理工具，支持卡片创建、牌堆管理、图片上传、数据同步和导入导出功能。

## 功能特点

- **卡片管理**：创建、编辑、删除交易复盘卡片，支持 Markdown 格式
- **牌堆管理**：将多张卡片组合成牌堆，支持拖拽和堆叠
- **图片支持**：上传本地图片，支持在卡片中嵌入显示
- **数据同步**：支持在线同步和离线使用
- **导入导出**：支持 ZIP 格式导出和导入数据
- **桌面布局**：自由拖拽卡片位置，支持旋转和层级调整

## 技术栈

- **后端**：Go 1.21 + Chi v5 (HTTP 路由框架)
- **数据库**：SQLite3
- **前端**：原生 JavaScript + HTML + CSS
- **依赖**：Marked.js (Markdown 解析)、JSZip (ZIP 处理)

## 环境要求

- Go 1.21 或更高版本
- GCC (用于编译 SQLite3 驱动)
- 现代浏览器 (Chrome, Firefox, Edge 等)

## 快速开始

### 1. 克隆项目

```bash
git clone https://github.com/yourusername/trading-card.git
cd trading-card
```

### 2. 安装依赖

```bash
go mod download
```

### 3. 运行项目

```bash
go run main.go
```

服务器启动后，访问 http://localhost:8080 即可使用。

## 部署指南

### 本地开发环境

```bash
# 1. 克隆项目
git clone https://github.com/yourusername/trading-card.git
cd trading-card

# 2. 安装 Go 依赖
go mod download

# 3. 运行开发服务器
go run main.go

# 4. 访问应用
# 浏览器打开 http://localhost:8080
```

### 生产环境部署

#### 方式一：直接运行可执行文件

```bash
# 1. 克隆项目
git clone https://github.com/yourusername/trading-card.git
cd trading-card

# 2. 编译项目
go build -o server main.go

# 3. 运行服务器
./server
```

#### 方式二：使用 Systemd (Linux)

1. 创建服务文件 `/etc/systemd/system/trading-card.service`:

```ini
[Unit]
Description=Trading Card Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/path/to/trading-card
ExecStart=/path/to/trading-card/server
Restart=always

[Install]
WantedBy=multi-user.target
```

2. 启动服务：

```bash
sudo systemctl daemon-reload
sudo systemctl enable trading-card
sudo systemctl start trading-card
```

#### 方式三：使用 Docker

1. 创建 `Dockerfile`:

```dockerfile
FROM golang:1.21-alpine AS builder

WORKDIR /app
COPY . .
RUN go build -o server main.go

FROM alpine:latest
WORKDIR /app
COPY --from=builder /app/server .
COPY --from=builder /app/index.html .
COPY --from=builder /app/index.js .
COPY --from=builder /app/style.css .
COPY --from=builder /app/config ./config
COPY --from=builder /app/db ./db
COPY --from=builder /app/handlers ./handlers
COPY --from=builder /app/models ./models
COPY --from=builder /app/static ./static

EXPOSE 8080
CMD ["./server"]
```

2. 构建和运行：

```bash
docker build -t trading-card .
docker run -d -p 8080:8080 -v $(pwd)/data:/app/data -v $(pwd)/storage:/app/storage trading-card
```

#### 方式四：使用 Docker Compose

1. 创建 `docker-compose.yml`:

```yaml
version: '3.8'

services:
  trading-card:
    build: .
    ports:
      - "8080:8080"
    volumes:
      - ./data:/app/data
      - ./storage:/app/storage
    restart: unless-stopped
```

2. 启动服务：

```bash
docker-compose up -d
```

## 配置说明

可通过环境变量修改配置：

| 环境变量 | 默认值 | 说明 |
|---------|--------|------|
| `PORT` | `8080` | 服务器端口 |
| `DB_PATH` | `./data/vesper.db` | 数据库文件路径 |
| `IMAGE_PATH` | `./storage/images` | 图片存储路径 |
| `STATIC_PATH` | `./static` | 静态文件路径 |

示例：

```bash
PORT=3000 DB_PATH=/data/vesper.db go run main.go
```

## 项目结构

```
trading-card/
├── main.go           # 应用入口
├── go.mod            # Go 模块定义
├── index.html        # 前端 HTML
├── index.js          # 前端 JavaScript
├── style.css         # 前端样式
├── config/           # 配置模块
│   └── config.go
├── db/               # 数据库模块
│   └── db.go
├── models/           # 数据模型
│   └── models.go
├── handlers/         # API 处理器
│   ├── cards.go
│   ├── piles.go
│   ├── images.go
│   ├── sync.go
│   └── import_export.go
├── data/             # 数据库存储目录
└── storage/          # 图片存储目录
    └── images/
```

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/cards` | 获取所有卡片 |
| POST | `/api/v1/cards` | 创建卡片 |
| PUT | `/api/v1/cards/:id` | 更新卡片 |
| DELETE | `/api/v1/cards/:id` | 删除卡片 |
| GET | `/api/v1/piles` | 获取所有牌堆 |
| POST | `/api/v1/piles` | 创建牌堆 |
| DELETE | `/api/v1/piles/:id` | 删除牌堆 |
| POST | `/api/v1/images` | 上传图片 |
| GET | `/api/v1/export` | 导出数据 |
| POST | `/api/v1/import` | 导入数据 |

## 许可证

MIT License
