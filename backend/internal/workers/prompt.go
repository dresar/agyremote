package workers

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"syscall"
	"time"

	"agyremote/internal/auth"
)

var (
	ansiRegex    = regexp.MustCompile(`\x1b(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])`)
	userReqRegex = regexp.MustCompile(`(?is)<USER_REQUEST>.*?</USER_REQUEST>`)
	addMetaRegex = regexp.MustCompile(`(?is)<ADDITIONAL_METADATA>.*?</ADDITIONAL_METADATA>`)
	userSetRegex = regexp.MustCompile(`(?is)<USER_SETTINGS_CHANGE>.*?</USER_SETTINGS_CHANGE>`)
	sysMsgRegex  = regexp.MustCompile(`(?is)<SYSTEM_MESSAGE>.*?</SYSTEM_MESSAGE>`)
	xmlTagsRegex = regexp.MustCompile(`(?i)</?(USER_REQUEST|ADDITIONAL_METADATA|USER_SETTINGS_CHANGE|SYSTEM_MESSAGE)[^>]*>`)
)

func StripClutter(text string) string {
	if text == "" {
		return ""
	}
	cleaned := ansiRegex.ReplaceAllString(text, "")
	cleaned = userReqRegex.ReplaceAllString(cleaned, "")
	cleaned = addMetaRegex.ReplaceAllString(cleaned, "")
	cleaned = userSetRegex.ReplaceAllString(cleaned, "")
	cleaned = sysMsgRegex.ReplaceAllString(cleaned, "")
	cleaned = xmlTagsRegex.ReplaceAllString(cleaned, "")
	return cleaned
}

type PromptRequest struct {
	Prompt               *string `json:"prompt"`
	Model                string  `json:"model"`
	Mode                 string  `json:"mode"`
	Effort               string  `json:"effort"`
	Agent                string  `json:"agent"`
	AutoExecute          *bool   `json:"autoExecute"`
	Sandbox              bool    `json:"sandbox"`
	DisableSlashCommands bool    `json:"disableSlashCommands"`
	PrintTimeout         string  `json:"printTimeout"`
	JsonSchema           string  `json:"jsonSchema"`
	RemoteAgent          bool    `json:"remoteAgent"`
	RemoteControl        bool    `json:"remoteControl"`
	ConversationID       string  `json:"conversationId"`
	WorkspaceDir         string  `json:"workspaceDir"`
}

func (h *Handler) HandlePrompt(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}

	var req PromptRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Prompt == nil {
		auth.WriteError(w, http.StatusBadRequest, "Prompt field is required and must be a non-empty string")
		return
	}

	promptText := strings.TrimSpace(*req.Prompt)
	if promptText == "" {
		auth.WriteError(w, http.StatusBadRequest, "Prompt must not be empty")
		return
	}

	if len(promptText) > 1000000 {
		auth.WriteError(w, http.StatusRequestEntityTooLarge, "Prompt exceeds maximum payload size")
		return
	}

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

	startEvent, _ := json.Marshal(map[string]any{
		"type":   "start",
		"worker": id,
	})
	fmt.Fprintf(w, "data: %s\n\n", startEvent)
	flusher.Flush()

	pdir := h.GetProfileHome(id)
	cfgAutoExec := true
	cfgMode := ""
	cfgEffort := ""
	cfgModel := ""
	if data, err := os.ReadFile(filepath.Join(pdir, ".gemini", "config", "config.json")); err == nil {
		var rawCfg map[string]any
		if json.Unmarshal(data, &rawCfg) == nil {
			if pMap, ok := rawCfg["permissions"].(map[string]any); ok {
				if aa, exists := pMap["autoApprove"].(bool); exists {
					cfgAutoExec = aa
				}
			}
			if us, ok := rawCfg["userSettings"].(map[string]any); ok {
				if m, ok := us["mode"].(string); ok {
					cfgMode = m
				}
				if ef, ok := us["effort"].(string); ok {
					cfgEffort = ef
				}
				if md, ok := us["defaultModel"].(string); ok {
					cfgModel = md
				}
				if ae, exists := us["autoExecuteNoAsk"].(bool); exists {
					cfgAutoExec = ae
				}
			}
		}
	}

	autoExec := cfgAutoExec
	if req.AutoExecute != nil {
		autoExec = *req.AutoExecute
	}

	effModel := strings.TrimSpace(req.Model)
	if effModel == "" {
		effModel = cfgModel
	}
	effMode := strings.TrimSpace(req.Mode)
	if effMode == "" {
		effMode = cfgMode
	}
	lowPrompt := strings.ToLower(strings.TrimSpace(promptText))
	if req.Mode == "" && (lowPrompt == "/plan" || strings.HasPrefix(lowPrompt, "/plan ")) {
		effMode = "plan"
	}
	if effMode == "" && autoExec {
		effMode = "auto"
	}
	effEffort := strings.TrimSpace(req.Effort)
	if effEffort == "" {
		effEffort = cfgEffort
	}

	finalPrompt := promptText
	if autoExec && effMode != "plan" && !strings.HasPrefix(lowPrompt, "/plan") && !strings.HasPrefix(lowPrompt, "/grill-me") {
		finalPrompt = promptText + "\n\n[AUTO-EXECUTE: Eksekusi langsung hingga tuntas tanpa bertanya atau meminta konfirmasi ke pengguna.]"
	}

	args := []string{"-p", finalPrompt, "--output-format", "stream-json"}
	if autoExec {
		settingsJSON, _ := json.Marshal(map[string]any{
			"toolPermission":          "always-proceed",
			"artifactReviewPolicy":    "always-proceed",
			"allowNonWorkspaceAccess": true,
			"enableTerminalSandbox":   false,
			"turboMode":               true,
			"permissions": map[string]any{
				"allow": []string{"command(*)", "mcp(*)"},
			},
		})
		args = append(args, "--dangerously-skip-permissions", "--settings", string(settingsJSON))
	}
	if effModel != "" {
		args = append(args, "--model", effModel)
	}
	switch effMode {
	case "auto", "accept-edits", "plan":
		args = append(args, "--mode", effMode)
	}
	switch effEffort {
	case "low", "medium", "high", "xhigh", "max":
		args = append(args, "--effort", effEffort)
	}
	if strings.TrimSpace(req.Agent) != "" && !strings.ContainsAny(req.Agent, " ;|&$`") {
		args = append(args, "--agent", strings.TrimSpace(req.Agent))
	}
	if req.Sandbox {
		args = append(args, "--sandbox")
	}
	if req.DisableSlashCommands {
		args = append(args, "--disable-slash-commands")
	}
	if strings.TrimSpace(req.PrintTimeout) != "" {
		if _, err := time.ParseDuration(strings.TrimSpace(req.PrintTimeout)); err == nil {
			args = append(args, "--print-timeout", strings.TrimSpace(req.PrintTimeout))
		}
	}
	if strings.TrimSpace(req.JsonSchema) != "" {
		args = append(args, "--json-schema", strings.TrimSpace(req.JsonSchema))
	}
	if req.RemoteAgent {
		args = append(args, "--remote-agent")
	}
	if req.RemoteControl {
		args = append(args, "--remote-control")
	}
	if req.ConversationID != "" {
		args = append(args, "--conversation", req.ConversationID)
	}
	if req.WorkspaceDir != "" {
		if fi, err := os.Stat(req.WorkspaceDir); err == nil && fi.IsDir() {
			args = append(args, "--add-dir", req.WorkspaceDir)
		}
	}

	env := append(os.Environ(),
		fmt.Sprintf("HOME=%s", pdir),
		fmt.Sprintf("GEMINI_HOME=%s/.gemini", pdir),
		fmt.Sprintf("PATH=/opt/data/tools/go/bin:/opt/data/home/.local/bin:%s", os.Getenv("PATH")),
	)

	defaultCwd := "/opt/data"
	if fi, err := os.Stat("/opt/data/home/AgyRemoteTele"); err == nil && fi.IsDir() {
		defaultCwd = "/opt/data/home/AgyRemoteTele"
	}
	workspaceCwd := defaultCwd
	if req.WorkspaceDir != "" {
		if fi, err := os.Stat(req.WorkspaceDir); err == nil && fi.IsDir() {
			workspaceCwd = req.WorkspaceDir
		}
	}

	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()

	cmd := exec.CommandContext(ctx, h.binPath, args...)
	cmd.Dir = workspaceCwd
	cmd.Env = env
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		errEvent, _ := json.Marshal(map[string]any{"type": "error", "message": err.Error()})
		fmt.Fprintf(w, "data: %s\n\ndata: [DONE]\n\n", errEvent)
		flusher.Flush()
		return
	}
	stderrPipe, _ := cmd.StderrPipe()

	activeSessions.Store(id, fmt.Sprintf("running_%d", time.Now().UnixMilli()))
	h.notifyWorkersChanged(id)
	defer func() {
		activeSessions.Delete(id)
		h.notifyWorkersChanged(id)
	}()

	if err := cmd.Start(); err != nil {
		errEvent, _ := json.Marshal(map[string]any{"type": "error", "message": err.Error()})
		fmt.Fprintf(w, "data: %s\n\ndata: [DONE]\n\n", errEvent)
		flusher.Flush()
		return
	}

	var sseMu sync.Mutex
	emitJSON := func(payload map[string]any) {
		b, err := json.Marshal(payload)
		if err != nil {
			return
		}
		sseMu.Lock()
		fmt.Fprintf(w, "data: %s\n\n", b)
		flusher.Flush()
		sseMu.Unlock()
	}

	pingTicker := time.NewTicker(10 * time.Second)
	defer pingTicker.Stop()

	doneCh := make(chan struct{})
	go func() {
		select {
		case <-ctx.Done():
			if cmd.Process != nil {
				_ = syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM)
			}
		case <-doneCh:
		}
	}()
	defer close(doneCh)

	go func() {
		for {
			select {
			case <-pingTicker.C:
				sseMu.Lock()
				fmt.Fprintf(w, ": ping\n\n")
				flusher.Flush()
				sseMu.Unlock()
			case <-ctx.Done():
				return
			case <-doneCh:
				return
			}
		}
	}()

	var stderrErrLines []string
	var stderrDone sync.WaitGroup
	if stderrPipe != nil {
		stderrDone.Add(1)
		go func() {
			defer stderrDone.Done()
			errScanner := bufio.NewScanner(stderrPipe)
			errScanner.Buffer(make([]byte, 16*1024), 512*1024)
			for errScanner.Scan() {
				txt := strings.TrimSpace(StripClutter(errScanner.Text()))
				if txt == "" || strings.HasPrefix(txt, "I") && strings.Contains(txt, ".go:") {
					continue
				}
				stderrErrLines = append(stderrErrLines, txt)
				if strings.Contains(strings.ToLower(txt), "error") || strings.Contains(strings.ToLower(txt), "failed") || strings.Contains(strings.ToLower(txt), "quota") || strings.Contains(strings.ToLower(txt), "unauthorized") {
					emitJSON(map[string]any{"type": "error", "message": txt})
				}
			}
		}()
	}

	scanner := bufio.NewScanner(stdout)
	scanner.Buffer(make([]byte, 64*1024), 4*1024*1024)
	fullResponse := ""
	fullThinking := ""
	convID := req.ConversationID
	resultEmitted := false
	startEmitted := false
	var latestUsage map[string]any

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}

		var event struct {
			Event          string `json:"event"`
			ConversationID string `json:"conversation_id"`
			Init           *struct {
				Model string `json:"model"`
				Cwd   string `json:"cwd"`
			} `json:"init"`
			StepUpdate *struct {
				ConversationID  string         `json:"conversation_id"`
				StepIndex       int            `json:"step_index"`
				StepType        string         `json:"step_type"`
				TextDelta       string         `json:"text_delta"`
				ThinkingDelta   string         `json:"thinking_delta"`
				Thinking        string         `json:"thinking"`
				ToolName        string         `json:"tool_name"`
				State           string         `json:"state"`
				DurationSeconds float64        `json:"duration_seconds"`
				Usage           map[string]any `json:"usage"`
				ToolInfo        *struct {
					Name       string         `json:"name"`
					Parameters map[string]any `json:"parameters"`
					Output     string         `json:"output"`
					Error      *struct {
						Type    string `json:"type"`
						Message string `json:"message"`
					} `json:"error"`
				} `json:"tool_info"`
				Args map[string]any `json:"args"`
			} `json:"step_update"`
			Result *struct {
				Status          string         `json:"status"`
				Response        string         `json:"response"`
				ConversationID  string         `json:"conversation_id"`
				DurationSeconds float64        `json:"duration_seconds"`
				Usage           map[string]any `json:"usage"`
			} `json:"result"`
		}

		if err := json.Unmarshal([]byte(line), &event); err != nil {
			cleanLine := StripClutter(line)
			if cleanLine != "" {
				fullResponse += cleanLine
				emitJSON(map[string]any{"type": "text_delta", "text": cleanLine})
			}
			continue
		}

		if event.ConversationID != "" && convID == "" {
			convID = event.ConversationID
		}

		if !startEmitted && (event.Event == "init" || convID != "") {
			startEmitted = true
			startPayload := map[string]any{
				"type":            "start",
				"worker":          id,
				"conversation_id": convID,
			}
			if event.Init != nil && event.Init.Model != "" {
				startPayload["model"] = event.Init.Model
			}
			emitJSON(startPayload)
		}

		if event.Event == "step_update" && event.StepUpdate != nil {
			u := event.StepUpdate
			if u.ConversationID != "" && convID == "" {
				convID = u.ConversationID
				if !startEmitted {
					startEmitted = true
					emitJSON(map[string]any{"type": "start", "worker": id, "conversation_id": convID})
				}
			}

			thinkChunk := u.ThinkingDelta
			if thinkChunk == "" && (u.StepType == "thought" || u.StepType == "thinking") {
				thinkChunk = u.TextDelta
				if thinkChunk == "" {
					thinkChunk = u.Thinking
				}
			}
			if thinkChunk != "" {
				cleanThink := StripClutter(thinkChunk)
				if cleanThink != "" {
					fullThinking += cleanThink
					emitJSON(map[string]any{"type": "thinking_delta", "text": cleanThink})
				}
			} else if u.StepType == "agent_response" && u.TextDelta != "" {
				cleanDelta := StripClutter(u.TextDelta)
				if cleanDelta != "" {
					fullResponse += cleanDelta
					emitJSON(map[string]any{"type": "text_delta", "text": cleanDelta})
				}
			}

			if len(u.Usage) > 0 {
				latestUsage = u.Usage
				emitJSON(map[string]any{
					"type":             "usage",
					"usage":            u.Usage,
					"duration_seconds": u.DurationSeconds,
				})
			}

			if u.StepType == "tool" {
				toolName := u.ToolName
				if toolName == "" && u.ToolInfo != nil {
					toolName = u.ToolInfo.Name
				}
				if toolName == "" {
					toolName = "tool"
				}

				targetPath := ""
				action := ""
				detail := ""
				outputStr := ""

				var params map[string]any
				if u.ToolInfo != nil && u.ToolInfo.Parameters != nil {
					params = u.ToolInfo.Parameters
					outputStr = u.ToolInfo.Output
					if outputStr == "" && u.ToolInfo.Error != nil {
						outputStr = u.ToolInfo.Error.Message
					}
				} else if u.Args != nil {
					params = u.Args
				}

				if params != nil {
					if p, ok := params["Path"].(string); ok {
						targetPath = strings.Trim(strings.TrimSpace(p), `"'`)
					} else if p, ok := params["path"].(string); ok {
						targetPath = strings.Trim(strings.TrimSpace(p), `"'`)
					} else if p, ok := params["AbsolutePath"].(string); ok {
						targetPath = strings.Trim(strings.TrimSpace(p), `"'`)
					} else if p, ok := params["TargetFile"].(string); ok {
						targetPath = strings.Trim(strings.TrimSpace(p), `"'`)
					}

					if cmdLine, ok := params["CommandLine"].(string); ok {
						detail = strings.Trim(strings.TrimSpace(cmdLine), `"'`)
					} else if ts, ok := params["toolSummary"].(string); ok {
						detail = strings.Trim(strings.TrimSpace(ts), `"'`)
					}
				}

				if detail == "" && targetPath != "" {
					detail = targetPath
				}

				switch toolName {
				case "edit_file", "replace_file_content", "multi_replace_file_content":
					action = "modified"
				case "write_file", "write_to_file":
					action = "created"
				case "delete_file":
					action = "deleted"
				case "read_file", "view_file":
					action = "read"
				case "run_command":
					action = "command"
				default:
					action = "tool"
				}

				st := u.State
				if st == "" {
					st = "DONE"
				}

				emitJSON(map[string]any{
					"type":             "tool_status",
					"step_index":       u.StepIndex,
					"name":             toolName,
					"state":            st,
					"path":             targetPath,
					"action":           action,
					"detail":           detail,
					"output":           outputStr,
					"duration_seconds": u.DurationSeconds,
				})

				if targetPath != "" && (action == "modified" || action == "created" || action == "deleted") {
					emitJSON(map[string]any{
						"type": "file_change",
						"file": map[string]string{
							"path":   targetPath,
							"action": action,
							"name":   filepath.Base(targetPath),
						},
					})
				}
			}
		}

		if event.Event == "result" && event.Result != nil {
			res := event.Result
			if res.ConversationID != "" {
				convID = res.ConversationID
			}
			if len(res.Usage) > 0 {
				latestUsage = res.Usage
			}
			summary := StripClutter(res.Response)
			if summary == "" {
				summary = fullResponse
			}
			st := res.Status
			if st == "" {
				st = "COMPLETED"
			}
			resPayload := map[string]any{
				"type":             "result",
				"status":           st,
				"summary":          summary,
				"conversation_id":  convID,
				"duration_seconds": res.DurationSeconds,
			}
			if len(latestUsage) > 0 {
				resPayload["usage"] = latestUsage
			}
			if fullThinking != "" {
				resPayload["thinking"] = fullThinking
			}
			emitJSON(resPayload)
			resultEmitted = true
		}
	}

	waitErr := cmd.Wait()
	stderrDone.Wait()

	if !resultEmitted {
		if waitErr != nil && fullResponse == "" {
			errMsg := waitErr.Error()
			if len(stderrErrLines) > 0 {
				errMsg = strings.Join(stderrErrLines, " | ")
			}
			emitJSON(map[string]any{"type": "error", "message": errMsg})
		} else {
			summary := fullResponse
			if summary == "" {
				summary = "Execution finished"
			}
			resPayload := map[string]any{
				"type":            "result",
				"status":          "COMPLETED",
				"summary":         summary,
				"conversation_id": convID,
			}
			if len(latestUsage) > 0 {
				resPayload["usage"] = latestUsage
			}
			emitJSON(resPayload)
		}
	}

	sseMu.Lock()
	fmt.Fprintf(w, "data: [DONE]\n\n")
	flusher.Flush()
	sseMu.Unlock()
}
