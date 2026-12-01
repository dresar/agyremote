package workers

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"agyremote/internal/auth"
)

type GeminiQuota struct {
	WeeklyPercentLeft   *int   `json:"weeklyPercentLeft"`
	WeeklyReset         string `json:"weeklyReset"`
	FiveHourPercentLeft *int   `json:"fiveHourPercentLeft"`
	FiveHourReset       string `json:"fiveHourReset"`
	WeeklySteps         int    `json:"weeklySteps"`
	FiveHourSteps       int    `json:"fiveHourSteps"`
	TotalSteps          int    `json:"totalSteps"`
	WeeklyTokens        int64  `json:"weeklyTokens"`
	FiveHourTokens      int64  `json:"fiveHourTokens"`
	TotalTokens         int64  `json:"totalTokens"`
}

type ClaudeGptQuota struct {
	WeeklyPercentLeft   *int   `json:"weeklyPercentLeft"`
	WeeklyReset         string `json:"weeklyReset"`
	FiveHourPercentLeft *int   `json:"fiveHourPercentLeft"`
	FiveHourReset       string `json:"fiveHourReset"`
}

type ModelQuotaDetail struct {
	ID          string  `json:"id"`
	DisplayName string  `json:"displayName"`
	Provider    string  `json:"provider"`
	PercentLeft *int    `json:"percentLeft"`
	Fraction    float64 `json:"fraction"`
	ResetTime   string  `json:"resetTime,omitempty"`
	ResetIn     string  `json:"resetIn"`
}

type WorkerUsage struct {
	WorkerID      string             `json:"workerId"`
	Email         string             `json:"email"`
	Authenticated bool               `json:"authenticated"`
	Source        string             `json:"source"`
	Error         string             `json:"error,omitempty"`
	FetchedAt     string             `json:"fetchedAt"`
	Gemini        GeminiQuota        `json:"gemini"`
	ClaudeGpt     ClaudeGptQuota     `json:"claudeGpt"`
	Models        []ModelQuotaDetail `json:"models,omitempty"`
}

type cachedUsageEntry struct {
	usage     *WorkerUsage
	expiresAt time.Time
}

var (
	usageCacheMu sync.RWMutex
	usageCache   = make(map[string]cachedUsageEntry)
	refreshMu    sync.Map
)

func getWorkerRefreshLock(id string) *sync.Mutex {
	v, _ := refreshMu.LoadOrStore(id, &sync.Mutex{})
	return v.(*sync.Mutex)
}

func intPtr(v int) *int {
	return &v
}

func formatResetCountdown(isoStr string) string {
	if isoStr == "" {
		return "—"
	}
	t, err := time.Parse(time.RFC3339Nano, isoStr)
	if err != nil {
		t, err = time.Parse(time.RFC3339, isoStr)
	}
	if err != nil {
		return "—"
	}
	d := time.Until(t)
	if d <= 0 {
		return "Siap"
	}
	totalMin := int(d.Minutes())
	if totalMin < 60 {
		if totalMin < 1 {
			return "<1m"
		}
		return fmt.Sprintf("%dm", totalMin)
	}
	totalHours := int(d.Hours())
	if totalHours < 24 {
		remMin := totalMin % 60
		return fmt.Sprintf("%dh %dm", totalHours, remMin)
	}
	days := totalHours / 24
	remHours := totalHours % 24
	return fmt.Sprintf("%dd %dh", days, remHours)
}

func (h *Handler) readWorkerAccessToken(pdir string) (string, time.Time) {
	tokenPath := filepath.Join(pdir, ".gemini", "antigravity-cli", "antigravity-oauth-token")
	data, err := os.ReadFile(tokenPath)
	if err != nil {
		return "", time.Time{}
	}
	var outer struct {
		Token json.RawMessage `json:"token"`
	}
	if json.Unmarshal(data, &outer) != nil || len(outer.Token) == 0 {
		return "", time.Time{}
	}
	var inner struct {
		AccessToken string `json:"access_token"`
		Expiry      string `json:"expiry"`
	}
	if json.Unmarshal(outer.Token, &inner) != nil {
		var innerStr string
		if json.Unmarshal(outer.Token, &innerStr) == nil {
			_ = json.Unmarshal([]byte(innerStr), &inner)
		}
	}
	var exp time.Time
	if inner.Expiry != "" {
		if parsed, err := time.Parse(time.RFC3339Nano, inner.Expiry); err == nil {
			exp = parsed
		} else if parsed, err := time.Parse(time.RFC3339, inner.Expiry); err == nil {
			exp = parsed
		}
	}
	return strings.TrimSpace(inner.AccessToken), exp
}

func (h *Handler) refreshWorkerAccessToken(id, pdir string) string {
	mu := getWorkerRefreshLock(id)
	mu.Lock()
	defer mu.Unlock()

	if tok, exp := h.readWorkerAccessToken(pdir); tok != "" && (exp.IsZero() || time.Until(exp) > time.Minute) {
		return tok
	}

	if _, err := os.Stat(h.binPath); err != nil {
		return ""
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, h.binPath, "models")
	cmd.Dir = pdir
	cmd.Env = append(os.Environ(),
		fmt.Sprintf("HOME=%s", pdir),
		fmt.Sprintf("GEMINI_HOME=%s/.gemini", pdir),
		fmt.Sprintf("PATH=%s", os.Getenv("PATH")),
	)
	_ = cmd.Run()

	tok, _ := h.readWorkerAccessToken(pdir)
	return tok
}

func callCloudCodeEndpoint(ctx context.Context, accessToken, method string, target any) (int, error) {
	url := "https://daily-cloudcode-pa.googleapis.com/v1internal:" + method
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader([]byte(`{}`)))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "antigravity/1.5.18 linux/amd64")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return resp.StatusCode, fmt.Errorf("cloudcode %s HTTP %d", method, resp.StatusCode)
	}
	if err := json.NewDecoder(resp.Body).Decode(target); err != nil {
		return resp.StatusCode, err
	}
	return resp.StatusCode, nil
}

func (h *Handler) collectRealActivityMetrics(pdir string, now time.Time) (totalSteps, fiveHourSteps, weeklySteps int, totalTokens, fiveHourTokens, weeklyTokens int64) {
	brainDir := filepath.Join(pdir, ".gemini", "antigravity-cli", "brain")
	hasTranscriptTurns := false

	if entries, err := os.ReadDir(brainDir); err == nil {
		for _, e := range entries {
			if !e.IsDir() {
				continue
			}
			logPath := filepath.Join(brainDir, e.Name(), ".system_generated", "logs", "transcript.jsonl")
			f, err := os.Open(logPath)
			if err != nil {
				continue
			}
			sc := bufio.NewScanner(f)
			sc.Buffer(make([]byte, 64*1024), 4*1024*1024)
			for sc.Scan() {
				line := strings.TrimSpace(sc.Text())
				if line == "" {
					continue
				}
				var item struct {
					Type         string `json:"type"`
					CreatedAt    string `json:"created_at"`
					InputTokens  int64  `json:"input_tokens"`
					OutputTokens int64  `json:"output_tokens"`
					ThinkTokens  int64  `json:"thinking_tokens"`
				}
				if json.Unmarshal([]byte(line), &item) != nil {
					continue
				}
				ts := time.Time{}
				if item.CreatedAt != "" {
					if parsed, err := time.Parse(time.RFC3339Nano, item.CreatedAt); err == nil {
						ts = parsed
					} else if parsed, err := time.Parse(time.RFC3339, item.CreatedAt); err == nil {
						ts = parsed
					}
				}
				if item.Type == "USER_INPUT" || item.Type == "PLANNER_RESPONSE" {
					hasTranscriptTurns = true
					totalSteps++
					if !ts.IsZero() {
						diff := now.Sub(ts)
						if diff < 5*time.Hour {
							fiveHourSteps++
						}
						if diff < 7*24*time.Hour {
							weeklySteps++
						}
					}
				}
				tokSum := item.InputTokens + item.OutputTokens + item.ThinkTokens
				if tokSum > 0 {
					totalTokens += tokSum
					if !ts.IsZero() {
						diff := now.Sub(ts)
						if diff < 5*time.Hour {
							fiveHourTokens += tokSum
						}
						if diff < 7*24*time.Hour {
							weeklyTokens += tokSum
						}
					}
				}
			}
			_ = f.Close()
		}
	}

	if !hasTranscriptTurns {
		convDir := filepath.Join(pdir, ".gemini", "antigravity-cli", "conversations")
		if entries, err := os.ReadDir(convDir); err == nil {
			for _, e := range entries {
				if strings.HasSuffix(e.Name(), ".db") {
					if fi, err := e.Info(); err == nil {
						est := int(math.Round(float64(fi.Size()) / 8192.0))
						if est < 1 {
							est = 1
						}
						totalSteps += est
						diff := now.Sub(fi.ModTime())
						if diff < 5*time.Hour {
							fiveHourSteps += est
						}
						if diff < 7*24*time.Hour {
							weeklySteps += est
						}
					}
				}
			}
		}
	}

	return
}

func (h *Handler) GetUsage(id string) *WorkerUsage {
	return h.GetUsageFresh(id, false)
}

func (h *Handler) GetUsageFresh(id string, forceRefresh bool) *WorkerUsage {
	if !forceRefresh {
		usageCacheMu.RLock()
		if cached, ok := usageCache[id]; ok && time.Now().Before(cached.expiresAt) {
			usageCacheMu.RUnlock()
			return cached.usage
		}
		usageCacheMu.RUnlock()
	}

	w, err := h.GetWorker(id)
	if err != nil {
		return nil
	}
	pdir := h.GetProfileHome(id)
	now := time.Now()
	totalSteps, fiveHourSteps, weeklySteps, totalTokens, fiveHourTokens, weeklyTokens := h.collectRealActivityMetrics(pdir, now)

	res := &WorkerUsage{
		WorkerID:      id,
		Email:         w.Email,
		Authenticated: w.Authenticated,
		Source:        "unauthenticated",
		FetchedAt:     now.UTC().Format(time.RFC3339),
		Gemini: GeminiQuota{
			WeeklyReset:    "—",
			FiveHourReset:  "—",
			WeeklySteps:    weeklySteps,
			FiveHourSteps:  fiveHourSteps,
			TotalSteps:     totalSteps,
			WeeklyTokens:   weeklyTokens,
			FiveHourTokens: fiveHourTokens,
			TotalTokens:    totalTokens,
		},
		ClaudeGpt: ClaudeGptQuota{
			WeeklyReset:   "—",
			FiveHourReset: "—",
		},
	}

	if !w.Authenticated {
		usageCacheMu.Lock()
		usageCache[id] = cachedUsageEntry{usage: res, expiresAt: now.Add(30 * time.Second)}
		usageCacheMu.Unlock()
		return res
	}

	accessToken, expiry := h.readWorkerAccessToken(pdir)
	if accessToken == "" || (!expiry.IsZero() && now.After(expiry.Add(-1*time.Minute))) {
		if refreshed := h.refreshWorkerAccessToken(id, pdir); refreshed != "" {
			accessToken = refreshed
		}
	}

	if accessToken == "" {
		res.Source = "unavailable"
		res.Error = "OAuth token tidak valid"
		return res
	}

	type rawQuotaInfo struct {
		RemainingFraction float64 `json:"remainingFraction"`
		ResetTime         string  `json:"resetTime"`
	}
	type rawModelInfo struct {
		DisplayName   string       `json:"displayName"`
		ModelProvider string       `json:"modelProvider"`
		QuotaInfo     rawQuotaInfo `json:"quotaInfo"`
	}
	type fetchModelsResp struct {
		Models map[string]rawModelInfo `json:"models"`
	}
	type quotaSummaryResp struct {
		Groups []struct {
			Buckets []struct {
				BucketID          string  `json:"bucketId"`
				DisplayName       string  `json:"displayName"`
				Window            string  `json:"window"`
				ResetTime         string  `json:"resetTime"`
				RemainingFraction float64 `json:"remainingFraction"`
			} `json:"buckets"`
		} `json:"groups"`
	}

	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()

	var modelsData fetchModelsResp
	statusCode, fetchErr := callCloudCodeEndpoint(ctx, accessToken, "fetchAvailableModels", &modelsData)
	if statusCode == http.StatusUnauthorized {
		if refreshed := h.refreshWorkerAccessToken(id, pdir); refreshed != "" {
			accessToken = refreshed
			statusCode, fetchErr = callCloudCodeEndpoint(ctx, accessToken, "fetchAvailableModels", &modelsData)
		}
	}

	var summaryData quotaSummaryResp
	_, summaryErr := callCloudCodeEndpoint(ctx, accessToken, "retrieveUserQuotaSummary", &summaryData)

	if fetchErr != nil && summaryErr != nil {
		res.Source = "unavailable"
		res.Error = fetchErr.Error()
		usageCacheMu.Lock()
		usageCache[id] = cachedUsageEntry{usage: res, expiresAt: now.Add(20 * time.Second)}
		usageCacheMu.Unlock()
		return res
	}

	res.Source = "cloud_code"

	var modelDetails []ModelQuotaDetail
	hasGeminiQuota := false
	minGeminiFrac := 1.0
	geminiResetISO := ""

	for mid, m := range modelsData.Models {
		if strings.HasPrefix(mid, "tab_") {
			continue
		}
		frac := m.QuotaInfo.RemainingFraction
		if frac < 0 {
			frac = 0
		}
		if frac > 1 {
			frac = 1
		}
		pct := int(math.Round(frac * 100))
		disp := m.DisplayName
		if disp == "" {
			disp = mid
		}
		prov := "google"
		switch m.ModelProvider {
		case "MODEL_PROVIDER_ANTHROPIC":
			prov = "anthropic"
		case "MODEL_PROVIDER_OPENAI":
			prov = "openai"
		}
		modelDetails = append(modelDetails, ModelQuotaDetail{
			ID:          mid,
			DisplayName: disp,
			Provider:    prov,
			PercentLeft: intPtr(pct),
			Fraction:    frac,
			ResetTime:   m.QuotaInfo.ResetTime,
			ResetIn:     formatResetCountdown(m.QuotaInfo.ResetTime),
		})
		if prov == "google" {
			if !hasGeminiQuota || frac < minGeminiFrac {
				hasGeminiQuota = true
				minGeminiFrac = frac
				geminiResetISO = m.QuotaInfo.ResetTime
			} else if geminiResetISO == "" && m.QuotaInfo.ResetTime != "" {
				geminiResetISO = m.QuotaInfo.ResetTime
			}
		}
	}

	sort.Slice(modelDetails, func(i, j int) bool {
		return modelDetails[i].ID < modelDetails[j].ID
	})
	res.Models = modelDetails

	if hasGeminiQuota {
		pct := int(math.Round(minGeminiFrac * 100))
		countdown := formatResetCountdown(geminiResetISO)
		res.Gemini.FiveHourPercentLeft = intPtr(pct)
		res.Gemini.WeeklyPercentLeft = intPtr(pct)
		if t, err := time.Parse(time.RFC3339, geminiResetISO); err == nil && time.Until(t) <= 6*time.Hour {
			res.Gemini.FiveHourReset = countdown
			res.Gemini.WeeklyReset = "Pool aktif"
		} else {
			res.Gemini.WeeklyReset = countdown
			res.Gemini.FiveHourReset = "Pool aktif"
		}
	}

	for _, g := range summaryData.Groups {
		for _, b := range g.Buckets {
			pct := int(math.Round(b.RemainingFraction * 100))
			if pct < 0 {
				pct = 0
			}
			if pct > 100 {
				pct = 100
			}
			countdown := formatResetCountdown(b.ResetTime)
			if b.Window == "weekly" || b.BucketID == "3p-weekly" {
				res.ClaudeGpt.WeeklyPercentLeft = intPtr(pct)
				if countdown != "—" {
					res.ClaudeGpt.WeeklyReset = countdown
				} else {
					res.ClaudeGpt.WeeklyReset = "Mingguan"
				}
			} else if b.Window == "5h" || b.BucketID == "3p-5h" {
				res.ClaudeGpt.FiveHourPercentLeft = intPtr(pct)
				if countdown != "—" {
					res.ClaudeGpt.FiveHourReset = countdown
				} else {
					res.ClaudeGpt.FiveHourReset = "5 Jam"
				}
			}
		}
	}

	usageCacheMu.Lock()
	usageCache[id] = cachedUsageEntry{usage: res, expiresAt: now.Add(45 * time.Second)}
	usageCacheMu.Unlock()
	return res
}

func (h *Handler) HandleUsage(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	forceRefresh := r.URL.Query().Get("refresh") == "1"
	u := h.GetUsageFresh(id, forceRefresh)
	if u == nil {
		auth.WriteError(w, http.StatusNotFound, "Worker not found")
		return
	}
	auth.WriteJSON(w, http.StatusOK, u)
}
