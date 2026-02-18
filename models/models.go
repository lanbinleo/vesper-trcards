package models

import "time"

// Card represents a trading card
type Card struct {
	ID        string  `json:"id"`
	Ticker    string  `json:"ticker"`
	Date      string  `json:"date"`
	Pnl       string  `json:"pnl"`
	Type      string  `json:"type"`
	Content   string  `json:"content"`
	X         float64 `json:"x"`
	Y         float64 `json:"y"`
	Rotation  float64 `json:"rotation"`
	ZIndex    int     `json:"zIndex"`
	Archived  bool    `json:"archived"`
	InPile    *string `json:"inPile"`
	UpdatedAt int64   `json:"updatedAt"`
}

// Pile represents a group of cards
type Pile struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	X         float64  `json:"x"`
	Y         float64  `json:"y"`
	Rotation  float64  `json:"rotation"`
	ZIndex    int      `json:"zIndex"`
	CardIDs   []string `json:"cardIds"`
	UpdatedAt int64    `json:"updatedAt"`
}

// Image represents an uploaded image
type Image struct {
	ID        string `json:"id"`
	Filename  string `json:"filename"`
	MimeType  string `json:"mimeType"`
	CreatedAt int64  `json:"createdAt"`
}

// SyncResponse represents sync response
type SyncResponse struct {
	Cards    []Card `json:"cards"`
	Piles    []Pile `json:"piles"`
	ServerTS int64  `json:"serverTs"`
}

// SyncPushRequest represents push request
type SyncPushRequest struct {
	Cards []Card `json:"cards"`
	Piles []Pile `json:"piles"`
}

// ErrorResponse represents error response
type ErrorResponse struct {
	Error string `json:"error"`
}

// GetCurrentTimestamp returns current unix timestamp in milliseconds
func GetCurrentTimestamp() int64 {
	return time.Now().UnixMilli()
}
