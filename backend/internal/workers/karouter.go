package workers

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"agyremote/internal/auth"
)

type KaRouterModel struct {
	ID          string   `json:"id"`
	Object      string   `json:"object"`
	OwnedBy     string   `json:"owned_by"`
	Provider    string   `json:"provider"`
	RoutedID    string   `json:"routed_id"`
	Category    string   `json:"category"`
	Description string   `json:"description"`
	IsDefault   bool     `json:"is_default"`
	Source      string   `json:"source"`
	Protocols   []string `json:"protocols"`
}

func readEnvValue(filePath, targetKey string) string {
	f, err := os.Open(filePath)
	if err != nil {
		return ""
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, "=", 2)
		if len(parts) == 2 && strings.TrimSpace(parts[0]) == targetKey {
			return strings.Trim(strings.TrimSpace(parts[1]), `"'`)
		}
	}
	return ""
}

func getKaRouterConfig() (string, string) {
	baseURL := strings.TrimSpace(os.Getenv("KAROUTER_URL"))
	if baseURL == "" {
		baseURL = "http://127.0.0.1:8031"
	}
	baseURL = strings.TrimRight(baseURL, "/")

	apiKey := strings.TrimSpace(os.Getenv("KAROUTER_API_KEY"))
	if apiKey == "" {
		apiKey = readEnvValue("/opt/data/gemini-gateway/.env", "GATEWAY_API_KEY")
	}
	return baseURL, apiKey
}

type kaRouterChatResult struct {
	Content        string
	RoutedModel    string
	RoutedProvider string
}

func callKaRouterChat(ctx context.Context, model string, messages []map[string]string, maxTokens int, temperature float64) (*kaRouterChatResult, error) {
	baseURL, apiKey := getKaRouterConfig()
	if apiKey == "" {
		return nil, fmt.Errorf("karouter api key not configured")
	}
	targetModel := strings.TrimSpace(model)
	if targetModel == "" {
		targetModel = "auto"
	}
	payload := map[string]any{
		"model":       targetModel,
		"messages":    messages,
		"max_tokens":  maxTokens,
		"temperature": temperature,
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/v1/chat/completions", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+apiKey)

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("karouter HTTP %d", resp.StatusCode)
	}

	var decoded struct {
		Model   string `json:"model"`
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&decoded); err != nil {
		return nil, err
	}
	if len(decoded.Choices) == 0 || strings.TrimSpace(decoded.Choices[0].Message.Content) == "" {
		return nil, fmt.Errorf("empty response from karouter")
	}

	routedModel := strings.TrimSpace(resp.Header.Get("X-Gateway-Model"))
	if routedModel == "" {
		routedModel = decoded.Model
	}
	routedProvider := strings.TrimSpace(resp.Header.Get("X-Gateway-Provider"))
	if routedProvider == "" {
		routedProvider = "karouter"
	}

	return &kaRouterChatResult{
		Content:        strings.TrimSpace(decoded.Choices[0].Message.Content),
		RoutedModel:    routedModel,
		RoutedProvider: routedProvider,
	}, nil
}

func (h *Handler) HandleKarouterStatus(w http.ResponseWriter, r *http.Request) {
	baseURL, apiKey := getKaRouterConfig()
	ctx, cancel := context.WithTimeout(r.Context(), 4*time.Second)
	defer cancel()

	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/health", nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		auth.WriteJSON(w, http.StatusOK, map[string]any{
			"online":        false,
			"url":           baseURL,
			"hasKey":        apiKey != "",
			"status":        "offline",
			"error":         err.Error(),
		})
		return
	}
	defer resp.Body.Close()

	var health map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&health); err != nil {
		auth.WriteJSON(w, http.StatusOK, map[string]any{
			"online": resp.StatusCode == http.StatusOK,
			"url":    baseURL,
			"hasKey": apiKey != "",
			"status": "unknown",
		})
		return
	}
	health["online"] = resp.StatusCode == http.StatusOK
	health["url"] = baseURL
	health["hasKey"] = apiKey != ""
	auth.WriteJSON(w, http.StatusOK, health)
}

func (h *Handler) HandleKarouterModels(w http.ResponseWriter, r *http.Request) {
	baseURL, apiKey := getKaRouterConfig()
	if apiKey == "" {
		auth.WriteJSON(w, http.StatusOK, map[string]any{
			"online":       false,
			"models":       []KaRouterModel{},
			"defaultModel": "auto",
			"error":        "KaRouter API key missing",
		})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/v1/models", nil)
	req.Header.Set("Authorization", "Bearer "+apiKey)

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		auth.WriteJSON(w, http.StatusOK, map[string]any{
			"online":       false,
			"models":       []KaRouterModel{},
			"defaultModel": "auto",
			"error":        err.Error(),
		})
		return
	}
	defer resp.Body.Close()

	var decoded struct {
		Data []KaRouterModel `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&decoded); err != nil {
		auth.WriteJSON(w, http.StatusOK, map[string]any{
			"online":       false,
			"models":       []KaRouterModel{},
			"defaultModel": "auto",
			"error":        err.Error(),
		})
		return
	}

	defaultModel := "auto"
	for _, m := range decoded.Data {
		if m.IsDefault {
			defaultModel = m.ID
			break
		}
	}

	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"online":       resp.StatusCode == http.StatusOK,
		"models":       decoded.Data,
		"defaultModel": defaultModel,
	})
}
