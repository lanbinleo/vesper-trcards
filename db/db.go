package db

import (
	"database/sql"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

func Init(dbPath string) (*sql.DB, error) {
	db, err := sql.Open("sqlite3", dbPath+"?_foreign_keys=on")
	if err != nil {
		return nil, err
	}

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(5 * time.Minute)

	if err := db.Ping(); err != nil {
		return nil, err
	}

	if err := createTables(db); err != nil {
		return nil, err
	}

	return db, nil
}

func createTables(db *sql.DB) error {
	schema := `
	CREATE TABLE IF NOT EXISTS cards (
		id TEXT PRIMARY KEY,
		ticker TEXT,
		date TEXT,
		pnl TEXT,
		type TEXT,
		content TEXT,
		x REAL,
		y REAL,
		rotation REAL,
		z_index INTEGER,
		archived INTEGER DEFAULT 0,
		in_pile TEXT,
		updated_at INTEGER
	);

	CREATE TABLE IF NOT EXISTS piles (
		id TEXT PRIMARY KEY,
		name TEXT,
		x REAL,
		y REAL,
		rotation REAL,
		z_index INTEGER,
		card_ids TEXT,
		updated_at INTEGER
	);

	CREATE TABLE IF NOT EXISTS images (
		id TEXT PRIMARY KEY,
		filename TEXT,
		mime_type TEXT,
		data BLOB,
		created_at INTEGER
	);

	CREATE TABLE IF NOT EXISTS sync_meta (
		key TEXT PRIMARY KEY,
		value TEXT
	);

	CREATE INDEX IF NOT EXISTS idx_cards_updated_at ON cards(updated_at);
	CREATE INDEX IF NOT EXISTS idx_piles_updated_at ON piles(updated_at);
	CREATE INDEX IF NOT EXISTS idx_images_created_at ON images(created_at);
	`

	_, err := db.Exec(schema)
	return err
}
