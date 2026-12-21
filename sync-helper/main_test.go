package main

import (
	"testing"
)

func TestExtractLuaStringHandlesEscapesAndChinese(t *testing.T) {
	lua := `ChronoBookDB = {
  ["characters"] = {},
  ["exportPayload"] = "CBENC1:414243",
  ["exportScope"] = "all",
}`
	payload, ok := extractLuaString(lua, "exportPayload")
	if !ok || payload != "CBENC1:414243" {
		t.Fatalf("payload = %q, ok = %v", payload, ok)
	}
}

func TestExtractLuaStringDecimalEscapes(t *testing.T) {
	lua := `["exportScope"] = "\233\147\182\230\156\136\230\184\184\228\190\160"`
	value, ok := extractLuaString(lua, "exportScope")
	if !ok || value != "银月游侠" {
		t.Fatalf("value = %q, ok = %v", value, ok)
	}
}

func TestIsHexString(t *testing.T) {
	if !isHexString("414243") {
		t.Fatal("expected valid hex")
	}
	if isHexString("41424") || isHexString("4142zz") || isHexString("") {
		t.Fatal("expected invalid hex")
	}
}
