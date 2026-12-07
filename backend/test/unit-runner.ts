import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

function collectSpecs(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return collectSpecs(entryPath);
    return entry.name.endsWith(".spec.ts") ? [entryPath] : [];
  });
}

const specs = [
  "test/oauth-account-link.spec.ts",
  "test/provider-signup-deadline.spec.ts",
  "test/team-member-verification.spec.ts",
  "test/share-expiration.spec.ts",
  "test/admin-user-list.spec.ts",
  "test/signing-language.spec.ts",
  "test/request-body-validation.spec.ts",
  "test/oauth-callback-hardening.spec.ts",
  "test/team-rotation-safety.spec.ts",
  "test/mail-language.spec.ts",
  "test/email-language-templates.spec.ts",
  "test/team-folder-limit.spec.ts",
  "test/client-address.spec.ts",
  "test/email-change.spec.ts",
  "test/config-encryption.spec.ts",
  "test/account-secrets.spec.ts",
  "test/sealed-columns.spec.ts",
  "test/sealed-column-usage.spec.ts",
  "test/team-invitation-address.spec.ts",
  "test/signing-account-binding.spec.ts",
  "test/email-template-translation.spec.ts",
  "test/microsoft-oidc.spec.ts",
  "test/team-member-removal.spec.ts",
  "test/upload-auth-renewal.spec.ts",
  "test/multipart-lifecycle.spec.ts",
  "test/pending-upload-access.spec.ts",
  "test/share-completion-recovery.spec.ts",
  "test/upload-preservation.spec.ts",
  "test/json-body-limit.spec.ts",
  "test/pdf-signature-slot.spec.ts",
  "test/upload-resend-idempotency.spec.ts",
  "test/owner-single-part-upload.spec.ts",
  "test/signing-request-validation.spec.ts",
  "test/share-never-expires.spec.ts",
  "test/reverse-share-duration.spec.ts",
  ...collectSpecs(path.resolve("src")),
  ...collectSpecs(path.resolve("test")),
  path.resolve("..", "scripts", "docker", "entrypoint.test.mjs"),
].sort();

async function runSpec(spec: string) {
  await new Promise<void>((resolve, reject) => {
    const args = spec.endsWith(".ts")
      ? ["-r", "ts-node/register", spec]
      : [spec];
    const child = spawn(process.execPath, args, {
      cwd: process.cwd(),
      env: { ...process.env, NODE_PATH: process.cwd() },
      stdio: "inherit",
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          `${path.relative(process.cwd(), spec)} failed with exit code ${code}`,
        ),
      );
    });
  });
}

void (async () => {
  for (const spec of specs) {
    console.log(`\n# ${path.relative(process.cwd(), spec)}`);
    await runSpec(spec);
  }
  console.log(`\n${specs.length} unit spec files passed`);
})();
