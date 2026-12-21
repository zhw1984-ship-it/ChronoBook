package main

import (
	"bufio"
	"bytes"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const (
	helperVersion   = "2.0.0"
	exportPrefix    = "CBENC1:"
	exportFileExt   = ".cbx"
)

func main() {
	os.Exit(run())
}

func run() int {
	fileFlag := flag.String("file", "", "ChronoBook.lua 文件路径")
	outFlag := flag.String("out", "", "导出文件输出路径（默认保存到桌面）")
	noPause := flag.Bool("no-pause", false, "结束后不等待回车")
	flag.Parse()

	filePath := *fileFlag
	if filePath == "" && flag.NArg() > 0 {
		filePath = flag.Arg(0)
	}

	return exportRun(filePath, *outFlag, *noPause)
}

func exportRun(explicitPath, explicitOut string, noPause bool) int {
	fmt.Printf("时光手帐 · 加密导出助手 v%s\n", helperVersion)
	fmt.Println("----------------------------------------")
	if !noPause {
		defer pause()
	}

	path, err := findSavedVariables(explicitPath)
	if err != nil {
		fmt.Printf("未自动找到插件数据文件：%v\n", err)
		if explicitPath == "" && !noPause {
			fmt.Print("请将 ChronoBook.lua 文件或游戏 WTF 目录拖到本窗口后按回车（或输入完整路径）：")
			reader := bufio.NewReader(os.Stdin)
			line, _ := reader.ReadString('\n')
			line = strings.Trim(strings.TrimSpace(line), "\"'")
			if line != "" {
				path, err = findSavedVariables(line)
			}
		}
		if path == "" || err != nil {
			fmt.Println(
				"无法读取插件数据文件。请确认已正确安装并启用插件、在插件「导出加密」页点击导出并退出游戏或输入 /reload；\n" +
					"插件数据通常位于 客户端目录\\WTF\\Account\\<账号>\\SavedVariables\\ChronoBook.lua（不是 WTF\\SavedVariables）。\n" +
					"也可以把 ChronoBook.lua 或游戏 WTF 目录拖入窗口，或使用 -file 参数指定文件路径。",
			)
			return 1
		}
	}
	fmt.Printf("读取插件数据：%s\n", path)

	content, err := os.ReadFile(path)
	if err != nil {
		fmt.Printf("读取插件数据失败：%v\n", err)
		return 1
	}
	payload, ok := extractLuaString(string(content), "exportPayload")
	if !ok || strings.TrimSpace(payload) == "" {
		fmt.Println(
			"未找到待导出的加密数据。请在游戏内输入 /cb 打开插件窗口，切换到「导出加密」页点击「导出当前角色」或「导出全部角色」，然后退出游戏或输入 /reload 再运行本助手。",
		)
		return 1
	}
	payload = strings.TrimPrefix(payload, "\ufeff")
	payload = strings.TrimSpace(payload)
	if !strings.HasPrefix(payload, exportPrefix) || len(payload) <= len(exportPrefix) {
		fmt.Println("插件导出的数据格式无效，请更新到最新版插件后重新生成导出数据。")
		return 1
	}
	if !isHexString(payload[len(exportPrefix):]) {
		fmt.Println("插件导出的加密数据已损坏，请在游戏内重新点击导出后再运行本助手。")
		return 1
	}

	outPath := explicitOut
	if outPath == "" {
		dir, err := desktopDir()
		if err != nil {
			fmt.Printf("找不到桌面目录：%v\n", err)
			return 1
		}
		outPath = filepath.Join(dir, fmt.Sprintf("ChronoBook-Export-%s%s", time.Now().Format("20060102-150405"), exportFileExt))
	} else {
		if !strings.HasSuffix(strings.ToLower(outPath), exportFileExt) {
			outPath += exportFileExt
		}
	}
	if err := os.WriteFile(outPath, []byte(payload), 0o600); err != nil {
		fmt.Printf("写入导出文件失败：%v\n", err)
		return 1
	}
	fmt.Printf("导出成功：%s\n", outPath)
	fmt.Println("请到时光手帐在线版「插件同步」页面（PC 端：数据导入 / 移动端：插件同步）上传该加密文件完成导入。")
	return 0
}

func pause() {
	fmt.Print("\n按回车键退出...")
	reader := bufio.NewReader(os.Stdin)
	_, _ = reader.ReadString('\n')
}

func desktopDir() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	candidates := []string{
		filepath.Join(home, "Desktop"),
		filepath.Join(home, "OneDrive", "Desktop"),
		filepath.Join(home, "OneDrive", "桌面"),
		filepath.Join(home, "桌面"),
	}
	for _, candidate := range candidates {
		if info, err := os.Stat(candidate); err == nil && info.IsDir() {
			return candidate, nil
		}
	}
	fallback := filepath.Join(home, "Desktop")
	if err := os.MkdirAll(fallback, 0o755); err != nil {
		return "", err
	}
	return fallback, nil
}

func isHexString(value string) bool {
	if value == "" || len(value)%2 != 0 {
		return false
	}
	for i := 0; i < len(value); i++ {
		if !isHex(value[i]) {
			return false
		}
	}
	return true
}

func extractLuaString(content, key string) (string, bool) {
	escapedKey := regexp.QuoteMeta(key)
	pattern := `(?s)(?:\[\s*"` + escapedKey + `"\s*\]|\b` + escapedKey + `\b)\s*=\s*"((?:\\.|[^"\\])*)"`
	re, err := regexp.Compile(pattern)
	if err != nil {
		return "", false
	}
	match := re.FindStringSubmatch(content)
	if match == nil {
		return "", false
	}
	value, err := luaUnescape(match[1])
	if err != nil {
		return "", false
	}
	return value, true
}

func luaUnescape(raw string) (string, error) {
	var buf bytes.Buffer
	for i := 0; i < len(raw); i++ {
		c := raw[i]
		if c != '\\' {
			buf.WriteByte(c)
			continue
		}
		i++
		if i >= len(raw) {
			break
		}
		switch raw[i] {
		case 'n':
			buf.WriteByte('\n')
		case 'r':
			buf.WriteByte('\r')
		case 't':
			buf.WriteByte('\t')
		case 'a':
			buf.WriteByte(7)
		case 'b':
			buf.WriteByte(8)
		case 'f':
			buf.WriteByte(12)
		case 'v':
			buf.WriteByte(11)
		case '\\':
			buf.WriteByte('\\')
		case '"':
			buf.WriteByte('"')
		case '\'':
			buf.WriteByte('\'')
		case '\n':
			buf.WriteByte('\n')
		case 'x':
			start := i + 1
			end := start
			for end < len(raw) && end < start+2 && isHex(raw[end]) {
				end++
			}
			if end > start {
				value, err := strconv.ParseUint(raw[start:end], 16, 8)
				if err == nil {
					buf.WriteByte(byte(value))
				}
				i = end - 1
			} else {
				buf.WriteByte('x')
			}
		case 'u':
			hexStart := i + 1
			brace := false
			if hexStart < len(raw) && raw[hexStart] == '{' {
				brace = true
				hexStart++
			}
			hexEnd := hexStart
			maxDigits := 4
			if brace {
				maxDigits = 8
			}
			for hexEnd < len(raw) && hexEnd < hexStart+maxDigits && isHex(raw[hexEnd]) {
				hexEnd++
			}
			if hexEnd > hexStart {
				value, err := strconv.ParseUint(raw[hexStart:hexEnd], 16, 32)
				if err == nil {
					buf.WriteString(string(rune(value)))
				}
				i = hexEnd
				if brace && i < len(raw) && raw[i] == '}' {
					i++
				}
				i--
			} else {
				buf.WriteByte('u')
			}
		default:
			if raw[i] >= '0' && raw[i] <= '9' {
				start := i
				end := i
				for end < len(raw) && end < start+3 && raw[end] >= '0' && raw[end] <= '9' {
					end++
				}
				value, err := strconv.Atoi(raw[start:end])
				if err == nil {
					buf.WriteByte(byte(value))
				}
				i = end - 1
			} else {
				buf.WriteByte(raw[i])
			}
		}
	}
	return buf.String(), nil
}

func isHex(c byte) bool {
	return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')
}

func findSavedVariables(explicit string) (string, error) {
	if explicit != "" {
		p := strings.Trim(strings.TrimSpace(explicit), "\"'")
		if p == "" {
			return "", errors.New("路径为空")
		}
		info, err := os.Stat(p)
		if err != nil {
			return "", fmt.Errorf("文件不存在：%s", p)
		}
		if info.IsDir() {
			found := searchForSavedVars(p, 10)
			if found != "" {
				return found, nil
			}
			return "", fmt.Errorf("目录中未找到 SavedVariables/ChronoBook.lua：%s", p)
		}
		return p, nil
	}

	best := ""
	var bestTime time.Time
	for _, root := range candidateRoots() {
		info, err := os.Stat(root)
		if err != nil || !info.IsDir() {
			continue
		}
		found := searchForSavedVars(root, 8)
		if found == "" {
			continue
		}
		stat, err := os.Stat(found)
		if err != nil {
			if best == "" {
				best = found
			}
			continue
		}
		if best == "" || stat.ModTime().After(bestTime) {
			best = found
			bestTime = stat.ModTime()
		}
	}
	if best != "" {
		return best, nil
	}
	return "", errors.New("未在常见游戏目录中找到 WTF/Account/<账号>/SavedVariables/ChronoBook.lua")
}

func searchForSavedVars(root string, maxDepth int) string {
	rootAbs, err := filepath.Abs(root)
	if err != nil {
		rootAbs = root
	}
	skipDirs := map[string]bool{
		"cache":        true,
		"data":         true,
		"interface":    true,
		"logs":         true,
		"errors":       true,
		"screenshots":  true,
		".git":         true,
		"fonts":        true,
		"updates":      true,
		"node_modules": true,
	}

	best := ""
	var bestTime time.Time
	var walk func(dir string, depth int)
	walk = func(dir string, depth int) {
		if depth > maxDepth {
			return
		}
		entries, err := os.ReadDir(dir)
		if err != nil {
			return
		}
		for _, entry := range entries {
			name := entry.Name()
			full := filepath.Join(dir, name)
			if entry.IsDir() {
				if skipDirs[strings.ToLower(name)] {
					continue
				}
				walk(full, depth+1)
				continue
			}
			if name == "ChronoBook.lua" && strings.EqualFold(filepath.Base(dir), "SavedVariables") {
				info, err := entry.Info()
				if err != nil {
					if best == "" {
						best = full
					}
					continue
				}
				if best == "" || info.ModTime().After(bestTime) {
					best = full
					bestTime = info.ModTime()
				}
			}
		}
	}
	walk(rootAbs, 0)
	return best
}

func candidateRoots() []string {
	roots := make([]string, 0, 64)
	seen := map[string]bool{}
	add := func(p string) {
		if strings.TrimSpace(p) == "" {
			return
		}
		clean := filepath.Clean(p)
		if !seen[clean] {
			seen[clean] = true
			roots = append(roots, clean)
		}
	}

	if cwd, err := os.Getwd(); err == nil {
		add(cwd)
	}
	if exe, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exe)
		add(exeDir)
		add(filepath.Join(exeDir, ".."))
	}
	home, _ := os.UserHomeDir()

	switch runtime.GOOS {
	case "windows":
		drives := []string{"C", "D", "E", "F", "G", "H"}
		if sysDrive := strings.TrimSuffix(os.Getenv("SystemDrive"), ":"); sysDrive != "" {
			reordered := []string{sysDrive}
			for _, d := range drives {
				if !strings.EqualFold(d, sysDrive) {
					reordered = append(reordered, d)
				}
			}
			drives = reordered
		}
		names := []string{
			"World of Warcraft",
			"魔兽世界",
			"WoW",
			"_classic_",
			"_classic_titan_",
			"World of Warcraft\\_classic_",
			"World of Warcraft\\_classic_era_",
			"World of Warcraft\\_classic_titan_",
			"暴雪游戏\\World of Warcraft",
			"暴雪游戏\\World of Warcraft\\_classic_titan_",
			"暴雪游戏\\World of Warcraft\\_classic_",
		}
		prefixes := []string{
			`Program Files (x86)`,
			`Program Files`,
			``,
			`Games`,
			`游戏`,
			`暴雪游戏`,
			`暴雪`,
			`战网`,
			`Battle.net`,
			`Blizzard`,
		}
		for _, drive := range drives {
			base := drive + `:\`
			for _, prefix := range prefixes {
				for _, name := range names {
					if prefix == "" {
						add(filepath.Join(base, name))
					} else {
						add(filepath.Join(base, prefix, name))
					}
				}
			}
			if entries, err := os.ReadDir(base); err == nil {
				for _, entry := range entries {
					if !entry.IsDir() {
						continue
					}
					lower := strings.ToLower(entry.Name())
					if strings.Contains(lower, "world of warcraft") ||
						strings.Contains(lower, "魔兽世界") ||
						strings.Contains(lower, "暴雪") ||
						strings.Contains(lower, "blizzard") ||
						lower == "wow" {
						add(filepath.Join(base, entry.Name()))
					}
				}
			}
		}
		if home != "" {
			add(filepath.Join(home, "World of Warcraft"))
			add(filepath.Join(home, "Games"))
			add(filepath.Join(home, "Documents", "World of Warcraft"))
		}
	case "darwin":
		for _, p := range []string{
			"/Applications/World of Warcraft",
			"/Applications/魔兽世界",
			"/Applications/WoW",
			"/Applications/World of Warcraft/_classic_",
			"/Applications/World of Warcraft/_classic_era_",
			"/Applications/World of Warcraft/_classic_titan_",
		} {
			add(p)
		}
		if home != "" {
			for _, p := range []string{
				"Applications/World of Warcraft",
				"Applications/魔兽世界",
				"World of Warcraft",
				"Games/World of Warcraft",
				"Library/Application Support/World of Warcraft",
			} {
				add(filepath.Join(home, p))
			}
		}
	default:
		if home != "" {
			add(filepath.Join(home, "World of Warcraft"))
			add(filepath.Join(home, ".wine", "drive_c", "Program Files (x86)", "World of Warcraft"))
		}
	}
	return roots
}
