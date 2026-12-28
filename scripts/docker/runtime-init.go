package main

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
)

const (
	maxRuntimeID          = 2147483647
	runtimeNodePath       = "/usr/local/bin/node"
	runtimeEntrypointPath = "/opt/app/scripts/docker/entrypoint.mjs"
	prSetNoNewPrivs       = 38
	accessWrite           = 2

	healthcheckScript = "const p=process.env.BACKEND_PORT||'8080';" +
		"const u=process.env.CADDY_DISABLED==='true'?`http://127.0.0.1:${p}/api/health`:'http://127.0.0.1:3000/api/health';" +
		"fetch(u).then(r=>r.ok||process.exit(1)).catch(()=>process.exit(1))"
)

func isHealthcheck(arguments []string) bool {
	return len(arguments) == 2 && arguments[1] == "healthcheck"
}

func validateRuntimeCommand(arguments []string) error {
	if len(arguments) != 3 {
		return fmt.Errorf("runtime-init only accepts: node %s", runtimeEntrypointPath)
	}

	if arguments[1] != "node" && arguments[1] != runtimeNodePath {
		return fmt.Errorf("refusing unsupported runtime executable %q", arguments[1])
	}

	entrypoint := filepath.Clean(arguments[2])
	if entrypoint != "scripts/docker/entrypoint.mjs" && entrypoint != runtimeEntrypointPath {
		return fmt.Errorf("refusing unsupported runtime entrypoint %q", arguments[2])
	}
	return nil
}

func parseRuntimeID(name string, fallback int) (int, error) {
	raw := os.Getenv(name)
	if raw == "" {
		return fallback, nil
	}
	value, err := strconv.ParseInt(raw, 10, 32)
	if err != nil || value < 1 || value > maxRuntimeID {
		return 0, fmt.Errorf("%s must be between 1 and %d", name, maxRuntimeID)
	}
	return int(value), nil
}

func copyMissing(source, destination string) error {
	if _, err := os.Lstat(source); errors.Is(err, os.ErrNotExist) {
		return nil
	} else if err != nil {
		return err
	}
	// Runs as root on a volume the application can write: a link planted
	// there must never redirect a copy.
	if existing, err := os.Lstat(destination); err == nil {
		if existing.Mode()&os.ModeSymlink != 0 || !existing.IsDir() {
			return fmt.Errorf("refusing volume entry %s", destination)
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if err := os.Mkdir(destination, 0755); err != nil && !errors.Is(err, os.ErrExist) {
		return err
	}

	sourceRoot, err := os.OpenRoot(source)
	if err != nil {
		return err
	}
	defer sourceRoot.Close()
	destinationRoot, err := os.OpenRoot(destination)
	if err != nil {
		return err
	}
	defer destinationRoot.Close()
	return copyTree(sourceRoot, destinationRoot, ".")
}

// Both roots confine every path, so a link swapped in during the copy cannot
// lead outside the image or the volume.
func copyTree(source, destination *os.Root, directory string) error {
	listing, err := source.Open(directory)
	if err != nil {
		return err
	}
	entries, err := listing.ReadDir(-1)
	closeErr := listing.Close()
	if err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}

	for _, entry := range entries {
		name := filepath.Join(directory, entry.Name())
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("refusing image symlink %s", name)
		}
		if info.IsDir() {
			if existing, err := destination.Lstat(name); err == nil {
				if existing.Mode()&os.ModeSymlink != 0 || !existing.IsDir() {
					return fmt.Errorf("refusing volume entry %s", name)
				}
			} else if !errors.Is(err, os.ErrNotExist) {
				return err
			}
			if err := destination.Mkdir(name, 0755); err != nil && !errors.Is(err, os.ErrExist) {
				return err
			}
			if err := copyTree(source, destination, name); err != nil {
				return err
			}
			continue
		}
		if !info.Mode().IsRegular() {
			continue
		}
		if _, err := destination.Lstat(name); err == nil {
			continue
		} else if !errors.Is(err, os.ErrNotExist) {
			return err
		}

		input, err := source.Open(name)
		if err != nil {
			return err
		}
		output, err := destination.OpenFile(
			name,
			os.O_WRONLY|os.O_CREATE|os.O_EXCL,
			info.Mode().Perm(),
		)
		if errors.Is(err, os.ErrExist) {
			// Blue and green share the image volume and may start at the same
			// time after a Docker daemon restart. Another container winning the
			// O_EXCL race means the default asset is already available.
			if closeErr := input.Close(); closeErr != nil {
				return closeErr
			}
			continue
		}
		if err != nil {
			_ = input.Close()
			return err
		}

		_, err = io.Copy(output, input)
		closeErr := output.Close()
		if err == nil {
			err = closeErr
		}
		inputCloseErr := input.Close()
		if err == nil {
			err = inputCloseErr
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func chownTree(path string, uid, gid int) error {
	return filepath.WalkDir(path, func(currentPath string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		return os.Lchown(currentPath, uid, gid)
	})
}

func ownershipMatches(path string, uid, gid int) (bool, error) {
	info, err := os.Lstat(path)
	if err != nil {
		return false, err
	}
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok {
		return false, fmt.Errorf("read ownership for %s: unsupported stat type", path)
	}
	return int(stat.Uid) == uid && int(stat.Gid) == gid, nil
}

func ensureTreeOwnership(path string, uid, gid int) error {
	matches, err := ownershipMatches(path, uid, gid)
	if err != nil {
		return err
	}
	if matches {
		// Caddy creates private runtime directories such as locks/ with mode
		// 0700. The root init intentionally has no DAC_OVERRIDE capability, so
		// traversing an already-correct tree would fail on the next restart.
		return nil
	}
	return chownTree(path, uid, gid)
}

func dropPrivileges(uid, gid int) error {
	if err := syscall.Setgroups([]int{}); err != nil {
		return fmt.Errorf("clear supplementary groups: %w", err)
	}
	if err := syscall.Setgid(gid); err != nil {
		return fmt.Errorf("set gid: %w", err)
	}
	if err := syscall.Setuid(uid); err != nil {
		return fmt.Errorf("set uid: %w", err)
	}
	return nil
}

// Same effect as the no-new-privileges option, for containers started without it.
func forbidNewPrivileges() {
	_, _, errno := syscall.AllThreadsSyscall6(syscall.SYS_PRCTL, prSetNoNewPrivs, 1, 0, 0, 0, 0)
	if errno != 0 {
		fmt.Fprintf(os.Stderr, "warning: no-new-privileges not applied: %v\n", errno)
	}
}

func withoutNodeOptions(environment []string) []string {
	kept := make([]string, 0, len(environment))
	for _, entry := range environment {
		if !strings.HasPrefix(entry, "NODE_OPTIONS=") {
			kept = append(kept, entry)
		}
	}
	return kept
}

func warnUnwritable(directories []string, uid, gid int) {
	for _, directory := range directories {
		if err := syscall.Access(directory, accessWrite); err != nil {
			fmt.Fprintf(
				os.Stderr,
				"warning: %s is not writable by %d:%d. Without a root start, the mounted host folder must belong to it: sudo chown -R %d:%d <host folder>\n",
				directory, uid, gid, uid, gid,
			)
		}
	}
}

func main() {
	healthcheck := isHealthcheck(os.Args)
	if !healthcheck {
		if err := validateRuntimeCommand(os.Args); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(64)
		}
	}

	uid, err := parseRuntimeID("PUID", 1000)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(64)
	}
	gid, err := parseRuntimeID("PGID", 1000)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(64)
	}

	if healthcheck {
		// Docker runs health probes as the image user. Node may preload files
		// the application can write, so it must never start as root here.
		if os.Geteuid() == 0 {
			if err := dropPrivileges(uid, gid); err != nil {
				fmt.Fprintln(os.Stderr, err)
				os.Exit(1)
			}
		}
		forbidNewPrivileges()
		err := syscall.Exec(
			runtimeNodePath,
			[]string{"node", "-e", healthcheckScript},
			withoutNodeOptions(os.Environ()),
		)
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}

	writableDirectories := []string{
		"/opt/app/backend/data",
		"/opt/app/frontend/public/img",
		"/home/privcloud-sharing/.config/caddy",
		"/home/privcloud-sharing/.local/share/caddy",
	}
	for _, directory := range writableDirectories {
		if err := os.MkdirAll(directory, 0755); err != nil {
			fmt.Fprintf(os.Stderr, "prepare %s: %v\n", directory, err)
			os.Exit(1)
		}
	}
	if os.Geteuid() == 0 {
		fmt.Printf("Preparing runtime identity %d:%d (restart-safe ownership)...\n", uid, gid)
		for _, directory := range writableDirectories {
			if err := ensureTreeOwnership(directory, uid, gid); err != nil {
				fmt.Fprintf(os.Stderr, "chown %s: %v\n", directory, err)
				os.Exit(1)
			}
		}
		if err := dropPrivileges(uid, gid); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
	} else {
		warnUnwritable(writableDirectories[:2], os.Geteuid(), os.Getegid())
	}
	forbidNewPrivileges()

	// Copy as the final runtime identity. Newly added defaults therefore get
	// the correct ownership without another privileged recursive traversal.
	if err := copyMissing("/tmp/img", "/opt/app/frontend/public/img"); err != nil {
		fmt.Fprintf(os.Stderr, "copy default images: %v\n", err)
		os.Exit(1)
	}

	// The executable and argv are intentionally fixed. Runtime behavior is
	// configured through validated environment variables in entrypoint.mjs;
	// Docker CLI arguments never become an executable or Node option.
	if err := syscall.Exec(
		runtimeNodePath,
		[]string{"node", runtimeEntrypointPath},
		os.Environ(),
	); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(126)
	}
}
