package workers

import (
	"bufio"
	"encoding/json"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"agyremote/internal/auth"
)

type WorkerPaletteItem struct {
	ID            string `json:"id"`
	Cmd           string `json:"cmd"`
	Name          string `json:"name"`
	Description   string `json:"description"`
	Category      string `json:"category"`
	InsertText    string `json:"insertText"`
	Source        string `json:"source,omitempty"`
	LocalCluster  bool   `json:"localCluster,omitempty"`
}

func extractFrontmatterMeta(mdPath string) (string, string) {
	f, err := os.Open(mdPath)
	if err != nil {
		return "", ""
	}
	defer f.Close()

	sc := bufio.NewScanner(f)
	inFM := false
	lineNo := 0
	name := ""
	desc := ""
	firstHeading := ""

	for sc.Scan() && lineNo < 40 {
		lineNo++
		line := strings.TrimSpace(sc.Text())
		if lineNo == 1 && line == "---" {
			inFM = true
			continue
		}
		if inFM {
			if line == "---" {
				inFM = false
				continue
			}
			low := strings.ToLower(line)
			if strings.HasPrefix(low, "name:") && name == "" {
				name = strings.Trim(strings.TrimSpace(line[5:]), `"'`)
			} else if strings.HasPrefix(low, "description:") && desc == "" {
				desc = strings.Trim(strings.TrimSpace(line[12:]), `"'`)
			}
			continue
		}
		if strings.HasPrefix(line, "# ") && firstHeading == "" {
			firstHeading = strings.TrimSpace(strings.TrimPrefix(line, "# "))
		} else if !strings.HasPrefix(line, "#") && line != "" && desc == "" {
			desc = line
			break
		}
	}
	if name == "" {
		name = firstHeading
	}
	if len(desc) > 120 {
		desc = desc[:117] + "..."
	}
	return name, desc
}

func (h *Handler) GetWorkerPalette(id string) []WorkerPaletteItem {
	pdir := h.GetProfileHome(id)
	items := []WorkerPaletteItem{
		{ID: "cmd_plan", Cmd: "/plan", Name: "Plan", Description: "Mode rencana langkah terstruktur sebelum edit", Category: "command", InsertText: "/plan "},
		{ID: "cmd_goal", Cmd: "/goal", Name: "Goal", Description: "Eksekusi penuh hingga tujuan tercapai", Category: "command", InsertText: "/goal "},
		{ID: "cmd_boost", Cmd: "/boost", Name: "Boost", Description: "Deep thinking & verifikasi ketat multi-perspektif", Category: "command", InsertText: "/boost "},
		{ID: "cmd_teamwork", Cmd: "/teamwork", Name: "Teamwork", Description: "Koordinasi multi-agent / subagent paralel", Category: "command", InsertText: "/teamwork "},
		{ID: "cmd_grill", Cmd: "/grill-me", Name: "Grill Me", Description: "Stress-test asumsi & desain lewat tanya jawab", Category: "command", InsertText: "/grill-me "},
		{ID: "cmd_learn", Cmd: "/learn", Name: "Learn", Description: "Simpan pola solusi & aturan untuk sesi berikutnya", Category: "command", InsertText: "/learn "},
		{ID: "cmd_compact", Cmd: "/compact", Name: "Compact", Description: "Ringkas konteks percakapan saat ini", Category: "command", InsertText: "/compact "},
		{ID: "cmd_schedule", Cmd: "/schedule", Name: "Schedule", Description: "Jadwalkan timer atau cron job berulang", Category: "command", InsertText: "/schedule "},
		{ID: "cmd_browser", Cmd: "/browser", Name: "Browser", Description: "Buka & inspeksi web via browser agent", Category: "command", InsertText: "/browser "},
		{ID: "cmd_swarm", Cmd: "/swarm", Name: "Swarm", Description: "Kelola swarm worker paralel", Category: "command", InsertText: "/swarm "},
		{ID: "cmd_status", Cmd: "/status", Name: "Status", Description: "Cek kesehatan kluster & koneksi langsung", Category: "command", InsertText: "/status", LocalCluster: true},
		{ID: "cmd_workers", Cmd: "/workers", Name: "Workers", Description: "Daftar worker aktif & status auth", Category: "command", InsertText: "/workers", LocalCluster: true},
		{ID: "cmd_usage", Cmd: "/usage", Name: "Usage", Description: "Cek sisa kuota Gemini/Claude & vitals VPS", Category: "command", InsertText: "/usage", LocalCluster: true},
		{ID: "cmd_ps", Cmd: "/ps", Name: "Proses", Description: "Daftar proses berjalan di VPS", Category: "command", InsertText: "/ps", LocalCluster: true},
		{ID: "cmd_refresh", Cmd: "/refresh", Name: "Refresh", Description: "Sinkronisasi data kluster & percakapan", Category: "command", InsertText: "/refresh", LocalCluster: true},
		{ID: "cmd_clear", Cmd: "/clear", Name: "Clear", Description: "Mulai percakapan baru", Category: "command", InsertText: "/clear", LocalCluster: true},
	}

	seen := make(map[string]bool)
	for _, it := range items {
		seen[strings.ToLower(it.Cmd)] = true
	}

	addWorkflowsFrom := func(root, source string) {
		_ = filepath.WalkDir(root, func(p string, d os.DirEntry, err error) error {
			if err != nil || d.IsDir() || !strings.HasSuffix(d.Name(), ".md") {
				return nil
			}
			slug := strings.TrimSuffix(d.Name(), ".md")
			cmd := "/" + slug
			if seen[strings.ToLower(cmd)] {
				return nil
			}
			seen[strings.ToLower(cmd)] = true
			name, desc := extractFrontmatterMeta(p)
			if name == "" {
				name = slug
			}
			if desc == "" {
				desc = "Workflow " + source
			}
			items = append(items, WorkerPaletteItem{
				ID:          "wf_" + slug,
				Cmd:         cmd,
				Name:        name,
				Description: desc,
				Category:    "workflow",
				InsertText:  cmd + " ",
				Source:      source,
			})
			return nil
		})
	}

	installedRoot := filepath.Join(pdir, ".gemini", "installed-repos")
	if entries, err := os.ReadDir(installedRoot); err == nil {
		for _, e := range entries {
			if e.IsDir() {
				addWorkflowsFrom(filepath.Join(installedRoot, e.Name(), "workflows"), e.Name())
			}
		}
	}

	pluginsRoot := filepath.Join(pdir, ".gemini", "config", "plugins")
	if pEntries, err := os.ReadDir(pluginsRoot); err == nil {
		for _, pe := range pEntries {
			if !pe.IsDir() {
				continue
			}
			cmdDir := filepath.Join(pluginsRoot, pe.Name(), "commands")
			if cEntries, err := os.ReadDir(cmdDir); err == nil {
				for _, ce := range cEntries {
					if ce.IsDir() || !strings.HasSuffix(ce.Name(), ".md") {
						continue
					}
					slug := strings.TrimSuffix(ce.Name(), ".md")
					cmd := "/" + slug
					if seen[strings.ToLower(cmd)] {
						continue
					}
					seen[strings.ToLower(cmd)] = true
					name, desc := extractFrontmatterMeta(filepath.Join(cmdDir, ce.Name()))
					if name == "" {
						name = slug
					}
					if desc == "" {
						desc = "Plugin " + pe.Name()
					}
					items = append(items, WorkerPaletteItem{
						ID:          "plug_" + slug,
						Cmd:         cmd,
						Name:        name,
						Description: desc,
						Category:    "plugin",
						InsertText:  cmd + " ",
						Source:      pe.Name(),
					})
				}
			}
		}
	}

	skillSeen := make(map[string]bool)
	scanSkillsDir := func(dir, source string) {
		entries, err := os.ReadDir(dir)
		if err != nil {
			return
		}
		var names []string
		for _, e := range entries {
			if e.IsDir() && !strings.HasPrefix(e.Name(), ".") {
				names = append(names, e.Name())
			}
		}
		sort.Strings(names)
		for _, sName := range names {
			if skillSeen[sName] {
				continue
			}
			mdPath := filepath.Join(dir, sName, "SKILL.md")
			if _, err := os.Stat(mdPath); err != nil {
				continue
			}
			skillSeen[sName] = true
			disp, desc := extractFrontmatterMeta(mdPath)
			if disp == "" {
				disp = sName
			}
			if desc == "" {
				desc = "Skill " + sName
			}
			cmd := "/" + sName
			if seen[strings.ToLower(cmd)] {
				cmd = "skill:" + sName
			}
			seen[strings.ToLower(cmd)] = true
			items = append(items, WorkerPaletteItem{
				ID:          "skill_" + sName,
				Cmd:         cmd,
				Name:        disp,
				Description: desc,
				Category:    "skill",
				InsertText:  "Gunakan skill " + sName + ": ",
				Source:      source,
			})
		}
	}

	scanSkillsDir(filepath.Join(pdir, ".gemini", "config", "skills"), "custom")
	scanSkillsDir(filepath.Join(pdir, ".agents", "skills"), "workspace")
	scanSkillsDir(filepath.Join(h.workspaceRoot, ".agents", "skills"), "workspace")
	scanSkillsDir(filepath.Join(pdir, ".gemini", "antigravity-cli", "builtin", "skills"), "builtin")

	if pEntries, err := os.ReadDir(pluginsRoot); err == nil {
		for _, pe := range pEntries {
			if pe.IsDir() {
				scanSkillsDir(filepath.Join(pluginsRoot, pe.Name(), "skills"), pe.Name())
			}
		}
	}

	mcpAdded := make(map[string]bool)
	loadMcpFrom := func(path string) {
		data, err := os.ReadFile(path)
		if err != nil {
			return
		}
		var doc struct {
			McpServers map[string]struct {
				Command string `json:"command"`
				URL     string `json:"url"`
			} `json:"mcpServers"`
		}
		if json.Unmarshal(data, &doc) != nil {
			return
		}
		for mName, mCfg := range doc.McpServers {
			if mcpAdded[mName] {
				continue
			}
			mcpAdded[mName] = true
			target := mCfg.URL
			if target == "" {
				target = mCfg.Command
			}
			items = append(items, WorkerPaletteItem{
				ID:          "mcp_" + mName,
				Cmd:         "mcp:" + mName,
				Name:        mName,
				Description: "MCP tool (" + target + ")",
				Category:    "mcp",
				InsertText:  "Gunakan MCP " + mName + ": ",
				Source:      "mcp",
			})
		}
	}
	loadMcpFrom(filepath.Join(pdir, ".gemini", "config", "mcp_config.json"))
	loadMcpFrom(filepath.Join(pdir, ".gemini", "settings.json"))

	if _, err := os.Stat(h.binPath); err == nil {
		cmd := exec.Command(h.binPath, "agents")
		cmd.Dir = pdir
		cmd.Env = h.isolatedEnv(pdir)
		done := make(chan []byte, 1)
		go func() {
			out, _ := cmd.Output()
			done <- out
		}()
		select {
		case out := <-done:
			for _, line := range strings.Split(string(out), "\n") {
				t := strings.TrimSpace(line)
				if t == "" || strings.HasPrefix(strings.ToLower(t), "available") || strings.HasPrefix(t, "-") {
					continue
				}
				fields := strings.Fields(t)
				if len(fields) == 0 {
					continue
				}
				ag := strings.TrimRight(fields[0], ":")
				if ag == "" {
					continue
				}
				desc := strings.TrimSpace(strings.TrimPrefix(t, fields[0]))
				if desc == "" {
					desc = "Subagent " + ag
				}
				items = append(items, WorkerPaletteItem{
					ID:          "agent_" + ag,
					Cmd:         "@" + ag,
					Name:        ag,
					Description: desc,
					Category:    "agent",
					InsertText:  "@" + ag + " ",
					Source:      "agent",
				})
			}
		case <-time.After(1500 * time.Millisecond):
			if cmd.Process != nil {
				_ = cmd.Process.Kill()
			}
		}
	}

	return items
}

func (h *Handler) HandleWorkerPalette(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if code, msg := ValidateWorkerID(id); code != 0 {
		auth.WriteError(w, code, msg)
		return
	}
	if !h.ProfileExists(id) {
		auth.WriteError(w, http.StatusNotFound, "Worker profile not found")
		return
	}
	items := h.GetWorkerPalette(id)
	auth.WriteJSON(w, http.StatusOK, map[string]any{
		"workerId": id,
		"items":    items,
		"total":    len(items),
	})
}
