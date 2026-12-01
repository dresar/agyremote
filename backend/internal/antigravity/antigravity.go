package antigravity

import (
	"context"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"agyremote/internal/auth"
)

type VersionResponse struct {
	Version string `json:"version"`
	BinPath string `json:"binPath"`
	Port    int    `json:"port,omitempty"`
}

type UpdateResponse struct {
	Success bool   `json:"success"`
	Output  string `json:"output"`
	Version string `json:"version"`
}

type ChangelogResponse struct {
	Changelog string `json:"changelog"`
}

type ModelItem struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Badge     string `json:"badge"`
	BadgeType string `json:"badgeType"`
	Family    string `json:"family"`
}

type AgentItem struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type Handler struct {
	binPath      string
	profilesRoot string
	port         int
	mu           sync.RWMutex
	cachedModels []ModelItem
	modelsAt     time.Time
}

var (
	ansiStrip = regexp.MustCompile(`\x1b\[[0-9;]*[a-zA-Z]|\r`)
	wsSplit   = regexp.MustCompile(`\s{2,}`)
	badgeParen = regexp.MustCompile(`\(([^)]+)\)\s*$`)
)

func NewHandler(binPath string) *Handler {
	if binPath == "" {
		binPath = "/opt/data/home/.local/bin/agy"
	}
	return &Handler{
		binPath:      binPath,
		profilesRoot: "/opt/data/home/agy-profiles",
	}
}

func (h *Handler) Configure(profilesRoot string, port int) {
	if profilesRoot != "" {
		h.profilesRoot = profilesRoot
	}
	if port > 0 {
		h.port = port
	}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/antigravity/version", h.HandleVersion)
	mux.HandleFunc("POST /api/antigravity/update", h.HandleUpdate)
	mux.HandleFunc("GET /api/antigravity/changelog", h.HandleChangelog)
	mux.HandleFunc("GET /api/models", h.HandleModels)
	mux.HandleFunc("GET /api/antigravity/models", h.HandleModels)
	mux.HandleFunc("GET /api/agents", h.HandleAgents)
	mux.HandleFunc("GET /api/antigravity/agents", h.HandleAgents)
}

func RegisterRoutes(mux *http.ServeMux, binPath string) {
	NewHandler(binPath).RegisterRoutes(mux)
}

func (h *Handler) GetVersion(ctx context.Context) string {
	execCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	cmd := exec.CommandContext(execCtx, h.binPath, "--version")
	out, err := cmd.Output()
	if err != nil {
		return "1.4.9"
	}

	ver := strings.TrimSpace(string(out))
	if ver == "" {
		return "1.4.9"
	}
	return ver
}

func (h *Handler) HandleVersion(w http.ResponseWriter, r *http.Request) {
	ver := h.GetVersion(r.Context())
	auth.WriteJSON(w, http.StatusOK, VersionResponse{
		Version: ver,
		BinPath: h.binPath,
		Port:    h.port,
	})
}

func (h *Handler) HandleUpdate(w http.ResponseWriter, r *http.Request) {
	execCtx, cancel := context.WithTimeout(r.Context(), 60*time.Second)
	defer cancel()

	cmd := exec.CommandContext(execCtx, h.binPath, "update")
	cmd.Stdin = nil
	out, err := cmd.CombinedOutput()

	success := true
	outputStr := strings.TrimSpace(string(out))

	if err != nil {
		success = false
		if outputStr == "" {
			outputStr = err.Error()
		}
	}

	h.mu.Lock()
	h.modelsAt = time.Time{}
	h.mu.Unlock()

	ver := h.GetVersion(r.Context())
	auth.WriteJSON(w, http.StatusOK, UpdateResponse{
		Success: success,
		Output:  outputStr,
		Version: ver,
	})
}

func (h *Handler) HandleChangelog(w http.ResponseWriter, r *http.Request) {
	execCtx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	cmd := exec.CommandContext(execCtx, h.binPath, "changelog")
	out, err := cmd.Output()

	changelog := strings.TrimSpace(string(out))
	if err != nil || changelog == "" {
		changelog = "Changelog tidak tersedia saat ini"
	}

	auth.WriteJSON(w, http.StatusOK, ChangelogResponse{
		Changelog: changelog,
	})
}

func defaultModels() []ModelItem {
	return []ModelItem{
		{ID: "gemini-4-hydrogen-xhigh", Name: "Gemini 4 Hydrogen (XHigh)", Badge: "XHigh", BadgeType: "high", Family: "gemini-4"},
		{ID: "gemini-4-hydrogen-high", Name: "Gemini 4 Hydrogen (High)", Badge: "High", BadgeType: "high", Family: "gemini-4"},
		{ID: "gemini-4-hydrogen-medium", Name: "Gemini 4 Hydrogen (Medium)", Badge: "Medium", BadgeType: "medium", Family: "gemini-4"},
		{ID: "gemini-4-hydrogen-low", Name: "Gemini 4 Hydrogen (Low)", Badge: "Low", BadgeType: "medium", Family: "gemini-4"},
		{ID: "gemini-3.8-flash-high", Name: "Gemini 3.8 Flash (High)", Badge: "High", BadgeType: "high", Family: "gemini-3.8"},
		{ID: "gemini-3.8-flash-medium", Name: "Gemini 3.8 Flash (Medium)", Badge: "Medium", BadgeType: "medium", Family: "gemini-3.8"},
		{ID: "gemini-3.8-flash-low", Name: "Gemini 3.8 Flash (Low)", Badge: "Low", BadgeType: "medium", Family: "gemini-3.8"},
		{ID: "claude-sonnet-4-6", Name: "Claude Sonnet 4.6 (Thinking)", Badge: "Thinking", BadgeType: "high", Family: "claude"},
		{ID: "claude-opus-4-6-thinking", Name: "Claude Opus 4.6 (Thinking)", Badge: "Thinking", BadgeType: "high", Family: "claude"},
		{ID: "gpt-oss-120b-medium", Name: "GPT-OSS 120B (Medium)", Badge: "Medium", BadgeType: "medium", Family: "gpt"},
	}
}

func parseModelsOutput(raw string) []ModelItem {
	cleaned := ansiStrip.ReplaceAllString(raw, "\n")
	lines := strings.Split(cleaned, "\n")
	out := make([]ModelItem, 0, len(lines))
	seen := make(map[string]struct{})
	for _, line := range lines {
		t := strings.TrimSpace(line)
		if t == "" || strings.Contains(t, "Fetching available models") {
			continue
		}
		parts := wsSplit.Split(t, 2)
		if len(parts) < 2 {
			fields := strings.Fields(t)
			if len(fields) < 2 {
				continue
			}
			parts = []string{fields[0], strings.Join(fields[1:], " ")}
		}
		id := strings.TrimSpace(parts[0])
		name := strings.TrimSpace(parts[1])
		if id == "" || strings.ContainsAny(id, " :\t") {
			continue
		}
		if _, dup := seen[id]; dup {
			continue
		}
		seen[id] = struct{}{}

		badge := "Standard"
		if m := badgeParen.FindStringSubmatch(name); len(m) > 1 {
			badge = m[1]
		}
		badgeType := "medium"
		lowBadge := strings.ToLower(badge)
		if strings.Contains(lowBadge, "high") || strings.Contains(lowBadge, "think") || strings.Contains(lowBadge, "max") {
			badgeType = "high"
		}

		family := "other"
		lowID := strings.ToLower(id)
		switch {
		case strings.HasPrefix(lowID, "gemini-4"):
			family = "gemini-4"
		case strings.HasPrefix(lowID, "gemini-"):
			family = "gemini"
		case strings.HasPrefix(lowID, "claude-"):
			family = "claude"
		case strings.HasPrefix(lowID, "gpt-"):
			family = "gpt"
		}

		out = append(out, ModelItem{
			ID:        id,
			Name:      name,
			Badge:     badge,
			BadgeType: badgeType,
			Family:    family,
		})
	}
	return out
}

func (h *Handler) pickEnvForWorker(workerID string) []string {
	env := os.Environ()
	if workerID != "" {
		pdir := filepath.Join(h.profilesRoot, workerID)
		if fi, err := os.Stat(pdir); err == nil && fi.IsDir() {
			return append(env,
				"HOME="+pdir,
				"GEMINI_HOME="+filepath.Join(pdir, ".gemini"),
			)
		}
	}
	if entries, err := os.ReadDir(h.profilesRoot); err == nil {
		for _, e := range entries {
			if e.IsDir() && strings.HasPrefix(e.Name(), "agy") {
				pdir := filepath.Join(h.profilesRoot, e.Name())
				tok := filepath.Join(pdir, ".gemini", "antigravity-cli", "antigravity-oauth-token")
				if _, err := os.Stat(tok); err == nil {
					return append(env,
						"HOME="+pdir,
						"GEMINI_HOME="+filepath.Join(pdir, ".gemini"),
					)
				}
			}
		}
	}
	return env
}

func (h *Handler) HandleModels(w http.ResponseWriter, r *http.Request) {
	refresh := r.URL.Query().Get("refresh") == "1"
	workerID := strings.TrimSpace(r.URL.Query().Get("worker"))

	if !refresh && workerID == "" {
		h.mu.RLock()
		if len(h.cachedModels) > 0 && time.Since(h.modelsAt) < 60*time.Second {
			models := h.cachedModels
			h.mu.RUnlock()
			auth.WriteJSON(w, http.StatusOK, map[string]any{
				"models": models,
				"source": "cache",
			})
			return
		}
		h.mu.RUnlock()
	}

	execCtx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()

	cmd := exec.CommandContext(execCtx, h.binPath, "models")
	cmd.Env = h.pickEnvForWorker(workerID)
	out, err := cmd.CombinedOutput()
	if err == nil {
		parsed := parseModelsOutput(string(out))
		if len(parsed) > 0 {
			if workerID == "" {
				h.mu.Lock()
				h.cachedModels = parsed
				h.modelsAt = time.Now()
				h.mu.Unlock()
			}
			auth.WriteJSON(w, http.StatusOK, map[string]any{
				"models": parsed,
				"source": "cli",
			})
			return
		}
	}

	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"models": defaultModels(),
		"source": "fallback",
	})
}

func (h *Handler) HandleAgents(w http.ResponseWriter, r *http.Request) {
	workerID := strings.TrimSpace(r.URL.Query().Get("worker"))
	execCtx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	cmd := exec.CommandContext(execCtx, h.binPath, "agents")
	cmd.Env = h.pickEnvForWorker(workerID)
	out, err := cmd.Output()
	agents := make([]AgentItem, 0)
	if err == nil {
		for _, line := range strings.Split(string(out), "\n") {
			name := strings.TrimSpace(line)
			if name == "" || strings.HasPrefix(name, "Available ") {
				continue
			}
			agents = append(agents, AgentItem{ID: name, Name: name})
		}
	}
	if len(agents) == 0 {
		agents = []AgentItem{
			{ID: "code-reviewer", Name: "code-reviewer"},
			{ID: "security-auditor", Name: "security-auditor"},
			{ID: "test-engineer", Name: "test-engineer"},
			{ID: "web-performance-auditor", Name: "web-performance-auditor"},
		}
	}
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"agents": agents,
	})
}
