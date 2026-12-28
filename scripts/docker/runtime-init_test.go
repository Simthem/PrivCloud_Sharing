package main

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func TestValidateRuntimeCommand(t *testing.T) {
	accepted := [][]string{
		{"runtime-init", "node", "./scripts/docker/entrypoint.mjs"},
		{"runtime-init", runtimeNodePath, runtimeEntrypointPath},
	}
	for _, arguments := range accepted {
		if err := validateRuntimeCommand(arguments); err != nil {
			t.Fatalf("expected command to be accepted: %v", err)
		}
	}

	rejected := [][]string{
		{"runtime-init"},
		{"runtime-init", "/bin/sh", "-c"},
		{"runtime-init", "node", "-e"},
		{"runtime-init", "node", "../attacker.mjs"},
		{"runtime-init", "node", "./scripts/docker/entrypoint.mjs", "extra"},
	}
	for _, arguments := range rejected {
		if err := validateRuntimeCommand(arguments); err == nil {
			t.Fatalf("expected command to be rejected: %#v", arguments)
		}
	}
}

func TestHealthcheckArgument(t *testing.T) {
	if !isHealthcheck([]string{"runtime-init", "healthcheck"}) {
		t.Fatal("expected the health probe to be accepted")
	}
	for _, arguments := range [][]string{
		{"runtime-init"},
		{"runtime-init", "node"},
		{"runtime-init", "healthcheck", "-e"},
	} {
		if isHealthcheck(arguments) {
			t.Fatalf("unexpected health probe: %#v", arguments)
		}
	}
}

func TestWithoutNodeOptions(t *testing.T) {
	kept := withoutNodeOptions([]string{
		"BACKEND_PORT=8080",
		"NODE_OPTIONS=--require /opt/app/backend/global-agent-bootstrap.js",
		"NODE_OPTIONS_NOTE=kept",
	})
	if fmt.Sprint(kept) != "[BACKEND_PORT=8080 NODE_OPTIONS_NOTE=kept]" {
		t.Fatalf("unexpected environment: %v", kept)
	}
}

func TestCopyMissingConcurrent(t *testing.T) {
	source := t.TempDir()
	destination := t.TempDir()

	for index := 0; index < 64; index++ {
		name := filepath.Join(source, fmt.Sprintf("asset-%02d.txt", index))
		if err := os.WriteFile(name, []byte(name), 0644); err != nil {
			t.Fatal(err)
		}
	}

	const workers = 32
	start := make(chan struct{})
	errors := make(chan error, workers)
	var waitGroup sync.WaitGroup
	for index := 0; index < workers; index++ {
		waitGroup.Add(1)
		go func() {
			defer waitGroup.Done()
			<-start
			errors <- copyMissing(source, destination)
		}()
	}

	close(start)
	waitGroup.Wait()
	close(errors)
	for err := range errors {
		if err != nil {
			t.Fatalf("concurrent copy failed: %v", err)
		}
	}

	entries, err := os.ReadDir(destination)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 64 {
		t.Fatalf("copied %d assets, want 64", len(entries))
	}
}

func TestCopyMissingRefusesVolumeLinks(t *testing.T) {
	source := t.TempDir()
	if err := os.MkdirAll(filepath.Join(source, "nested"), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(source, "nested", "asset.txt"), []byte("asset"), 0644); err != nil {
		t.Fatal(err)
	}
	destination := t.TempDir()
	elsewhere := t.TempDir()
	if err := os.Symlink(elsewhere, filepath.Join(destination, "nested")); err != nil {
		t.Fatal(err)
	}
	if err := copyMissing(source, destination); err == nil {
		t.Fatal("a linked volume directory was followed")
	}
	if entries, _ := os.ReadDir(elsewhere); len(entries) != 0 {
		t.Fatalf("wrote %d entries through the link", len(entries))
	}
}

func TestEnsureTreeOwnershipSkipsOwnedPrivateChildren(t *testing.T) {
	root := t.TempDir()
	privateDirectory := filepath.Join(root, "locks")
	if err := os.Mkdir(privateDirectory, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(privateDirectory, "lock"), []byte("test"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(privateDirectory, 0000); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(privateDirectory, 0700) })

	if err := ensureTreeOwnership(root, os.Getuid(), os.Getgid()); err != nil {
		t.Fatalf("owned tree should not be traversed: %v", err)
	}
}
