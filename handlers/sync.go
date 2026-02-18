package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"vesper-trcards/models"
)

// SyncGet returns changes since the given timestamp
func SyncGet(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		since := parseSinceParam(r)

		// 获取自上次同步后的变更
		cards, err := GetCardsSince(db, since)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		piles, err := GetPilesSince(db, since)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		response := models.SyncResponse{
			Cards:    cards,
			Piles:    piles,
			ServerTS: models.GetCurrentTimestamp(),
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(response)
	}
}

// SyncPush handles pushing local changes to the server
func SyncPush(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req models.SyncPushRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		// 保存卡片
		if len(req.Cards) > 0 {
			if err := SaveCards(db, req.Cards); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
		}

		// 保存牌堆
		if len(req.Piles) > 0 {
			if err := SavePiles(db, req.Piles); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
		}

		response := models.SyncResponse{
			ServerTS: models.GetCurrentTimestamp(),
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(response)
	}
}

// SyncPull handles pulling all data from the server (full sync)
func SyncPull(db *sql.DB) http.HandlerFunc {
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

		response := models.SyncResponse{
			Cards:    cards,
			Piles:    piles,
			ServerTS: models.GetCurrentTimestamp(),
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(response)
	}
}
