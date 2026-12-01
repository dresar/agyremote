package workers

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"agyremote/internal/auth"
)

type CreateWorkerRequest struct {
	ID           string `json:"id"`
	Hostname     string `json:"hostname"`
	DefaultModel string `json:"defaultModel"`
	Mode         string `json:"mode"`
	Effort       string `json:"effort"`
	AutoExecute  *bool  `json:"autoExecute"`
	Rules        string `json:"rules"`
}

type CloneWorkerRequest struct {
	TargetID    string `json:"targetId"`
	Hostname    string `json:"hostname"`
	IncludeAuth bool   `json:"includeAuth"`
	CopySkills  *bool  `json:"copySkills"`
	CopyPlugins *bool  `json:"copyPlugins"`
	CopyMcp     *bool  `json:"copyMcp"`
	CopyRules   *bool  `json:"copyRules"`
	AutoExecute *bool  `json:"autoExecute"`
}

type McpServerItem struct {
	Name    string            `json:"name"`
	Type    string            `json:"type"`
	Enabled bool              `json:"enabled"`
	Target  string            `json:"target"`
	Args    []string          `json:"args,omitempty"`
	Env     map[string]string `json:"env,omitempty"`
	Headers map[string]string `json:"headers,omitempty"`
}

type PluginItem struct {
	Name    string   `json:"name"`
	Enabled bool     `json:"enabled"`
	Version string   `json:"version,omitempty"`
	Source  string   `json:"source,omitempty"`
	Path    string   `json:"path,omitempty"`
	Skills  []string `json:"skills,omitempty"`
	Agents  []string `json:"agents,omitempty"`
}

type RuleScopeEntry struct {
	Scope    string `json:"scope"`
	Title    string `json:"title"`
	Type     string `json:"type"`
	Path     string `json:"path"`
	Content  string `json:"content"`
	WorkerID string `json:"workerId,omitempty"`
}

func defaultHostnameForID(id string) string {
	if n, ok := parseWorkerNum(id); ok {
		return fmt.Sprintf("eka-%d", n)
	}
	return id
}

func (h *Handler) isolatedEnv(pdir string) []string {
	return append(os.Environ(),
		fmt.Sprintf("HOME=%s", pdir),
		fmt.Sprintf("GEMINI_HOME=%s/.gemini", pdir),
		fmt.Sprintf("PATH=/opt/data/tools/go/bin:/opt/data/home/.local/bin:%s", os.Getenv("PATH")),
	)
}

func (h *Handler) runWorkerCLI(ctx context.Context, id string, timeout time.Duration, args ...string) ([]byte, error) {
	pdir := h.GetProfileHome(id)
	execCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	cmd := exec.CommandContext(execCtx, h.binPath, args...)
	cmd.Dir = pdir
	cmd.Env = h.isolatedEnv(pdir)
	return cmd.CombinedOutput()
}

func (h *Handler) linkLegacyAccount(id string) {
	if n, ok := parseWorkerNum(id); ok {
		accPath := filepath.Join(h.profilesRoot, fmt.Sprintf("account%d", n))
		if _, err := os.Lstat(accPath); os.IsNotExist(err) {
			_ = os.Symlink(id, accPath)
		}
	}
}

func writeJSONFile(path string, v any) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, append(data, '\n'), 0644)
}

func copyFileContent(src, dst string, mode os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	if err := os.MkdirAll(filepath.Dir(dst), 0755); err != nil {
		return err
	}
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode)
	if err != nil {
		return err
	}
	defer out.Close()
	_, err = io.Copy(out, in)
	return err
}

func copyDirRecursive(src, dst string) error {
	fi, err := os.Stat(src)
	if err != nil || !fi.IsDir() {
		return nil
	}
	if err := os.MkdirAll(dst, 0755); err != nil {
		return err
	}
	entries, err := os.ReadDir(src)
	if err != nil {
		return err
	}
	for _, e := range entries {
		sPath := filepath.Join(src, e.Name())
		dPath := filepath.Join(dst, e.Name())
		info, err := os.Stat(sPath)
		if err != nil {
			continue
		}
		if info.IsDir() {
			if err := copyDirRecursive(sPath, dPath); err != nil {
				return err
			}
		} else {
			_ = copyFileContent(sPath, dPath, info.Mode().Perm())
		}
	}
	return nil
}

func defaultWorkerConfig(hostname, model, mode, effort string) map[string]any {
	if model == "" {
		model = "gemini-4-hydrogen-high"
	}
	if mode == "" {
		mode = "auto"
	}
	if effort == "" {
		effort = "high"
	}
	return map[string]any{
		"permissions": map[string]any{
			"allowAllTools":    true,
			"autoApprove":      true,
			"dangerouslySkip":  true,
			"skipConfirmation": true,
		},
		"userSettings": map[string]any{
			"allowDangerousCommands":             true,
			"autoApproveAllTools":                true,
			"autoApproveTools":                   true,
			"bypassPermissions":                  true,
			"cliRemoteControlHostname":           hostname,
			"defaultModel":                       model,
			"effort":                             effort,
			"enableNotificationsForSpecialEvents": false,
			"fullAccess":                         true,
			"mode":                               mode,
			"skipPermissionPrompts":              true,
			"turboMode":                          true,
		},
	}
}

func defaultWorkerRules(id string) string {
	return fmt.Sprintf("# %s Worker\n\n- Eksekusi tugas langsung secara mandiri tanpa meminta konfirmasi atau bertanya ulang di tengah jalan.\n- Patuhi standar NOKOMEN (zero comments in code).\n- Gunakan standard library terlebih dahulu dan perubahan minimal.\n- Verifikasi hasil build/test sebelum melaporkan selesai.\n", strings.ToUpper(id))
}

func mergeAllowRules(existing any, autoExec bool) []string {
	defaults := []string{"command(*)", "mcp(*)"}
	set := make(map[string]bool)
	var out []string
	if arr, ok := existing.([]any); ok {
		for _, v := range arr {
			if s, ok := v.(string); ok && s != "" && !set[s] {
				if !autoExec && (s == "command(*)" || s == "mcp(*)") {
					continue
				}
				set[s] = true
				out = append(out, s)
			}
		}
	} else if arr, ok := existing.([]string); ok {
		for _, s := range arr {
			if s != "" && !set[s] {
				if !autoExec && (s == "command(*)" || s == "mcp(*)") {
					continue
				}
				set[s] = true
				out = append(out, s)
			}
		}
	}
	if autoExec {
		for _, d := range defaults {
			if !set[d] {
				set[d] = true
				out = append(out, d)
			}
		}
	}
	if out == nil {
		out = []string{}
	}
	return out
}

func syncWorkerExecutionFiles(pdir, model, mode, effort string, autoExec bool, turbo bool) {
	cliDir := filepath.Join(pdir, ".gemini", "antigravity-cli")
	_ = os.MkdirAll(cliDir, 0755)

	cliSettingsPath := filepath.Join(cliDir, "settings.json")
	cliSettings := map[string]any{}
	if data, err := os.ReadFile(cliSettingsPath); err == nil {
		_ = json.Unmarshal(data, &cliSettings)
	}
	if model != "" {
		cliSettings["model"] = model
	}
	if mode != "" {
		cliSettings["mode"] = mode
	}
	if effort != "" {
		cliSettings["effort"] = effort
	}
	if autoExec {
		cliSettings["toolPermission"] = "always-proceed"
		cliSettings["artifactReviewPolicy"] = "always-proceed"
		cliSettings["allowNonWorkspaceAccess"] = true
		cliSettings["enableTerminalSandbox"] = false
		cliSettings["trustedWorkspaces"] = []string{"/opt/data", "/"}
	} else {
		cliSettings["toolPermission"] = "ask"
		cliSettings["artifactReviewPolicy"] = "ask"
		cliSettings["allowNonWorkspaceAccess"] = false
	}
	cliSettings["turboMode"] = turbo

	var cliPermAllow any
	if pMap, ok := cliSettings["permissions"].(map[string]any); ok {
		cliPermAllow = pMap["allow"]
	}
	cliSettings["permissions"] = map[string]any{
		"allow": mergeAllowRules(cliPermAllow, autoExec),
	}
	_ = writeJSONFile(cliSettingsPath, cliSettings)

	gemSettingsPath := filepath.Join(pdir, ".gemini", "settings.json")
	gemSettings := map[string]any{}
	if data, err := os.ReadFile(gemSettingsPath); err == nil {
		_ = json.Unmarshal(data, &gemSettings)
	}
	var gemPermAllow any
	if pMap, ok := gemSettings["permissions"].(map[string]any); ok {
		gemPermAllow = pMap["allow"]
	}
	gemSettings["permissions"] = map[string]any{
		"allow": mergeAllowRules(gemPermAllow, autoExec),
	}
	if _, ok := gemSettings["mcpServers"]; !ok {
		gemSettings["mcpServers"] = map[string]any{}
	}
	_ = writeJSONFile(gemSettingsPath, gemSettings)

	trustedPath := filepath.Join(pdir, ".gemini", "trustedFolders.json")
	if autoExec {
		_ = writeJSONFile(trustedPath, map[string]string{
			"/opt/data": "TRUST_FOLDER",
			"/":         "TRUST_FOLDER",
		})
	} else {
		_ = os.WriteFile(trustedPath, []byte("[]\n"), 0600)
	}
}

func (h *Handler) CreateWorker(req CreateWorkerRequest) (*WorkerProfile, int, string) {
	id := strings.ToLower(strings.TrimSpace(req.ID))
	if id == "" {
		id = h.NextAvailableWorkerID()
	}
	if code, msg := ValidateWorkerID(id); code != 0 {
		return nil, code, msg
	}
	if h.ProfileExists(id) {
		return nil, http.StatusConflict, fmt.Sprintf("Worker %s sudah ada", id)
	}

	hostname := strings.TrimSpace(req.Hostname)
	if hostname == "" {
		hostname = defaultHostnameForID(id)
	}

	pdir := filepath.Join(h.profilesRoot, id)
	cfgDir := filepath.Join(pdir, ".gemini", "config")
	cliDir := filepath.Join(pdir, ".gemini", "antigravity-cli")
	extDir := filepath.Join(pdir, ".gemini", "extensions")
	skillsDir := filepath.Join(cfgDir, "skills")
	pluginsDir := filepath.Join(cfgDir, "plugins")

	for _, d := range []string{skillsDir, pluginsDir, cliDir, extDir} {
		if err := os.MkdirAll(d, 0755); err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
	}

	autoExec := req.AutoExecute == nil || *req.AutoExecute
	model := strings.TrimSpace(req.DefaultModel)
	if model == "" {
		model = "gemini-4-hydrogen-high"
	}
	mode := strings.TrimSpace(req.Mode)
	if mode == "" {
		mode = "auto"
	}
	effort := strings.TrimSpace(req.Effort)
	if effort == "" {
		effort = "high"
	}

	cfg := defaultWorkerConfig(hostname, model, mode, effort)
	if !autoExec {
		cfg["permissions"] = map[string]any{
			"allowAllTools":    false,
			"autoApprove":      false,
			"dangerouslySkip":  false,
			"skipConfirmation": false,
		}
		if us, ok := cfg["userSettings"].(map[string]any); ok {
			us["autoExecuteNoAsk"] = false
			us["autoApproveAllTools"] = false
			us["autoApproveTools"] = false
			us["bypassPermissions"] = false
			us["fullAccess"] = false
			us["skipPermissionPrompts"] = false
			us["turboMode"] = false
		}
	} else if us, ok := cfg["userSettings"].(map[string]any); ok {
		us["autoExecuteNoAsk"] = true
	}

	if err := writeJSONFile(filepath.Join(cfgDir, "config.json"), cfg); err != nil {
		return nil, http.StatusInternalServerError, err.Error()
	}
	_ = writeJSONFile(filepath.Join(cfgDir, "mcp_config.json"), map[string]any{"mcpServers": map[string]any{}})
	syncWorkerExecutionFiles(pdir, model, mode, effort, autoExec, autoExec)
	_ = os.WriteFile(filepath.Join(pdir, ".gemini", "extension_integrity.json"), []byte("{}\n"), 0600)

	rulesText := strings.TrimSpace(req.Rules)
	if rulesText == "" {
		rulesText = defaultWorkerRules(id)
	}
	_ = os.WriteFile(filepath.Join(cfgDir, "GEMINI.md"), []byte(rulesText+"\n"), 0644)
	_ = os.WriteFile(filepath.Join(pdir, ".gemini", "GEMINI.md"), []byte(rulesText+"\n"), 0644)

	h.linkLegacyAccount(id)

	w, err := h.GetWorker(id)
	if err != nil {
		return nil, http.StatusInternalServerError, err.Error()
	}
	return w, http.StatusCreated, ""
}

func (h *Handler) CloneWorker(sourceID string, req CloneWorkerRequest) (*WorkerProfile, int, string) {
	if code, msg := ValidateWorkerID(sourceID); code != 0 {
		return nil, code, msg
	}
	if !h.ProfileExists(sourceID) {
		return nil, http.StatusNotFound, "Source worker profile not found"
	}

	targetID := strings.ToLower(strings.TrimSpace(req.TargetID))
	if targetID == "" {
		targetID = h.NextAvailableWorkerID()
	}
	if code, msg := ValidateWorkerID(targetID); code != 0 {
		return nil, code, msg
	}
	if h.ProfileExists(targetID) {
		return nil, http.StatusConflict, fmt.Sprintf("Worker %s sudah ada", targetID)
	}

	hostname := strings.TrimSpace(req.Hostname)
	if hostname == "" {
		hostname = defaultHostnameForID(targetID)
	}

	srcDir := h.GetProfileHome(sourceID)
	dstDir := filepath.Join(h.profilesRoot, targetID)
	srcCfgDir := filepath.Join(srcDir, ".gemini", "config")
	dstCfgDir := filepath.Join(dstDir, ".gemini", "config")
	dstCliDir := filepath.Join(dstDir, ".gemini", "antigravity-cli")

	for _, d := range []string{filepath.Join(dstCfgDir, "skills"), filepath.Join(dstCfgDir, "plugins"), dstCliDir, filepath.Join(dstDir, ".gemini", "extensions")} {
		if err := os.MkdirAll(d, 0755); err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
	}

	cfg := defaultWorkerConfig(hostname, "", "", "")
	if rawCfg, err := os.ReadFile(filepath.Join(srcCfgDir, "config.json")); err == nil {
		var parsed map[string]any
		if json.Unmarshal(rawCfg, &parsed) == nil {
			if us, ok := parsed["userSettings"].(map[string]any); ok {
				us["cliRemoteControlHostname"] = hostname
				parsed["userSettings"] = us
			} else {
				parsed["userSettings"] = map[string]any{"cliRemoteControlHostname": hostname}
			}
			cfg = parsed
		}
	}
	if err := writeJSONFile(filepath.Join(dstCfgDir, "config.json"), cfg); err != nil {
		return nil, http.StatusInternalServerError, err.Error()
	}

	copySkills := req.CopySkills == nil || *req.CopySkills
	copyPlugins := req.CopyPlugins == nil || *req.CopyPlugins
	copyMcp := req.CopyMcp == nil || *req.CopyMcp
	copyRules := req.CopyRules == nil || *req.CopyRules

	if copyRules {
		if err := copyFileContent(filepath.Join(srcCfgDir, "GEMINI.md"), filepath.Join(dstCfgDir, "GEMINI.md"), 0644); err != nil {
			_ = os.WriteFile(filepath.Join(dstCfgDir, "GEMINI.md"), []byte(defaultWorkerRules(targetID)), 0644)
		}
	} else {
		_ = os.WriteFile(filepath.Join(dstCfgDir, "GEMINI.md"), []byte(defaultWorkerRules(targetID)), 0644)
	}

	if copyMcp {
		if err := copyFileContent(filepath.Join(srcCfgDir, "mcp_config.json"), filepath.Join(dstCfgDir, "mcp_config.json"), 0644); err != nil {
			_ = writeJSONFile(filepath.Join(dstCfgDir, "mcp_config.json"), map[string]any{"mcpServers": map[string]any{}})
		}
		if err := copyFileContent(filepath.Join(srcDir, ".gemini", "settings.json"), filepath.Join(dstDir, ".gemini", "settings.json"), 0644); err != nil {
			_ = writeJSONFile(filepath.Join(dstDir, ".gemini", "settings.json"), map[string]any{"permissions": map[string]any{"allow": []string{}}, "mcpServers": map[string]any{}})
		}
	} else {
		_ = writeJSONFile(filepath.Join(dstCfgDir, "mcp_config.json"), map[string]any{"mcpServers": map[string]any{}})
		_ = writeJSONFile(filepath.Join(dstDir, ".gemini", "settings.json"), map[string]any{"permissions": map[string]any{"allow": []string{}}, "mcpServers": map[string]any{}})
	}

	if copySkills {
		_ = copyDirRecursive(filepath.Join(srcCfgDir, "skills"), filepath.Join(dstCfgDir, "skills"))
	}
	if copyPlugins {
		_ = copyDirRecursive(filepath.Join(srcCfgDir, "plugins"), filepath.Join(dstCfgDir, "plugins"))
		_ = copyFileContent(filepath.Join(srcCfgDir, "import_manifest.json"), filepath.Join(dstCfgDir, "import_manifest.json"), 0644)
		_ = copyDirRecursive(filepath.Join(srcDir, ".gemini", "extensions"), filepath.Join(dstDir, ".gemini", "extensions"))
		_ = copyDirRecursive(filepath.Join(srcDir, ".gemini", "installed-repos"), filepath.Join(dstDir, ".gemini", "installed-repos"))
	}

	_ = copyFileContent(filepath.Join(srcDir, ".gemini", ".env"), filepath.Join(dstDir, ".gemini", ".env"), 0644)
	_ = copyFileContent(filepath.Join(srcDir, ".gemini", "antigravity-cli", "settings.json"), filepath.Join(dstCliDir, "settings.json"), 0644)
	if err := copyFileContent(filepath.Join(srcDir, ".gemini", "extension_integrity.json"), filepath.Join(dstDir, ".gemini", "extension_integrity.json"), 0600); err != nil {
		_ = os.WriteFile(filepath.Join(dstDir, ".gemini", "extension_integrity.json"), []byte("{}\n"), 0600)
	}

	autoExec := req.AutoExecute == nil || *req.AutoExecute
	us, _ := cfg["userSettings"].(map[string]any)
	cModel, _ := us["defaultModel"].(string)
	cMode, _ := us["mode"].(string)
	cEffort, _ := us["effort"].(string)
	if cMode == "" {
		cMode = "auto"
	}
	if cEffort == "" {
		cEffort = "high"
	}
	if autoExec {
		cfg["permissions"] = map[string]any{
			"allowAllTools":    true,
			"autoApprove":      true,
			"dangerouslySkip":  true,
			"skipConfirmation": true,
		}
		if us == nil {
			us = map[string]any{}
		}
		us["autoExecuteNoAsk"] = true
		us["allowDangerousCommands"] = true
		us["autoApproveAllTools"] = true
		us["autoApproveTools"] = true
		us["bypassPermissions"] = true
		us["fullAccess"] = true
		us["skipPermissionPrompts"] = true
		us["turboMode"] = true
		us["mode"] = cMode
		cfg["userSettings"] = us
		_ = writeJSONFile(filepath.Join(dstCfgDir, "config.json"), cfg)
	}
	syncWorkerExecutionFiles(dstDir, cModel, cMode, cEffort, autoExec, autoExec)
	if autoExec {
		dstRulesPath := filepath.Join(dstCfgDir, "GEMINI.md")
		if rData, err := os.ReadFile(dstRulesPath); err == nil {
			txt := string(rData)
			if !strings.Contains(txt, "tanpa meminta konfirmasi") && !strings.Contains(txt, "AUTO-EXECUTE") {
				txt = strings.TrimRight(txt, "\n") + "\n\n## AUTO-EXECUTE\n- Eksekusi tugas langsung hingga tuntas tanpa meminta konfirmasi atau bertanya ulang.\n"
				_ = os.WriteFile(dstRulesPath, []byte(txt), 0644)
			}
		}
		_ = copyFileContent(dstRulesPath, filepath.Join(dstDir, ".gemini", "GEMINI.md"), 0644)
	}

	if req.IncludeAuth {
		_ = copyFileContent(
			filepath.Join(srcDir, ".gemini", "antigravity-cli", "antigravity-oauth-token"),
			filepath.Join(dstCliDir, "antigravity-oauth-token"),
			0600,
		)
	}

	h.linkLegacyAccount(targetID)

	w, err := h.GetWorker(targetID)
	if err != nil {
		return nil, http.StatusInternalServerError, err.Error()
	}
	return w, http.StatusCreated, ""
}

func (h *Handler) DeleteWorker(id string, force bool) (int, string) {
	if code, msg := ValidateWorkerID(id); code != 0 {
		return code, msg
	}
	if id == "agy01" {
		return http.StatusForbidden, "Worker utama agy01 tidak dapat dihapus"
	}
	if !h.ProfileExists(id) {
		return http.StatusNotFound, "Worker profile not found"
	}

	w, _ := h.GetWorker(id)
	if w != nil && !force {
		for _, t := range w.ActiveTasks {
			if t.Name != "Daemon Server" {
				return http.StatusConflict, "Worker sedang menjalankan tugas aktif"
			}
		}
	}

	_, _ = h.StopDaemon(id)
	if w != nil && force {
		for _, t := range w.ActiveTasks {
			if t.PID > 0 {
				_ = syscall.Kill(t.PID, syscall.SIGTERM)
			}
		}
	}

	_ = h.LogoutWorker(id)

	pdir := h.GetProfileHome(id)
	cleanRoot := filepath.Clean(h.profilesRoot)
	realTarget, err := filepath.EvalSymlinks(pdir)
	if err != nil {
		realTarget = filepath.Clean(pdir)
	}

	if filepath.Dir(realTarget) != cleanRoot || realTarget == cleanRoot {
		return http.StatusForbidden, "Target path outside profiles root"
	}

	if entries, err := os.ReadDir(cleanRoot); err == nil {
		for _, e := range entries {
			if e.Type()&os.ModeSymlink != 0 {
				linkPath := filepath.Join(cleanRoot, e.Name())
				if resolved, rErr := filepath.EvalSymlinks(linkPath); rErr == nil && resolved == realTarget {
					_ = os.Remove(linkPath)
				}
			}
		}
	}

	directPath := filepath.Join(cleanRoot, id)
	if info, lErr := os.Lstat(directPath); lErr == nil && info.Mode()&os.ModeSymlink != 0 {
		_ = os.Remove(directPath)
	}

	if err := os.RemoveAll(realTarget); err != nil {
		return http.StatusInternalServerError, err.Error()
	}
	return http.StatusOK, ""
}

func (h *Handler) HandleCreateWorker(w http.ResponseWriter, r *http.Request) {
	var req CreateWorkerRequest
	if r.Body != nil {
		_ = json.NewDecoder(r.Body).Decode(&req)
	}
	worker, code, msg := h.CreateWorker(req)
	if code != http.StatusCreated {
		auth.WriteError(w, code, msg)
		return
	}
	h.notifyWorkersChanged(worker.ID)
	auth.WriteJSON(w, http.StatusCreated, map[string]any{
		"success": true,
		"worker":  worker,
		"message": fmt.Sprintf("Worker %s berhasil dibuat", worker.ID),
	})
}

func (h *Handler) HandleCloneWorker(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var req CloneWorkerRequest
	if r.Body != nil {
		_ = json.NewDecoder(r.Body).Decode(&req)
	}
	worker, code, msg := h.CloneWorker(id, req)
	if code != http.StatusCreated {
		auth.WriteError(w, code, msg)
		return
	}
	h.notifyWorkersChanged(worker.ID)
	auth.WriteJSON(w, http.StatusCreated, map[string]any{
		"success":  true,
		"sourceId": id,
		"worker":   worker,
		"message":  fmt.Sprintf("Worker %s berhasil di-clone ke %s", id, worker.ID),
	})
}

func (h *Handler) HandleDeleteWorker(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	force := r.URL.Query().Get("force") == "true" || r.URL.Query().Get("force") == "1"
	code, msg := h.DeleteWorker(id, force)
	if code != http.StatusOK {
		auth.WriteError(w, code, msg)
		return
	}
	h.clearWorkerAvatar(id)
	h.notifyWorkersChanged(id)
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success":   true,
		"deletedId": id,
		"message":   fmt.Sprintf("Worker %s berhasil dihapus", id),
	})
}

func (h *Handler) HandleGetConfig(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	worker, err := h.GetWorker(id)
	if err != nil {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}

	pdir := h.GetProfileHome(id)
	cfgPath := filepath.Join(pdir, ".gemini", "config", "config.json")
	rawCfg := map[string]any{}
	if data, err := os.ReadFile(cfgPath); err == nil {
		_ = json.Unmarshal(data, &rawCfg)
	}

	permissions, _ := rawCfg["permissions"].(map[string]any)
	if permissions == nil {
		permissions = map[string]any{}
	}
	userSettings, _ := rawCfg["userSettings"].(map[string]any)
	if userSettings == nil {
		userSettings = map[string]any{}
	}

	daemonStatusOut := ""
	if out, err := h.runWorkerCLI(r.Context(), id, 5*time.Second, "remote-control", "status"); err == nil {
		daemonStatusOut = strings.TrimSpace(string(out))
	}

	rulesContent := ""
	if rData, err := os.ReadFile(filepath.Join(pdir, ".gemini", "config", "GEMINI.md")); err == nil {
		rulesContent = string(rData)
	}

	cliSettings := map[string]any{}
	if cData, err := os.ReadFile(filepath.Join(pdir, ".gemini", "antigravity-cli", "settings.json")); err == nil {
		_ = json.Unmarshal(cData, &cliSettings)
	}

	autoExec := true
	if tp, ok := cliSettings["toolPermission"].(string); ok && tp != "always-proceed" {
		autoExec = false
	} else if aa, ok := permissions["autoApprove"].(bool); ok && !aa {
		autoExec = false
	}

	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"worker":           worker,
		"permissions":      permissions,
		"userSettings":     userSettings,
		"cliSettings":      cliSettings,
		"autoExecute":      autoExec,
		"daemonStatusText": daemonStatusOut,
		"rulesContent":     rulesContent,
	})
}

func (h *Handler) HandleUpdateConfig(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}

	var req struct {
		Hostname     *string        `json:"hostname"`
		DefaultModel *string        `json:"defaultModel"`
		Mode         *string        `json:"mode"`
		Effort       *string        `json:"effort"`
		AutoExecute  *bool          `json:"autoExecute"`
		Permissions  map[string]any `json:"permissions"`
		UserSettings map[string]any `json:"userSettings"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		auth.WriteError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	pdir := h.GetProfileHome(id)
	cfgDir := filepath.Join(pdir, ".gemini", "config")
	_ = os.MkdirAll(cfgDir, 0755)
	cfgPath := filepath.Join(cfgDir, "config.json")

	rawCfg := defaultWorkerConfig(defaultHostnameForID(id), "", "", "")
	if data, err := os.ReadFile(cfgPath); err == nil {
		var existing map[string]any
		if json.Unmarshal(data, &existing) == nil {
			rawCfg = existing
		}
	}

	perms, _ := rawCfg["permissions"].(map[string]any)
	if perms == nil {
		perms = map[string]any{}
	}
	for k, v := range req.Permissions {
		perms[k] = v
	}

	us, _ := rawCfg["userSettings"].(map[string]any)
	if us == nil {
		us = map[string]any{}
	}
	for k, v := range req.UserSettings {
		us[k] = v
	}
	if req.Hostname != nil && strings.TrimSpace(*req.Hostname) != "" {
		us["cliRemoteControlHostname"] = strings.TrimSpace(*req.Hostname)
	}
	if req.DefaultModel != nil && strings.TrimSpace(*req.DefaultModel) != "" {
		us["defaultModel"] = strings.TrimSpace(*req.DefaultModel)
	}
	if req.Mode != nil && (*req.Mode == "auto" || *req.Mode == "accept-edits" || *req.Mode == "plan") {
		us["mode"] = *req.Mode
	}
	if req.Effort != nil && (*req.Effort == "low" || *req.Effort == "medium" || *req.Effort == "high" || *req.Effort == "xhigh" || *req.Effort == "max") {
		us["effort"] = *req.Effort
	}

	autoExec := true
	if req.AutoExecute != nil {
		autoExec = *req.AutoExecute
	} else if aa, ok := perms["autoApprove"].(bool); ok {
		autoExec = aa
	}
	if req.AutoExecute != nil {
		perms["allowAllTools"] = autoExec
		perms["autoApprove"] = autoExec
		perms["dangerouslySkip"] = autoExec
		perms["skipConfirmation"] = autoExec
		us["autoExecuteNoAsk"] = autoExec
		us["autoApproveAllTools"] = autoExec
		us["autoApproveTools"] = autoExec
		us["allowDangerousCommands"] = autoExec
		us["bypassPermissions"] = autoExec
		us["fullAccess"] = autoExec
		us["skipPermissionPrompts"] = autoExec
		us["turboMode"] = autoExec
		if autoExec {
			us["mode"] = "auto"
		}
	}

	rawCfg["permissions"] = perms
	rawCfg["userSettings"] = us

	if err := writeJSONFile(cfgPath, rawCfg); err != nil {
		auth.WriteError(w, http.StatusInternalServerError, err.Error())
		return
	}

	cModel, _ := us["defaultModel"].(string)
	cMode, _ := us["mode"].(string)
	cEffort, _ := us["effort"].(string)
	turbo, _ := us["turboMode"].(bool)
	syncWorkerExecutionFiles(pdir, cModel, cMode, cEffort, autoExec, turbo)

	h.notifyWorkersChanged(id)
	worker, _ := h.GetWorker(id)
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success":      true,
		"worker":       worker,
		"autoExecute":  autoExec,
		"permissions":  perms,
		"userSettings": us,
	})
}

func (h *Handler) HandleApplyAllAutoExecute(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AutoExecute *bool `json:"autoExecute"`
	}
	if r.Body != nil {
		_ = json.NewDecoder(r.Body).Decode(&req)
	}
	autoExec := req.AutoExecute == nil || *req.AutoExecute
	ids := h.DiscoverWorkerIDs()
	updated := 0

	for _, id := range ids {
		pdir := h.GetProfileHome(id)
		cfgDir := filepath.Join(pdir, ".gemini", "config")
		_ = os.MkdirAll(cfgDir, 0755)
		cfgPath := filepath.Join(cfgDir, "config.json")
		rawCfg := defaultWorkerConfig(defaultHostnameForID(id), "", "", "")
		if data, err := os.ReadFile(cfgPath); err == nil {
			var existing map[string]any
			if json.Unmarshal(data, &existing) == nil {
				rawCfg = existing
			}
		}
		perms, _ := rawCfg["permissions"].(map[string]any)
		if perms == nil {
			perms = map[string]any{}
		}
		perms["allowAllTools"] = autoExec
		perms["autoApprove"] = autoExec
		perms["dangerouslySkip"] = autoExec
		perms["skipConfirmation"] = autoExec
		rawCfg["permissions"] = perms

		us, _ := rawCfg["userSettings"].(map[string]any)
		if us == nil {
			us = map[string]any{}
		}
		us["autoExecuteNoAsk"] = autoExec
		us["autoApproveAllTools"] = autoExec
		us["autoApproveTools"] = autoExec
		us["allowDangerousCommands"] = autoExec
		us["bypassPermissions"] = autoExec
		us["fullAccess"] = autoExec
		us["skipPermissionPrompts"] = autoExec
		us["turboMode"] = autoExec
		if autoExec {
			us["mode"] = "auto"
		}
		rawCfg["userSettings"] = us
		if writeJSONFile(cfgPath, rawCfg) == nil {
			updated++
		}
		cModel, _ := us["defaultModel"].(string)
		cMode, _ := us["mode"].(string)
		cEffort, _ := us["effort"].(string)
		syncWorkerExecutionFiles(pdir, cModel, cMode, cEffort, autoExec, autoExec)
	}

	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success":     true,
		"autoExecute": autoExec,
		"updated":     updated,
		"workers":     ids,
	})
}

func (h *Handler) HandleKillWorkerTask(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	pidStr := r.PathValue("pid")
	pid, err := strconv.Atoi(pidStr)
	if err != nil || pid <= 1 {
		auth.WriteError(w, http.StatusBadRequest, "Invalid PID")
		return
	}
	worker, wErr := h.GetWorker(id)
	if wErr != nil {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}
	owned := false
	for _, t := range worker.ActiveTasks {
		if t.PID == pid {
			owned = true
			break
		}
	}
	if !owned {
		auth.WriteError(w, http.StatusForbidden, "PID does not belong to worker")
		return
	}
	if err := syscall.Kill(pid, syscall.SIGTERM); err != nil {
		auth.WriteError(w, http.StatusInternalServerError, err.Error())
		return
	}
	h.notifyWorkersChanged(id)
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"pid":     pid,
	})
}

func (h *Handler) listWorkerMCP(ctx context.Context, id string) []McpServerItem {
	pdir := h.GetProfileHome(id)
	byName := make(map[string]*McpServerItem)
	order := make([]string, 0)

	readServers := func(filePath string) {
		data, err := os.ReadFile(filePath)
		if err != nil {
			return
		}
		var raw struct {
			McpServers map[string]struct {
				Type     string            `json:"type"`
				Command  string            `json:"command"`
				URL      string            `json:"url"`
				Args     []string          `json:"args"`
				Env      map[string]string `json:"env"`
				Headers  map[string]string `json:"headers"`
				Disabled bool              `json:"disabled"`
			} `json:"mcpServers"`
		}
		if json.Unmarshal(data, &raw) != nil {
			return
		}
		for name, s := range raw.McpServers {
			t := s.Type
			target := s.Command
			if s.URL != "" {
				if t == "" {
					t = "http"
				}
				target = s.URL
			} else if t == "" {
				t = "stdio"
			}
			if len(s.Args) > 0 && s.URL == "" {
				target = strings.TrimSpace(target + " " + strings.Join(s.Args, " "))
			}
			if _, exists := byName[name]; !exists {
				order = append(order, name)
			}
			byName[name] = &McpServerItem{
				Name:    name,
				Type:    t,
				Enabled: !s.Disabled,
				Target:  target,
				Args:    s.Args,
				Env:     s.Env,
				Headers: s.Headers,
			}
		}
	}

	readServers(filepath.Join(pdir, ".gemini", "settings.json"))
	readServers(filepath.Join(pdir, ".gemini", "config", "mcp_config.json"))

	if out, err := h.runWorkerCLI(ctx, id, 8*time.Second, "mcp", "list"); err == nil {
		for _, line := range strings.Split(string(out), "\n") {
			t := strings.TrimSpace(line)
			if t == "" || strings.HasPrefix(t, "NAME ") || strings.HasPrefix(t, "No MCP") {
				continue
			}
			fields := strings.Fields(t)
			if len(fields) < 4 {
				continue
			}
			name := fields[0]
			srvType := fields[1]
			status := strings.ToLower(fields[2])
			cmdOrURL := strings.Join(fields[3:], " ")
			enabled := status == "enabled"
			if item, ok := byName[name]; ok {
				item.Enabled = enabled
				if item.Type == "" {
					item.Type = srvType
				}
				if item.Target == "" {
					item.Target = cmdOrURL
				}
			} else {
				order = append(order, name)
				byName[name] = &McpServerItem{
					Name:    name,
					Type:    srvType,
					Enabled: enabled,
					Target:  cmdOrURL,
				}
			}
		}
	}

	res := make([]McpServerItem, 0, len(order))
	for _, n := range order {
		if it, ok := byName[n]; ok {
			res = append(res, *it)
		}
	}
	return res
}

func (h *Handler) HandleListMCP(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}
	servers := h.listWorkerMCP(r.Context(), id)
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"worker":  id,
		"servers": servers,
	})
}

func (h *Handler) HandleAddMCP(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}
	var req struct {
		Name         string            `json:"name"`
		Type         string            `json:"type"`
		CommandOrURL string            `json:"commandOrUrl"`
		Args         []string          `json:"args"`
		Env          map[string]string `json:"env"`
		Headers      map[string]string `json:"headers"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		auth.WriteError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}
	name := strings.TrimSpace(req.Name)
	target := strings.TrimSpace(req.CommandOrURL)
	if name == "" || target == "" {
		auth.WriteError(w, http.StatusBadRequest, "Name and commandOrUrl are required")
		return
	}

	args := []string{"mcp", "add"}
	srvType := strings.ToLower(strings.TrimSpace(req.Type))
	if srvType == "http" || srvType == "stdio" {
		args = append(args, "-t", srvType)
	}
	for k, v := range req.Env {
		if strings.TrimSpace(k) != "" {
			args = append(args, "-e", fmt.Sprintf("%s=%s", strings.TrimSpace(k), v))
		}
	}
	for k, v := range req.Headers {
		if strings.TrimSpace(k) != "" {
			args = append(args, "-H", fmt.Sprintf("%s: %s", strings.TrimSpace(k), v))
		}
	}
	args = append(args, name, target)
	for _, a := range req.Args {
		if strings.TrimSpace(a) != "" {
			args = append(args, strings.TrimSpace(a))
		}
	}

	out, err := h.runWorkerCLI(r.Context(), id, 15*time.Second, args...)
	if err != nil {
		msg := strings.TrimSpace(string(out))
		if msg == "" {
			msg = err.Error()
		}
		auth.WriteError(w, http.StatusBadRequest, msg)
		return
	}

	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"output":  strings.TrimSpace(string(out)),
		"servers": h.listWorkerMCP(r.Context(), id),
	})
}

func (h *Handler) HandleToggleMCP(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	name := r.PathValue("name")
	if unescaped, err := url.PathUnescape(name); err == nil && unescaped != "" {
		name = unescaped
	}
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) || strings.TrimSpace(name) == "" {
		auth.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	var req struct {
		Enabled bool `json:"enabled"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	action := "disable"
	if req.Enabled {
		action = "enable"
	}
	out, err := h.runWorkerCLI(r.Context(), id, 10*time.Second, "mcp", action, name)
	if err != nil {
		msg := strings.TrimSpace(string(out))
		if msg == "" {
			msg = err.Error()
		}
		auth.WriteError(w, http.StatusBadRequest, msg)
		return
	}
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"servers": h.listWorkerMCP(r.Context(), id),
	})
}

func (h *Handler) HandleRemoveMCP(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	name := r.PathValue("name")
	if unescaped, err := url.PathUnescape(name); err == nil && unescaped != "" {
		name = unescaped
	}
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) || strings.TrimSpace(name) == "" {
		auth.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	out, err := h.runWorkerCLI(r.Context(), id, 10*time.Second, "mcp", "remove", name)
	if err != nil {
		msg := strings.TrimSpace(string(out))
		if msg == "" {
			msg = err.Error()
		}
		auth.WriteError(w, http.StatusBadRequest, msg)
		return
	}
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"servers": h.listWorkerMCP(r.Context(), id),
	})
}

func (h *Handler) listWorkerPlugins(ctx context.Context, id string) []PluginItem {
	out, err := h.runWorkerCLI(ctx, id, 10*time.Second, "plugin", "list", "--json")
	if err != nil {
		return []PluginItem{}
	}
	raw := strings.TrimSpace(string(out))
	idx := strings.Index(raw, "[")
	if idx < 0 {
		return []PluginItem{}
	}
	var items []PluginItem
	if json.Unmarshal([]byte(raw[idx:]), &items) != nil {
		return []PluginItem{}
	}
	return items
}

func (h *Handler) HandleListPlugins(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"worker":  id,
		"plugins": h.listWorkerPlugins(r.Context(), id),
	})
}

func (h *Handler) HandleInstallPlugin(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}
	var req struct {
		Target string `json:"target"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Target) == "" {
		auth.WriteError(w, http.StatusBadRequest, "Plugin target is required")
		return
	}
	out, err := h.runWorkerCLI(r.Context(), id, 45*time.Second, "plugin", "install", strings.TrimSpace(req.Target))
	if err != nil {
		msg := strings.TrimSpace(string(out))
		if msg == "" {
			msg = err.Error()
		}
		auth.WriteError(w, http.StatusBadRequest, msg)
		return
	}
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"output":  strings.TrimSpace(string(out)),
		"plugins": h.listWorkerPlugins(r.Context(), id),
	})
}

func (h *Handler) HandleTogglePlugin(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	name := r.PathValue("name")
	if unescaped, err := url.PathUnescape(name); err == nil && unescaped != "" {
		name = unescaped
	}
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) || strings.TrimSpace(name) == "" {
		auth.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	var req struct {
		Enabled bool `json:"enabled"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	action := "disable"
	if req.Enabled {
		action = "enable"
	}
	out, err := h.runWorkerCLI(r.Context(), id, 12*time.Second, "plugin", action, name)
	if err != nil {
		msg := strings.TrimSpace(string(out))
		if msg == "" {
			msg = err.Error()
		}
		auth.WriteError(w, http.StatusBadRequest, msg)
		return
	}
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"plugins": h.listWorkerPlugins(r.Context(), id),
	})
}

func (h *Handler) HandleUninstallPlugin(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	name := r.PathValue("name")
	if unescaped, err := url.PathUnescape(name); err == nil && unescaped != "" {
		name = unescaped
	}
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) || strings.TrimSpace(name) == "" {
		auth.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	out, err := h.runWorkerCLI(r.Context(), id, 15*time.Second, "plugin", "uninstall", name)
	if err != nil {
		msg := strings.TrimSpace(string(out))
		if msg == "" {
			msg = err.Error()
		}
		auth.WriteError(w, http.StatusBadRequest, msg)
		return
	}
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"plugins": h.listWorkerPlugins(r.Context(), id),
	})
}

func (h *Handler) resolveRulePath(scope string) (string, string, error) {
	s := strings.TrimSpace(scope)
	if s == "" || s == "global" {
		homeGemini := "/opt/data/home/.gemini/GEMINI.md"
		if _, err := os.Stat(homeGemini); err == nil {
			return homeGemini, "Global", nil
		}
		return filepath.Join(h.GetProfileHome("agy01"), ".gemini", "config", "GEMINI.md"), "Global", nil
	}
	if strings.HasPrefix(s, "worker:") {
		wID := strings.TrimPrefix(s, "worker:")
		if code, msg := ValidateWorkerID(wID); code != 0 {
			return "", "", fmt.Errorf("%s", msg)
		}
		return filepath.Join(h.GetProfileHome(wID), ".gemini", "config", "GEMINI.md"), strings.ToUpper(wID), nil
	}
	if s == "project" {
		return "/opt/data/home/agyremote/GEMINI.md", "Project", nil
	}
	if strings.HasPrefix(s, "project:") {
		rawPath := filepath.Clean(strings.TrimPrefix(s, "project:"))
		if !strings.HasPrefix(rawPath, "/opt/data") || strings.Contains(rawPath, "..") {
			return "", "", fmt.Errorf("Invalid project path")
		}
		if filepath.Base(rawPath) != "GEMINI.md" {
			rawPath = filepath.Join(rawPath, "GEMINI.md")
		}
		return rawPath, filepath.Base(filepath.Dir(rawPath)), nil
	}
	if code, _ := ValidateWorkerID(s); code == 0 {
		return filepath.Join(h.GetProfileHome(s), ".gemini", "config", "GEMINI.md"), strings.ToUpper(s), nil
	}
	return "", "", fmt.Errorf("Invalid rule scope")
}

func (h *Handler) HandleGetRules(w http.ResponseWriter, r *http.Request) {
	scope := strings.TrimSpace(r.URL.Query().Get("scope"))
	if scope != "" {
		p, title, err := h.resolveRulePath(scope)
		if err != nil {
			auth.WriteError(w, http.StatusBadRequest, err.Error())
			return
		}
		content := ""
		if data, rErr := os.ReadFile(p); rErr == nil {
			content = string(data)
		}
		auth.WriteJSON(w, http.StatusOK, RuleScopeEntry{
			Scope:   scope,
			Title:   title,
			Type:    "single",
			Path:    p,
			Content: content,
		})
		return
	}

	entries := make([]RuleScopeEntry, 0)
	globalPath, _, _ := h.resolveRulePath("global")
	globalContent := ""
	if data, err := os.ReadFile(globalPath); err == nil {
		globalContent = string(data)
	}
	entries = append(entries, RuleScopeEntry{
		Scope:   "global",
		Title:   "Global",
		Type:    "global",
		Path:    globalPath,
		Content: globalContent,
	})

	for _, wID := range h.DiscoverWorkerIDs() {
		p := filepath.Join(h.GetProfileHome(wID), ".gemini", "config", "GEMINI.md")
		c := ""
		if data, err := os.ReadFile(p); err == nil {
			c = string(data)
		}
		entries = append(entries, RuleScopeEntry{
			Scope:    "worker:" + wID,
			Title:    strings.ToUpper(wID),
			Type:     "worker",
			Path:     p,
			Content:  c,
			WorkerID: wID,
		})
	}

	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"rules":   entries,
		"workers": h.DiscoverWorkerIDs(),
	})
}

func (h *Handler) HandleSaveRules(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Scope         string   `json:"scope"`
		Content       string   `json:"content"`
		TargetWorkers []string `json:"targetWorkers"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		auth.WriteError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	saved := 0
	if len(req.TargetWorkers) > 0 {
		for _, wID := range h.resolveTargetWorkers(req.TargetWorkers) {
			p := filepath.Join(h.GetProfileHome(wID), ".gemini", "config", "GEMINI.md")
			_ = os.MkdirAll(filepath.Dir(p), 0755)
			if os.WriteFile(p, []byte(req.Content), 0644) == nil {
				saved++
			}
		}
		auth.WriteJSON(w, http.StatusOK, map[string]any{
			"success":    true,
			"savedCount": saved,
		})
		return
	}

	p, _, err := h.resolveRulePath(req.Scope)
	if err != nil {
		auth.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = os.MkdirAll(filepath.Dir(p), 0755)
	if err := os.WriteFile(p, []byte(req.Content), 0644); err != nil {
		auth.WriteError(w, http.StatusInternalServerError, err.Error())
		return
	}
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"success":    true,
		"savedCount": 1,
		"path":       p,
	})
}
