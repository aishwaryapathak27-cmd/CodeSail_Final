const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const { CONFIG, checkDockerReady } = require("./dockerCppRunner.cjs");

function dockerPath(hostPath) {
  return path.resolve(hostPath).split(path.sep).join("/");
}

function containerArgs(name, workspace, limits) {
  return [
    "run",
    "--rm",
    "--name", name,
    "--network", "none",
    "--memory", limits.memory,
    "--memory-swap", limits.memory,
    "--cpus", limits.cpus,
    "--pids-limit", String(limits.pidsLimit),
    "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges",
    "--read-only",
    "--tmpfs", `/tmp:rw,nosuid,nodev,size=${limits.tmpfsSize}`,
    "--user", CONFIG.user,
    "-v", `${dockerPath(workspace)}:/workspace`,
    "-w", "/workspace"
  ];
}

function runCompile(args, timeoutMs, maxBytes) {
  return new Promise((resolve, reject) => {
    const child = spawn(CONFIG.dockerBin, args, {
      windowsHide: true
    });

    let stdout = "";
    let stderr = "";
    let total = 0;
    let settled = false;

    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (error) reject(error);
      else resolve(result);
    };

    const collect = (target, chunk) => {
      total += chunk.length;

      if (total > maxBytes) {
        child.kill();
        finish(new Error("Compilation output limit exceeded."));
        return target;
      }

      return target + chunk.toString();
    };

    child.stdout.on("data", chunk => {
      stdout = collect(stdout, chunk);
    });

    child.stderr.on("data", chunk => {
      stderr = collect(stderr, chunk);
    });

    child.on("error", error => finish(error));

    child.on("close", code => {
      finish(null, { code, stdout, stderr });
    });

    const timer = setTimeout(() => {
      child.kill();
      finish(new Error("Compilation timed out."));
    }, timeoutMs);
  });
}

async function startInteractiveCpp(sourceCode, callbacks = {}) {
  if (typeof sourceCode !== "string" || !sourceCode.trim()) {
    throw new Error("Source code cannot be empty.");
  }

  if (Buffer.byteLength(sourceCode, "utf8") > CONFIG.maxSourceBytes) {
    throw new Error("Source code exceeds the size limit.");
  }

  await checkDockerReady(CONFIG.dockerBin, CONFIG.image);

  const sessionId = crypto.randomBytes(12).toString("hex");
  const compileContainer = `codesail-compile-${sessionId}`;
  const executeContainer = `codesail-interactive-${sessionId}`;

  const workspace = fs.mkdtempSync(
    path.join(os.tmpdir(), "codesail-interactive-")
  );

    let child = null;
  let closed = false;
  let terminated = false;
  let outputBytes = 0;
  let executionTimer = null;

  const maxOutputBytes = CONFIG.maxOutputBytes;

  const emit = (type, data = {}) => {
    if (typeof callbacks.onMessage === "function") {
      callbacks.onMessage({ type, ...data });
    }
  };

  const cleanup = () => {
    try {
      fs.rmSync(workspace, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 200
      });
    } catch (error) {
      console.error("Workspace cleanup failed:", error);
    }
  };

  try {
    fs.writeFileSync(
      path.join(workspace, "main.cpp"),
      sourceCode,
      "utf8"
    );

    emit("status", { message: "Compiling C++ code..." });

    const compileArgs = [
      ...containerArgs(
        compileContainer,
        workspace,
        CONFIG.compileLimits
      ),
      CONFIG.image,
      "g++",
      ...CONFIG.compilerFlags,
      "-o",
      "main",
      "main.cpp"
    ];

    const compileResult = await runCompile(
      compileArgs,
      CONFIG.compileTimeoutMs,
      maxOutputBytes
    );

    if (compileResult.code !== 0) {
      emit("compile_error", {
        stdout: compileResult.stdout,
        stderr: compileResult.stderr,
        exitCode: compileResult.code
      });

      cleanup();

      return {
        write() {},
        close() {}
      };
    }

    emit("status", { message: "Compilation successful. Running program..." });

    const executeArgs = [
      ...containerArgs(
        executeContainer,
        workspace,
        CONFIG.executeLimits
      ),
      "-i",
      CONFIG.image,
      "./main"
    ];

    child = spawn(CONFIG.dockerBin, executeArgs, {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"]
    });
child.once("spawn", () => {
  emit("ready", {
    message: "Program is ready. You can enter input now."
  });
});

    executionTimer = setTimeout(() => {
      emit("error", {
        message: "Execution timed out after 5 minutes."
      });

      terminated = true;

      child?.kill();

      spawn(CONFIG.dockerBin, ["rm", "-f", executeContainer], {
        windowsHide: true
      });
    }, 300000);

    const receiveOutput = (type, chunk) => {
      outputBytes += chunk.length;

      if (outputBytes > maxOutputBytes) {
        emit("error", { message: "Output limit exceeded." });
        child?.kill();
        return;
      }

      emit(type, { data: chunk.toString() });
    };

    child.stdout.on("data", chunk => {
      receiveOutput("stdout", chunk);
    });

    child.stderr.on("data", chunk => {
      receiveOutput("stderr", chunk);
    });

    child.on("error", error => {
      clearTimeout(executionTimer);
      emit("error", { message: error.message });
      cleanup();
    });

    child.on("close", (code, signal) => {
      clearTimeout(executionTimer);

      emit("exit", {
        exitCode: code,
        signal
      });

      cleanup();
    });

    return {
      write(input) {
        if (closed || !child || !child.stdin.writable) return;

        if (typeof input !== "string") return;

        child.stdin.write(input);
      },

            stop() {
        if (closed) return;

        closed = true;
        terminated = true;

        clearTimeout(executionTimer);

        try {
          child?.stdin.end();
          child?.kill();
        } catch {}

        // Force-stop the actual Docker container.
        spawn(CONFIG.dockerBin, ["rm", "-f", executeContainer], {
          windowsHide: true
        });

        cleanup();

        emit("terminated", {
          message: "Execution stopped by user."
        });
      },

      close() {
        this.stop();
      }
    };
  } catch (error) {
    cleanup();
    throw error;
  }
}

module.exports = {
  startInteractiveCpp
};