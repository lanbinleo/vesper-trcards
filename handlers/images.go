package handlers

import (
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"vesper-trcards/models"

	"github.com/go-chi/chi/v5"
)

// GetImage returns an image by ID
func GetImage(db *sql.DB, imagePath string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")

		// 先尝试从数据库获取
		var data []byte
		var mimeType string
		err := db.QueryRow(`
			SELECT data, mime_type FROM images WHERE id = ?
		`, id).Scan(&data, &mimeType)
		if err == nil && len(data) > 0 {
			w.Header().Set("Content-Type", mimeType)
			w.Write(data)
			return
		}

		// 尝试从文件系统获取
		// 支持多种扩展名
		extensions := []string{".png", ".jpg", ".jpeg", ".gif", ".webp", ""}
		for _, ext := range extensions {
			imgPath := filepath.Join(imagePath, id+ext)
			if _, err := os.Stat(imgPath); err == nil {
				data, err := os.ReadFile(imgPath)
				if err == nil {
					// 根据扩展名设置Content-Type
					contentType := "application/octet-stream"
					switch ext {
					case ".png":
						contentType = "image/png"
					case ".jpg", ".jpeg":
						contentType = "image/jpeg"
					case ".gif":
						contentType = "image/gif"
					case ".webp":
						contentType = "image/webp"
					}
					w.Header().Set("Content-Type", contentType)
					w.Write(data)
					return
				}
			}
		}

		http.Error(w, "Image not found", http.StatusNotFound)
	}
}

// UploadImage uploads a new image
func UploadImage(db *sql.DB, imagePath string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// 解析multipart表单
		err := r.ParseMultipartForm(10 << 20) // 10MB max
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		file, handler, err := r.FormFile("image")
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		defer file.Close()

		// 生成唯一ID
		id := generateID()

		// 读取文件内容
		data, err := io.ReadAll(file)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		// 保存到数据库
		createdAt := time.Now().UnixMilli()
		_, err = db.Exec(`
			INSERT INTO images (id, filename, mime_type, data, created_at)
			VALUES (?, ?, ?, ?, ?)
		`, id, handler.Filename, handler.Header.Get("Content-Type"), data, createdAt)

		if err != nil {
			// 如果数据库保存失败，尝试保存到文件系统
			ext := filepath.Ext(handler.Filename)
			imgPath := filepath.Join(imagePath, id+ext)
			if err := os.WriteFile(imgPath, data, 0644); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
		}

		image := models.Image{
			ID:        id,
			Filename:  handler.Filename,
			MimeType:  handler.Header.Get("Content-Type"),
			CreatedAt: createdAt,
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		json.NewEncoder(w).Encode(image)
	}
}

// DeleteImage deletes an image
func DeleteImage(db *sql.DB, imagePath string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")

		// 从数据库删除
		result, err := db.Exec("DELETE FROM images WHERE id = ?", id)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		rowsAffected, _ := result.RowsAffected()

		// 如果数据库中没有，尝试从文件系统删除
		if rowsAffected == 0 {
			extensions := []string{".png", ".jpg", ".jpeg", ".gif", ".webp"}
			for _, ext := range extensions {
				imgPath := filepath.Join(imagePath, id+ext)
				os.Remove(imgPath)
			}
		}

		w.WriteHeader(http.StatusNoContent)
	}
}

// GetAllImages returns all images metadata
func GetAllImages(db *sql.DB) ([]models.Image, error) {
	rows, err := db.Query(`
		SELECT id, filename, mime_type, created_at
		FROM images
		ORDER BY created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var images []models.Image
	for rows.Next() {
		var img models.Image
		err := rows.Scan(&img.ID, &img.Filename, &img.MimeType, &img.CreatedAt)
		if err != nil {
			return nil, err
		}
		images = append(images, img)
	}
	return images, nil
}

// GetImageData returns image data by ID
func GetImageData(db *sql.DB, id string) ([]byte, string, error) {
	var data []byte
	var mimeType string
	err := db.QueryRow(`
		SELECT data, mime_type FROM images WHERE id = ?
	`, id).Scan(&data, &mimeType)
	return data, mimeType, err
}

// SaveImage saves an image to database
func SaveImage(db *sql.DB, id, filename, mimeType string, data []byte) error {
	createdAt := time.Now().UnixMilli()
	_, err := db.Exec(`
		INSERT INTO images (id, filename, mime_type, data, created_at)
		VALUES (?, ?, ?, ?, ?)
	`, id, filename, mimeType, data, createdAt)
	return err
}

func generateID() string {
	b := make([]byte, 8)
	rand.Read(b)
	return base64.URLEncoding.EncodeToString(b)
}
