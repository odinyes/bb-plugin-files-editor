import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertWithinHostRoot,
  buildRevealCommand,
  revealInFileManager,
} from "./reveal.js";

describe("buildRevealCommand", () => {
  it("uses open -R on macOS for both files and directories", () => {
    expect(
      buildRevealCommand("/work/app/doc.pdf", {
        platform: "darwin",
        isDirectory: false,
      }),
    ).toEqual({ file: "open", args: ["-R", "/work/app/doc.pdf"] });

    expect(
      buildRevealCommand("/work/app/docs", {
        platform: "darwin",
        isDirectory: true,
      }),
    ).toEqual({ file: "open", args: ["-R", "/work/app/docs"] });
  });

  it("uses explorer.exe /select, on Windows", () => {
    expect(
      buildRevealCommand("C:\\work\\doc.pdf", {
        platform: "win32",
        isDirectory: false,
      }),
    ).toEqual({
      file: "explorer.exe",
      args: ["/select,C:\\work\\doc.pdf"],
      allowExitCodeOne: true,
    });
  });

  it("opens the parent directory for files and the directory itself on Linux", () => {
    expect(
      buildRevealCommand("/work/app/doc.pdf", {
        platform: "linux",
        isDirectory: false,
      }),
    ).toEqual({ file: "xdg-open", args: ["/work/app"] });

    expect(
      buildRevealCommand("/work/app/docs", {
        platform: "linux",
        isDirectory: true,
      }),
    ).toEqual({ file: "xdg-open", args: ["/work/app/docs"] });
  });
});

describe("assertWithinHostRoot", () => {
  it("accepts the root itself and nested paths", () => {
    expect(assertWithinHostRoot("/work/app", "/work/app")).toBe("/work/app");
    expect(assertWithinHostRoot("/work/app", "/work/app/sub/doc.pdf")).toBe(
      "/work/app/sub/doc.pdf",
    );
  });

  it("rejects paths outside the root including sibling prefixes", () => {
    expect(() =>
      assertWithinHostRoot("/work/app", "/work/app-other/secret.txt"),
    ).toThrow(/escapes the workspace/);
    expect(() =>
      assertWithinHostRoot("/work/app", "/work/app/../secret.txt"),
    ).toThrow(/escapes the workspace/);
  });
});

describe("revealInFileManager", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("invokes the platform command for an existing file inside root", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "files-reveal-"));
    tempDirs.push(root);
    const pdfPath = path.join(root, "report final.pdf");
    await writeFile(pdfPath, "%PDF-1.4");

    const calls: Array<{ file: string; args: readonly string[] }> = [];
    await revealInFileManager(
      { root, absolutePath: pdfPath },
      {
        platform: "darwin",
        exec: async (file, args) => {
          calls.push({ file, args });
        },
      },
    );

    expect(calls).toEqual([{ file: "open", args: ["-R", pdfPath] }]);
  });

  it("invokes the platform command for an existing directory inside root", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "files-reveal-"));
    tempDirs.push(root);
    const subDir = path.join(root, "docs");
    await mkdir(subDir);

    const calls: Array<{ file: string; args: readonly string[] }> = [];
    await revealInFileManager(
      { root, absolutePath: subDir },
      {
        platform: "darwin",
        exec: async (file, args) => {
          calls.push({ file, args });
        },
      },
    );

    expect(calls).toEqual([{ file: "open", args: ["-R", subDir] }]);
  });

  it("fails cleanly when the target does not exist on disk", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "files-reveal-"));
    tempDirs.push(root);

    await expect(
      revealInFileManager(
        { root, absolutePath: path.join(root, "missing.pdf") },
        {
          platform: "darwin",
          exec: async () => undefined,
        },
      ),
    ).rejects.toThrow(/no longer exists/);
  });

  it("tolerates explorer.exe exit code 1 on Windows", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "files-reveal-"));
    tempDirs.push(root);
    const filePath = path.join(root, "notes.txt");
    await writeFile(filePath, "hi");

    await expect(
      revealInFileManager(
        { root, absolutePath: filePath },
        {
          platform: "win32",
          exec: async () => {
            const err = Object.assign(new Error("exit 1"), { code: 1 });
            throw err;
          },
        },
      ),
    ).resolves.toBeUndefined();
  });
});
