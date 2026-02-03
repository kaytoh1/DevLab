#!/usr/bin/env node
import { Command } from "commander";
import { execa } from "execa";
import fs from "node:fs";
import path from "node:path";

// ==================================================
// CLI setup
// ==================================================
const program = new Command();

program
  .name("devlab")
  .description("DevLab CLI - local platform tooling")
  .version("0.1.0");

// ==================================================
// Paths
// ==================================================
const PROJECT_ROOT = process.cwd();
const COMPOSE_FILE = path.join(
  PROJECT_ROOT,
  "infra",
  "compose",
  "docker-compose.yml"
);

// ==================================================
// Output helpers (NO console.log)
// ==================================================
function out(message: string) {
  process.stdout.write(message + "\n");
}

function err(message: string) {
  process.stderr.write(message + "\n");
}

// ==================================================
// Helpers
// ==================================================
async function check(cmd: string, args: string[] = []) {
  try {
    const { stdout } = await execa(cmd, args);
    return { ok: true, message: stdout.trim() };
  } catch (e: any) {
    return {
      ok: false,
      message: e?.shortMessage || e?.message || "unknown error"
    };
  }
}

async function checkPort(port: number) {
  const r = await check("bash", [
    "-lc",
    `lsof -i :${port} -sTCP:LISTEN -n -P || true`
  ]);

  return {
    ok: r.message.length === 0,
    message: r.message.length ? "in use" : "free"
  };
}

// ==================================================
// Command: doctor
// ==================================================
program
  .command("doctor")
  .description("Validate environment and project state")
  .action(async () => {
    out("DevLab doctor\n");

    let failed = false;

    const node = await check("node", ["-v"]);
    node.ok ? out(`[OK] Node ${node.message}`) : (err(`[ERROR] Node ${node.message}`), failed = true);

    const docker = await check("docker", ["--version"]);
    docker.ok ? out(`[OK] Docker ${docker.message}`) : (err(`[ERROR] Docker ${docker.message}`), failed = true);

    const compose = await check("docker", ["compose", "version"]);
    compose.ok ? out(`[OK] Docker Compose ${compose.message}`) : (err(`[ERROR] Docker Compose ${compose.message}`), failed = true);

    const p5432 = await checkPort(5432);
    p5432.ok ? out("[OK] Port 5432 free") : (err("[ERROR] Port 5432 in use"), failed = true);

    const p6379 = await checkPort(6379);
    p6379.ok ? out("[OK] Port 6379 free") : (err("[ERROR] Port 6379 in use"), failed = true);

    if (fs.existsSync(COMPOSE_FILE)) {
      out("[OK] docker-compose.yml found");
    } else {
      err("[ERROR] docker-compose.yml not found");
      err(`Expected at: ${COMPOSE_FILE}`);
      failed = true;
    }

    if (failed) {
      err("\nEnvironment has issues");
      process.exit(1);
    } else {
      out("\nEnvironment ready");
    }
  });

// ==================================================
// Command: up
// ==================================================
program
  .command("up")
  .description("Start project infrastructure")
  .action(async () => {
    out("Starting infrastructure\n");

    const doctor = await execa("node", [process.argv[1], "doctor"], {
      reject: false
    });

    if (doctor.exitCode !== 0) {
      err("\nAborted: environment not ready");
      process.exit(1);
    }

    await execa(
      "docker",
      ["compose", "-f", COMPOSE_FILE, "up", "-d"],
      { stdio: "inherit" }
    );

    await execa(
      "docker",
      ["compose", "-f", COMPOSE_FILE, "ps"],
      { stdio: "inherit" }
    );

    out("\nInfrastructure running");
  });

// ==================================================
// Command: down
// ==================================================
program
  .command("down")
  .description("Stop project infrastructure")
  .option("-v, --volumes", "Remove volumes")
  .action(async (options) => {
    const args = ["compose", "-f", COMPOSE_FILE, "down"];
    if (options.volumes) args.push("--volumes");

    await execa("docker", args, { stdio: "inherit" });

    out("Infrastructure stopped");
  });

// ==================================================
// Command: logs
// ==================================================
program
  .command("logs")
  .description("Show docker logs")
  .option("-s, --service <name>", "Service name")
  .option("-e, --errors", "Only errors")
  .option("--since <time>", "Since time (5m, 1h)")
  .action(async (options) => {
    const args = [
      "compose",
      "-f",
      COMPOSE_FILE,
      "logs",
      "--tail",
      "200",
      "--timestamps"
    ];

    if (options.since) args.push("--since", options.since);
    if (options.service) args.push(options.service);

    const proc = execa("docker", args, {
      stdio: options.errors ? "pipe" : "inherit"
    });

    if (options.errors) {
      proc.stdout?.on("data", (chunk) => {
        const line = chunk.toString();
        if (/error|fail|fatal|panic|exception/i.test(line)) {
          process.stdout.write(line);
        }
      });
    }

    await proc;
  });

// ==================================================
// Command: logs:triage
// ==================================================
program
  .command("logs:triage")
  .description("Analyze logs and summarize issues")
  .action(async () => {
    out("DevLab logs triage\n");

    const { stdout } = await execa(
      "docker",
      ["compose", "-f", COMPOSE_FILE, "logs", "--tail", "300"],
      { reject: false }
    );

    const patterns = {
      memory: /out of memory|oom|overcommit/i,
      network: /connection refused|cannot assign requested address/i,
      auth: /permission denied|authentication failed/i,
      crash: /panic|fatal|segmentation fault/i,
      warning: /warning/i
    };

    const counts: Record<string, number> = {
      memory: 0,
      network: 0,
      auth: 0,
      crash: 0,
      warning: 0
    };

    stdout.split("\n").forEach((line) => {
      for (const key in patterns) {
        if (patterns[key as keyof typeof patterns].test(line)) {
          counts[key]++;
        }
      }
    });

    let hasFindings = false;

    for (const [key, value] of Object.entries(counts)) {
      if (value > 0) {
        out(`[WARN] ${key}: ${value} occurrence(s)`);
        hasFindings = true;
      }
    }

    if (!hasFindings) {
      out("[OK] No relevant issues detected");
    } else {
      out("\n[INFO] Review full logs for more details");
    }
  });

// ==================================================
// Parse
// ==================================================
program.parse(process.argv);

