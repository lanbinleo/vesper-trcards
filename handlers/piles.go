package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"vesper-trcards/models"

	"github.com/go-chi/chi/v5"
)

// GetPiles returns all piles
func GetPiles(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query(`
			SELECT id, name, x, y, rotation, z_index, card_ids, updated_at
			FROM piles
			ORDER BY updated_at DESC
		`)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		var piles []models.Pile
		for rows.Next() {
			var pile models.Pile
			var cardIDsJSON string
			err := rows.Scan(
				&pile.ID, &pile.Name, &pile.X, &pile.Y, &pile.Rotation, &pile.ZIndex, &cardIDsJSON, &pile.UpdatedAt,
			)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			json.Unmarshal([]byte(cardIDsJSON), &pile.CardIDs)
			piles = append(piles, pile)
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(piles)
	}
}

// GetPile returns a single pile
func GetPile(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")

		var pile models.Pile
		var cardIDsJSON string
		err := db.QueryRow(`
			SELECT id, name, x, y, rotation, z_index, card_ids, updated_at
			FROM piles WHERE id = ?
		`, id).Scan(
			&pile.ID, &pile.Name, &pile.X, &pile.Y, &pile.Rotation, &pile.ZIndex, &cardIDsJSON, &pile.UpdatedAt,
		)
		if err == sql.ErrNoRows {
			http.Error(w, "Pile not found", http.StatusNotFound)
			return
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		json.Unmarshal([]byte(cardIDsJSON), &pile.CardIDs)

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(pile)
	}
}

// CreatePile creates a new pile
func CreatePile(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var pile models.Pile
		if err := json.NewDecoder(r.Body).Decode(&pile); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		pile.UpdatedAt = models.GetCurrentTimestamp()

		cardIDsJSON, _ := json.Marshal(pile.CardIDs)

		_, err := db.Exec(`
			INSERT INTO piles (id, name, x, y, rotation, z_index, card_ids, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, pile.ID, pile.Name, pile.X, pile.Y, pile.Rotation, pile.ZIndex, string(cardIDsJSON), pile.UpdatedAt)

		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		json.NewEncoder(w).Encode(pile)
	}
}

// UpdatePile updates an existing pile
func UpdatePile(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")

		var pile models.Pile
		if err := json.NewDecoder(r.Body).Decode(&pile); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		pile.ID = id
		pile.UpdatedAt = models.GetCurrentTimestamp()

		cardIDsJSON, _ := json.Marshal(pile.CardIDs)

		result, err := db.Exec(`
			UPDATE piles SET
				name = ?, x = ?, y = ?, rotation = ?, z_index = ?, card_ids = ?, updated_at = ?
			WHERE id = ?
		`, pile.Name, pile.X, pile.Y, pile.Rotation, pile.ZIndex, string(cardIDsJSON), pile.UpdatedAt, id)

		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		rowsAffected, _ := result.RowsAffected()
		if rowsAffected == 0 {
			http.Error(w, "Pile not found", http.StatusNotFound)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(pile)
	}
}

// DeletePile deletes a pile
func DeletePile(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")

		result, err := db.Exec("DELETE FROM piles WHERE id = ?", id)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		rowsAffected, _ := result.RowsAffected()
		if rowsAffected == 0 {
			http.Error(w, "Pile not found", http.StatusNotFound)
			return
		}

		w.WriteHeader(http.StatusNoContent)
	}
}

// GetPilesSince returns piles updated since timestamp
func GetPilesSince(db *sql.DB, since int64) ([]models.Pile, error) {
	rows, err := db.Query(`
		SELECT id, name, x, y, rotation, z_index, card_ids, updated_at
		FROM piles
		WHERE updated_at > ?
		ORDER BY updated_at DESC
	`, since)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var piles []models.Pile
	for rows.Next() {
		var pile models.Pile
		var cardIDsJSON string
		err := rows.Scan(
			&pile.ID, &pile.Name, &pile.X, &pile.Y, &pile.Rotation, &pile.ZIndex, &cardIDsJSON, &pile.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		json.Unmarshal([]byte(cardIDsJSON), &pile.CardIDs)
		piles = append(piles, pile)
	}
	return piles, nil
}

// GetAllPiles returns all piles
func GetAllPiles(db *sql.DB) ([]models.Pile, error) {
	rows, err := db.Query(`
		SELECT id, name, x, y, rotation, z_index, card_ids, updated_at
		FROM piles
		ORDER BY updated_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var piles []models.Pile
	for rows.Next() {
		var pile models.Pile
		var cardIDsJSON string
		err := rows.Scan(
			&pile.ID, &pile.Name, &pile.X, &pile.Y, &pile.Rotation, &pile.ZIndex, &cardIDsJSON, &pile.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		json.Unmarshal([]byte(cardIDsJSON), &pile.CardIDs)
		piles = append(piles, pile)
	}
	return piles, nil
}

// SavePiles bulk saves piles
func SavePiles(db *sql.DB, piles []models.Pile) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	stmt, err := tx.Prepare(`
		INSERT OR REPLACE INTO piles (id, name, x, y, rotation, z_index, card_ids, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, pile := range piles {
		cardIDsJSON, _ := json.Marshal(pile.CardIDs)
		_, err := stmt.Exec(
			pile.ID, pile.Name, pile.X, pile.Y, pile.Rotation, pile.ZIndex, string(cardIDsJSON), pile.UpdatedAt,
		)
		if err != nil {
			return err
		}
	}

	return tx.Commit()
}
