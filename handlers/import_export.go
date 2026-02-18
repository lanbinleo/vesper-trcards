package handlers

import (
	"archive/zip"
	"bytes"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"vesper-trcards/models"
)

// ExportData exports all data as a ZIP file
func ExportData(db *sql.DB, imagePath string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// 获取所有卡片
		cards, err := GetAllCards(db)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		// 获取所有牌堆
		piles, err := GetAllPiles(db)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		// 获取所有图片
		images, err := GetAllImages(db)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		// 创建ZIP文件
		buf := new(bytes.Buffer)
		zipWriter := zip.NewWriter(buf)

		// 添加data.json
		data := map[string]interface{}{
			"cards": cards,
			"piles": piles,
		}
		dataBytes, _ := json.MarshalIndent(data, "", "  ")
		dataFile, err := zipWriter.Create("data.json")
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		dataFile.Write(dataBytes)

		// 添加图片
		imgFolder, err := zipWriter.Create("images/")
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		imgFolder.Write(nil)

		for _, img := range images {
			data, mimeType, err := GetImageData(db, img.ID)
			if err != nil || len(data) == 0 {
				// 尝试从文件系统读取
				ext := getExtensionFromMimeType(img.MimeType)
				imgFilePath := filepath.Join(imagePath, img.ID+ext)
				if data, err = os.ReadFile(imgFilePath); err != nil {
					continue
				}
				mimeType = img.MimeType
			}

			ext := getExtensionFromMimeType(mimeType)
			imgFile, err := zipWriter.Create("images/" + img.ID + ext)
			if err != nil {
				continue
			}
			imgFile.Write(data)
		}

		zipWriter.Close()

		// 设置响应头
		filename := fmt.Sprintf("trading-cards-%s.zip", time.Now().Format("2006-01-02"))
		w.Header().Set("Content-Type", "application/zip")
		w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=%s", filename))
		w.Header().Set("Content-Length", fmt.Sprintf("%d", buf.Len()))

		// 发送ZIP文件
		buf.WriteTo(w)
	}
}

// ImportData imports data from a ZIP file
func ImportData(db *sql.DB, imagePath string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// 解析multipart表单
		err := r.ParseMultipartForm(50 << 20) // 50MB max
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		file, _, err := r.FormFile("file")
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		defer file.Close()

		// 读取ZIP文件
		data, err := io.ReadAll(file)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		zipReader, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
		if err != nil {
			http.Error(w, "Invalid ZIP file: "+err.Error(), http.StatusBadRequest)
			return
		}

		// 读取data.json
		var cards []models.Card
		var piles []models.Pile

		for _, file := range zipReader.File {
			if file.Name == "data.json" {
				rc, err := file.Open()
				if err != nil {
					http.Error(w, err.Error(), http.StatusInternalServerError)
					return
				}
				defer rc.Close()

				dataBytes, err := io.ReadAll(rc)
				if err != nil {
					http.Error(w, err.Error(), http.StatusInternalServerError)
					return
				}

				var importData map[string][]json.RawMessage
				if err := json.Unmarshal(dataBytes, &importData); err != nil {
					// 尝试直接解析为map
					var importData map[string]interface{}
					if err := json.Unmarshal(dataBytes, &importData); err != nil {
						http.Error(w, "Invalid data.json: "+err.Error(), http.StatusBadRequest)
						return
					}

					// 解析cards
					if cardsRaw, ok := importData["cards"]; ok {
						cardsBytes, _ := json.Marshal(cardsRaw)
						json.Unmarshal(cardsBytes, &cards)
					}

					// 解析piles
					if pilesRaw, ok := importData["piles"]; ok {
						pilesBytes, _ := json.Marshal(pilesRaw)
						json.Unmarshal(pilesBytes, &piles)
					}
				} else {
					// 解析cards
					if cardsRaw, ok := importData["cards"]; ok {
						cardsBytes, _ := json.Marshal(cardsRaw)
						json.Unmarshal(cardsBytes, &cards)
					}

					// 解析piles
					if pilesRaw, ok := importData["piles"]; ok {
						pilesBytes, _ := json.Marshal(pilesRaw)
						json.Unmarshal(pilesBytes, &piles)
					}
				}
			}
		}

		// 获取导入模式
		replace := r.FormValue("replace") == "true"

		if replace {
			// 替换模式：先清空数据库
			db.Exec("DELETE FROM cards")
			db.Exec("DELETE FROM piles")
		}

		// 导入卡片
		if err := SaveCards(db, cards); err != nil {
			http.Error(w, "Failed to import cards: "+err.Error(), http.StatusInternalServerError)
			return
		}

		// 导入牌堆
		if err := SavePiles(db, piles); err != nil {
			http.Error(w, "Failed to import piles: "+err.Error(), http.StatusInternalServerError)
			return
		}

		// 导入图片
		for _, file := range zipReader.File {
			if len(file.Name) > 8 && file.Name[:8] == "images/" {
				imgData, err := file.Open()
				if err != nil {
					continue
				}
				defer imgData.Close()

				data, err := io.ReadAll(imgData)
				if err != nil {
					continue
				}

				// 解析文件名和扩展名
				filename := filepath.Base(file.Name)
				ext := filepath.Ext(filename)
				id := filename[:len(filename)-len(ext)]

				// 确定MIME类型
				mimeType := getMimeTypeFromExtension(ext)

				// 保存到数据库
				SaveImage(db, id, filename, mimeType, data)
			}
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":  true,
			"cards":    len(cards),
			"piles":    len(piles),
			"serverTs": models.GetCurrentTimestamp(),
		})
	}
}

func getExtensionFromMimeType(mimeType string) string {
	switch mimeType {
	case "image/png":
		return ".png"
	case "image/jpeg", "image/jpg":
		return ".jpg"
	case "image/gif":
		return ".gif"
	case "image/webp":
		return ".webp"
	default:
		return ""
	}
}

func getMimeTypeFromExtension(ext string) string {
	switch ext {
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".gif":
		return "image/gif"
	case ".webp":
		return "image/webp"
	default:
		return "application/octet-stream"
	}
}

// SaveImageToFile saves image to file system
func SaveImageToFile(imagePath, id, ext string, data []byte) error {
	imgPath := filepath.Join(imagePath, id+ext)
	return os.WriteFile(imgPath, data, 0644)
}
