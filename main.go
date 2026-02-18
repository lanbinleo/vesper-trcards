package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"vesper-trcards/config"
	"vesper-trcards/db"
	"vesper-trcards/handlers"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

func main() {
	cfg := config.Load()

	// 确保数据目录存在
	if err := os.MkdirAll("./data", 0755); err != nil {
		log.Fatalf("Failed to create data directory: %v", err)
	}
	if err := os.MkdirAll(cfg.ImagePath, 0755); err != nil {
		log.Fatalf("Failed to create image directory: %v", err)
	}

	// 初始化数据库
	database, err := db.Init(cfg.DBPath)
	if err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer database.Close()

	// 创建路由
	r := chi.NewRouter()

	// 中间件
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second))

	// 静态文件服务
	r.Handle("/static/*", http.StripPrefix("/static/", http.FileServer(http.Dir(cfg.StaticPath))))
	r.Handle("/images/*", http.StripPrefix("/images/", http.FileServer(http.Dir(cfg.ImagePath))))

	// 前端文件服务
	fs := http.FileServer(http.Dir(cfg.FrontendPath))
	r.Get("/", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, cfg.FrontendPath+"/index.html")
	})
	r.Get("/index.js", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, cfg.FrontendPath+"/index.js")
	})
	r.Get("/style.css", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, cfg.FrontendPath+"/style.css")
	})
	// 其他静态文件直接服务
	r.Handle("/*", fs)

	// API路由 - 挂载到 /api 路径
	r.Route("/api", func(r chi.Router) {
		r.Route("/v1", func(r chi.Router) {
			// Cards API
			r.Get("/cards", handlers.GetCards(database))
			r.Get("/cards/{id}", handlers.GetCard(database))
			r.Post("/cards", handlers.CreateCard(database))
			r.Put("/cards/{id}", handlers.UpdateCard(database))
			r.Delete("/cards/{id}", handlers.DeleteCard(database))

			// Piles API
			r.Get("/piles", handlers.GetPiles(database))
			r.Get("/piles/{id}", handlers.GetPile(database))
			r.Post("/piles", handlers.CreatePile(database))
			r.Put("/piles/{id}", handlers.UpdatePile(database))
			r.Delete("/piles/{id}", handlers.DeletePile(database))

			// Images API
			r.Get("/images/{id}", handlers.GetImage(database, cfg.ImagePath))
			r.Post("/images", handlers.UploadImage(database, cfg.ImagePath))
			r.Delete("/images/{id}", handlers.DeleteImage(database, cfg.ImagePath))

			// Sync API
			r.Get("/sync", handlers.SyncGet(database))
			r.Post("/sync/push", handlers.SyncPush(database))
			r.Post("/sync/pull", handlers.SyncPull(database))

			// Import/Export API
			r.Get("/export", handlers.ExportData(database, cfg.ImagePath))
			r.Post("/import", handlers.ImportData(database, cfg.ImagePath))
		})
	})

	// 启动服务器
	addr := ":" + cfg.Port
	log.Printf("Server starting on %s", addr)

	srv := &http.Server{
		Addr:    addr,
		Handler: r,
	}

	// 优雅关闭
	go func() {
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server error: %v", err)
		}
	}()

	// 等待中断信号
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down server...")

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	log.Println("Server exited")
}
