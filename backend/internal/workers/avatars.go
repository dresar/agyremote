package workers

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"agyremote/internal/auth"
)

const (
	avatarCacheTTL      = 2 * time.Minute
	avatarErrorRetryTTL = 45 * time.Second
)

var userinfoEndpoint = "https://openidconnect.googleapis.com/v1/userinfo"

type avatarEntry struct {
	email     string
	picture   string
	fetchedAt time.Time
}

func (h *Handler) StartBackgroundSync() {
	h.autoAvatarRefresh = true
	go h.warmupAvatars(false)
	go h.watchWorkerChanges()
}

func (h *Handler) clearWorkerAvatar(id string) {
	h.avatarLock.Lock()
	delete(h.avatarCache, id)
	h.avatarLock.Unlock()
}

func (h *Handler) InvalidateAvatars() {
	h.avatarLock.Lock()
	for id, entry := range h.avatarCache {
		entry.fetchedAt = time.Time{}
		h.avatarCache[id] = entry
	}
	h.avatarLock.Unlock()
}

func (h *Handler) notifyWorkersChanged(workerID string) {
	payload, err := json.Marshal(map[string]any{
		"type":     "workers_changed",
		"workerId": workerID,
		"ts":       time.Now().UnixMilli(),
	})
	if err != nil {
		return
	}
	msg := string(payload)
	h.eventMu.Lock()
	for ch := range h.eventSubs {
		select {
		case ch <- msg:
		default:
		}
	}
	h.eventMu.Unlock()
}

func (h *Handler) HandleWorkersStream(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		auth.WriteError(w, http.StatusInternalServerError, "Streaming unsupported")
		return
	}

	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)

	ch := make(chan string, 16)
	h.eventMu.Lock()
	h.eventSubs[ch] = struct{}{}
	h.eventMu.Unlock()

	defer func() {
		h.eventMu.Lock()
		delete(h.eventSubs, ch)
		h.eventMu.Unlock()
	}()

	initPayload, _ := json.Marshal(map[string]any{
		"type": "connected",
		"ts":   time.Now().UnixMilli(),
	})
	fmt.Fprintf(w, "data: %s\n\n", initPayload)
	flusher.Flush()

	pingTicker := time.NewTicker(20 * time.Second)
	defer pingTicker.Stop()

	ctx := r.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case msg := <-ch:
			fmt.Fprintf(w, "data: %s\n\n", msg)
			flusher.Flush()
		case <-pingTicker.C:
			pingPayload, _ := json.Marshal(map[string]any{
				"type": "heartbeat",
				"ts":   time.Now().UnixMilli(),
			})
			fmt.Fprintf(w, "data: %s\n\n", pingPayload)
			flusher.Flush()
		}
	}
}

func (h *Handler) fetchGooglePicture(ctx context.Context, accessToken string) (string, int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, userinfoEndpoint, nil)
	if err != nil {
		return "", 0, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return "", 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", resp.StatusCode, fmt.Errorf("userinfo HTTP %d", resp.StatusCode)
	}

	var payload struct {
		Picture string `json:"picture"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return "", resp.StatusCode, err
	}
	return strings.TrimSpace(payload.Picture), resp.StatusCode, nil
}

func (h *Handler) forceRefreshTokenCLI(id, pdir string) string {
	if _, err := os.Stat(h.binPath); err != nil {
		return ""
	}
	mu := getWorkerRefreshLock(id)
	mu.Lock()
	defer mu.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, h.binPath, "models")
	cmd.Dir = pdir
	cmd.Env = h.isolatedEnv(pdir)
	_ = cmd.Run()

	tok, _ := h.readWorkerAccessToken(pdir)
	return tok
}

func (h *Handler) readWorkerEmailAndAuth(pdir string) (string, bool) {
	tokPath := filepath.Join(pdir, ".gemini", "antigravity-cli", "antigravity-oauth-token")
	data, err := os.ReadFile(tokPath)
	if err != nil {
		return "", false
	}
	var tok struct {
		Token struct {
			RefreshToken string `json:"refresh_token"`
			Email        string `json:"email"`
		} `json:"token"`
		IDTokenEmail string `json:"id_token_email"`
		RefreshToken string `json:"refresh_token"`
	}
	if json.Unmarshal(data, &tok) != nil {
		return "", false
	}
	email := strings.TrimSpace(tok.IDTokenEmail)
	if email == "" {
		email = strings.TrimSpace(tok.Token.Email)
	}
	if email == "" || email == "unknown" || email == "-" {
		return "", false
	}
	return email, true
}

func (h *Handler) refreshWorkerAvatarSync(id, pdir, email string, forceCLI bool) string {
	if email == "" || email == "-" {
		h.clearWorkerAvatar(id)
		return ""
	}

	tok, exp := h.readWorkerAccessToken(pdir)
	if forceCLI {
		tok = h.forceRefreshTokenCLI(id, pdir)
	} else if tok == "" || (!exp.IsZero() && time.Until(exp) <= time.Minute) {
		if h.autoAvatarRefresh {
			tok = h.refreshWorkerAccessToken(id, pdir)
		}
	}

	var pic string
	var status int
	var fetchErr error

	if tok != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
		pic, status, fetchErr = h.fetchGooglePicture(ctx, tok)
		cancel()

		if status == http.StatusUnauthorized && !forceCLI && h.autoAvatarRefresh {
			if freshTok := h.forceRefreshTokenCLI(id, pdir); freshTok != "" {
				ctx2, cancel2 := context.WithTimeout(context.Background(), 6*time.Second)
				pic, status, fetchErr = h.fetchGooglePicture(ctx2, freshTok)
				cancel2()
			}
		}
	}

	h.avatarLock.Lock()
	prev, hadPrev := h.avatarCache[id]
	if fetchErr == nil && status == http.StatusOK {
		h.avatarCache[id] = avatarEntry{
			email:     email,
			picture:   pic,
			fetchedAt: time.Now(),
		}
		h.avatarLock.Unlock()
		if !hadPrev || prev.email != email || prev.picture != pic {
			h.notifyWorkersChanged(id)
		}
		return pic
	}

	preservedPic := ""
	if hadPrev && prev.email == email {
		preservedPic = prev.picture
	}
	h.avatarCache[id] = avatarEntry{
		email:     email,
		picture:   preservedPic,
		fetchedAt: time.Now().Add(-(avatarCacheTTL - avatarErrorRetryTTL)),
	}
	h.avatarLock.Unlock()
	return preservedPic
}

func (h *Handler) triggerAvatarRefresh(id, pdir, email string, forceCLI bool) {
	if !h.autoAvatarRefresh || email == "" || email == "-" {
		return
	}
	if _, loaded := h.avatarInFlight.LoadOrStore(id, struct{}{}); loaded {
		return
	}
	go func() {
		defer h.avatarInFlight.Delete(id)
		h.avatarSem <- struct{}{}
		defer func() { <-h.avatarSem }()
		h.refreshWorkerAvatarSync(id, pdir, email, forceCLI)
	}()
}

func (h *Handler) resolveWorkerAvatar(id, pdir, email, fallbackPic string) *string {
	if email == "" || email == "-" {
		h.clearWorkerAvatar(id)
		return nil
	}

	h.avatarLock.RLock()
	entry, ok := h.avatarCache[id]
	h.avatarLock.RUnlock()

	if ok && entry.email != email {
		h.clearWorkerAvatar(id)
		ok = false
	}

	if ok {
		if time.Since(entry.fetchedAt) >= avatarCacheTTL {
			h.triggerAvatarRefresh(id, pdir, email, false)
		}
		if entry.picture != "" {
			pic := entry.picture
			return &pic
		}
		if fallbackPic != "" {
			pic := fallbackPic
			return &pic
		}
		return nil
	}

	if h.autoAvatarRefresh {
		tok, exp := h.readWorkerAccessToken(pdir)
		if tok != "" && (exp.IsZero() || time.Until(exp) > time.Minute) {
			if pic := h.refreshWorkerAvatarSync(id, pdir, email, false); pic != "" {
				return &pic
			}
		} else {
			h.triggerAvatarRefresh(id, pdir, email, false)
		}
	}

	if fallbackPic != "" {
		pic := fallbackPic
		return &pic
	}
	return nil
}

func (h *Handler) refreshWorkerAvatarNow(id string) {
	pdir := h.GetProfileHome(id)
	email, ok := h.readWorkerEmailAndAuth(pdir)
	if !ok {
		h.clearWorkerAvatar(id)
		return
	}
	h.refreshWorkerAvatarSync(id, pdir, email, false)
}

func (h *Handler) warmupAvatars(force bool) {
	if !h.autoAvatarRefresh {
		return
	}
	if !h.warmupRunning.CompareAndSwap(false, true) {
		return
	}
	defer h.warmupRunning.Store(false)

	ids := h.DiscoverWorkerIDs()
	var wg sync.WaitGroup
	for _, id := range ids {
		pdir := h.GetProfileHome(id)
		email, ok := h.readWorkerEmailAndAuth(pdir)
		if !ok {
			h.clearWorkerAvatar(id)
			continue
		}
		if !force {
			h.avatarLock.RLock()
			entry, exists := h.avatarCache[id]
			h.avatarLock.RUnlock()
			if exists && entry.email == email && time.Since(entry.fetchedAt) < avatarCacheTTL {
				continue
			}
		}
		wg.Add(1)
		go func(wid, wpdir, wemail string) {
			defer wg.Done()
			if _, loaded := h.avatarInFlight.LoadOrStore(wid, struct{}{}); loaded {
				return
			}
			defer h.avatarInFlight.Delete(wid)
			h.avatarSem <- struct{}{}
			defer func() { <-h.avatarSem }()
			h.refreshWorkerAvatarSync(wid, wpdir, wemail, false)
		}(id, pdir, email)
	}
	wg.Wait()
}

func (h *Handler) buildWorkerFingerprint() (string, map[string]int64) {
	ids := h.DiscoverWorkerIDs()
	var sb strings.Builder
	tokMtimes := make(map[string]int64, len(ids))
	for _, id := range ids {
		pdir := h.GetProfileHome(id)
		daemon := h.IsDaemonRunning(id)
		_, active := activeSessions.Load(id)
		var cfgMtime, tokMtime int64
		if fi, err := os.Stat(filepath.Join(pdir, ".gemini", "config", "config.json")); err == nil {
			cfgMtime = fi.ModTime().UnixNano()
		}
		if fi, err := os.Stat(filepath.Join(pdir, ".gemini", "antigravity-cli", "antigravity-oauth-token")); err == nil {
			tokMtime = fi.ModTime().UnixNano()
		}
		tokMtimes[id] = tokMtime
		h.avatarLock.RLock()
		av := h.avatarCache[id]
		h.avatarLock.RUnlock()
		fmt.Fprintf(&sb, "%s:%t:%d:%t:%d:%d:%s;", id, daemon.Running, daemon.PID, active, cfgMtime, tokMtime, av.picture)
	}
	return sb.String(), tokMtimes
}

func (h *Handler) watchWorkerChanges() {
	lastFP, lastTokMtimes := h.buildWorkerFingerprint()
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()

	ticks := 0
	for range ticker.C {
		ticks++
		fp, tokMtimes := h.buildWorkerFingerprint()
		if fp != lastFP {
			for id, mt := range tokMtimes {
				if prevMt, ok := lastTokMtimes[id]; !ok || prevMt != mt {
					pdir := h.GetProfileHome(id)
					if email, authOK := h.readWorkerEmailAndAuth(pdir); authOK {
						h.avatarLock.RLock()
						entry, hasEntry := h.avatarCache[id]
						h.avatarLock.RUnlock()
						if !hasEntry || entry.email != email || time.Since(entry.fetchedAt) > 15*time.Second {
							h.triggerAvatarRefresh(id, pdir, email, false)
						}
					} else {
						h.clearWorkerAvatar(id)
					}
				}
			}
			lastFP = fp
			lastTokMtimes = tokMtimes
			h.notifyWorkersChanged("")
		}
		if ticks%90 == 0 {
			go h.warmupAvatars(false)
		}
	}
}
