# jsdiff with a bounded applyPatches

This local package replaces `diff`. The advisory CVE-2026-147505
(SNYK-JS-DIFF-24169313) covers every release up to 9.0.0, the latest one, and
has no patched release as of December 11, 2026. The fix is merged upstream
(kpdecker/jsdiff commit a2919b0, pull request 740) but not published.

`applyPatches()` called itself once per file section. With synchronous
`loadFile` and `patched` callbacks, a patch holding thousands of sections grew
the stack until a `RangeError` stopped the process. This copy is the CommonJS
build of jsdiff 8.0.4, unchanged except for `libcjs/patch/apply.js`, where
`applyPatches()` takes the loop of the upstream fix: synchronous callbacks
continue the loop, an asynchronous callback resumes it. Source maps are left
out.

The only installed consumer is `ts-node`, which loads `diffLines` in its REPL.
The backend and scripts manifests use a local dependency and the `$diff`
override so npm resolves this path. Keep `vendor/` with the manifests and lock
files in CI and Docker build contexts: the runtime image copies this directory
because `node_modules/diff` links to it. Revisit the replacement when a jsdiff
release contains the fix.
