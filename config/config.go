package config

import (
	"os"
	"strconv"
)

type Config struct {
	Port        string
	StaticPath  string
	DBPath      string
	ImagePath   string
}

func Load() *Config {
	return &Config{
		Port:       getEnv("PORT", "8080"),
		StaticPath: getEnv("STATIC_PATH", "./static"),
		DBPath:     getEnv("DB_PATH", "./data/vesper.db"),
		ImagePath:  getEnv("IMAGE_PATH", "./storage/images"),
	}
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intVal, err := strconv.Atoi(value); err == nil {
			return intVal
		}
	}
	return defaultValue
}
