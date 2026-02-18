package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"

	"vesper-trcards/models"

	"github.com/go-chi/chi/v5"
)

// GetCards returns all cards
func GetCards(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query(`
			SELECT id, ticker, date, pnl, type, content, x, y, rotation, z_index, archived, in_pile, updated_at
			FROM cards
			ORDER BY updated_at DESC
		`)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		var cards []models.Card
		for rows.Next() {
			var card models.Card
			var inPile sql.NullString
			err := rows.Scan(
				&card.ID, &card.Ticker, &card.Date, &card.Pnl, &card.Type, &card.Content,
				&card.X, &card.Y, &card.Rotation, &card.ZIndex, &card.Archived, &inPile, &card.UpdatedAt,
			)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			if inPile.Valid {
				card.InPile = &inPile.String
			}
			cards = append(cards, card)
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(cards)
	}
}

// GetCard returns a single card
func GetCard(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")

		var card models.Card
		var inPile sql.NullString
		err := db.QueryRow(`
			SELECT id, ticker, date, pnl, type, content, x, y, rotation, z_index, archived, in_pile, updated_at
			FROM cards WHERE id = ?
		`, id).Scan(
			&card.ID, &card.Ticker, &card.Date, &card.Pnl, &card.Type, &card.Content,
			&card.X, &card.Y, &card.Rotation, &card.ZIndex, &card.Archived, &inPile, &card.UpdatedAt,
		)
		if err == sql.ErrNoRows {
			http.Error(w, "Card not found", http.StatusNotFound)
			return
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		if inPile.Valid {
			card.InPile = &inPile.String
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(card)
	}
}

// CreateCard creates a new card
func CreateCard(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var card models.Card
		if err := json.NewDecoder(r.Body).Decode(&card); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		card.UpdatedAt = models.GetCurrentTimestamp()

		var inPile *string
		if card.InPile != nil {
			inPile = card.InPile
		}

		_, err := db.Exec(`
			INSERT INTO cards (id, ticker, date, pnl, type, content, x, y, rotation, z_index, archived, in_pile, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, card.ID, card.Ticker, card.Date, card.Pnl, card.Type, card.Content,
			card.X, card.Y, card.Rotation, card.ZIndex, card.Archived, inPile, card.UpdatedAt)

		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		json.NewEncoder(w).Encode(card)
	}
}

// UpdateCard updates an existing card
func UpdateCard(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")

		var card models.Card
		if err := json.NewDecoder(r.Body).Decode(&card); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		card.ID = id
		card.UpdatedAt = models.GetCurrentTimestamp()

		var inPile *string
		if card.InPile != nil {
			inPile = card.InPile
		}

		result, err := db.Exec(`
			UPDATE cards SET
				ticker = ?, date = ?, pnl = ?, type = ?, content = ?,
				x = ?, y = ?, rotation = ?, z_index = ?, archived = ?, in_pile = ?, updated_at = ?
			WHERE id = ?
		`, card.Ticker, card.Date, card.Pnl, card.Type, card.Content,
			card.X, card.Y, card.Rotation, card.ZIndex, card.Archived, inPile, card.UpdatedAt, id)

		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		rowsAffected, _ := result.RowsAffected()
		if rowsAffected == 0 {
			http.Error(w, "Card not found", http.StatusNotFound)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(card)
	}
}

// DeleteCard deletes a card
func DeleteCard(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")

		result, err := db.Exec("DELETE FROM cards WHERE id = ?", id)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		rowsAffected, _ := result.RowsAffected()
		if rowsAffected == 0 {
			http.Error(w, "Card not found", http.StatusNotFound)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}

// GetCardsSince returns cards updated since timestamp
func GetCardsSince(db *sql.DB, since int64) ([]models.Card, error) {
	rows, err := db.Query(`
		SELECT id, ticker, date, pnl, type, content, x, y, rotation, z_index, archived, in_pile, updated_at
		FROM cards
		WHERE updated_at > ?
		ORDER BY updated_at DESC
	`, since)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var cards []models.Card
	for rows.Next() {
		var card models.Card
		var inPile sql.NullString
		err := rows.Scan(
			&card.ID, &card.Ticker, &card.Date, &card.Pnl, &card.Type, &card.Content,
			&card.X, &card.Y, &card.Rotation, &card.ZIndex, &card.Archived, &inPile, &card.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		if inPile.Valid {
			card.InPile = &inPile.String
		}
		cards = append(cards, card)
	}
	return cards, nil
}

// GetAllCards returns all cards
func GetAllCards(db *sql.DB) ([]models.Card, error) {
	rows, err := db.Query(`
		SELECT id, ticker, date, pnl, type, content, x, y, rotation, z_index, archived, in_pile, updated_at
		FROM cards
		ORDER BY updated_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var cards []models.Card
	for rows.Next() {
		var card models.Card
		var inPile sql.NullString
		err := rows.Scan(
			&card.ID, &card.Ticker, &card.Date, &card.Pnl, &card.Type, &card.Content,
			&card.X, &card.Y, &card.Rotation, &card.ZIndex, &card.Archived, &inPile, &card.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		if inPile.Valid {
			card.InPile = &inPile.String
		}
		cards = append(cards, card)
	}
	return cards, nil
}

// SaveCards bulk saves cards
func SaveCards(db *sql.DB, cards []models.Card) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	stmt, err := tx.Prepare(`
		INSERT OR REPLACE INTO cards (id, ticker, date, pnl, type, content, x, y, rotation, z_index, archived, in_pile, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, card := range cards {
		var inPile *string
		if card.InPile != nil {
			inPile = card.InPile
		}
		_, err := stmt.Exec(
			card.ID, card.Ticker, card.Date, card.Pnl, card.Type, card.Content,
			card.X, card.Y, card.Rotation, card.ZIndex, card.Archived, inPile, card.UpdatedAt,
		)
		if err != nil {
			return err
		}
	}

	return tx.Commit()
}

func parseSinceParam(r *http.Request) int64 {
	sinceStr := r.URL.Query().Get("since")
	if sinceStr == "" {
		return 0
	}
	since, err := strconv.ParseInt(sinceStr, 10, 64)
	if err != nil {
		return 0
	}
	return since
}
