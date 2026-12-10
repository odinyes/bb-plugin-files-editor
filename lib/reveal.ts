import { execFile } from "node:child_process";
import { lstat } from "node:fs/promises";
import path from "node:path";

export interface RevealCommand {
  file: string;
  args: string[];
  /** `explorer.exe` commonly exits with 1 even when the window opened. */
  allowExitCodeOne?: boolean;
}

export type ExecFileFn = (
  file: string,
  args: readonly string[],
  options: { timeout: number; windowsHide: boolean },
) => Promise<void>;

/**
 * Pure command builder so every platform branch can be unit-tested without
 * spawning a real file manager.
 */
export function buildRevealCommand(
  targetPath: string,
  options: { platform: NodeJS.Platform; isDirectory: boolean },
): RevealCommand {
  if (options.platform === "darwin") {
    return { file: "open", args: ["-R", targetPath] };
  }
  if (options.platform === "win32") {
    return {
      file: "explorer.exe",
      args: [`/select,${targetPath}`],
      allowExitCodeOne: true,
    };
  }
  const openTarget = options.isDirectory ? targetPath : path.dirname(targetPath);
  return { file: "xdg-open", args: [openTarget] };
}

/**
 * Confirms that `absolutePath` stays inside `root` using host-native path
 * resolution, so a bad RPC input cannot reveal arbitrary files on disk.
 */
export function assertWithinHostRoot(root: string, absolutePath: string): string {
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(absolutePath);
  const prefix = resolvedRoot.endsWith(path.sep)
    ? resolvedRoot
    : `${resolvedRoot}${path.sep}`;
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(prefix)) {
    throw new Error("Path escapes the workspace.");
  }
  return resolvedTarget;
}

function defaultExecFile(
  file: string,
  args: readonly string[],
  options: { timeout: number; windowsHide: boolean },
): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(file, [...args], options, (error) => {
      if (error !== null) reject(error);
      else resolve();
    });
  });
}

export async function revealInFileManager(
  input: { root: string; absolutePath: string },
  deps: {
    platform?: NodeJS.Platform;
    stat?: typeof lstat;
    exec?: ExecFileFn;
  } = {},
): Promise<void> {
  const target = assertWithinHostRoot(input.root, input.absolutePath);
  const statFn = deps.stat ?? lstat;
  let stats: Awaited<ReturnType<typeof lstat>>;
  try {
    stats = await statFn(target);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    if (code === "ENOENT") {
      throw new Error("This file no longer exists on disk.");
    }
    throw error;
  }

  const command = buildRevealCommand(target, {
    platform: deps.platform ?? process.platform,
    isDirectory: stats.isDirectory(),
  });
  const exec = deps.exec ?? defaultExecFile;

  try {
    await exec(command.file, command.args, {
      timeout: 10_000,
      windowsHide: true,
    });
  } catch (error) {
    const code = (error as { code?: number | string } | null)?.code;
    if (command.allowExitCodeOne === true && code === 1) {
      return;
    }
    throw new Error(
      `Could not reveal in Finder: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
