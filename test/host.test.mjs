import { test } from "node:test";
import assert from "node:assert/strict";
import { ENGINE, INBOX, TEXT_ARG_MAX, copyWith, enginePath, engineLocator, homeLocator, passText } from "../mods/redpen/host.js";

const fakeExec = (reply) => {
  const calls = [];
  const exec = async (cmd, args) => { calls.push([cmd, ...args]); return typeof reply === "function" ? reply(args) : reply; };
  return { exec, calls };
};

test("without WSL the engine is in the app home, nothing is asked", async () => {
  const { exec, calls } = fakeExec({ code: 0, stdout: "" });
  const locate = engineLocator(exec);
  assert.equal(await locate("/Users/me/.config/herdr-app", undefined), `/Users/me/.config/herdr-app/${ENGINE}`);
  assert.equal(await locate("/home/me/.config/herdr-app", null), `/home/me/.config/herdr-app/${ENGINE}`);
  assert.deepEqual(calls, []);
});

test("with WSL a Windows app home is reached through its path in the distro", async () => {
  const { exec, calls } = fakeExec({ code: 0, stdout: "/mnt/c/Users/me/.config/herdr-app/\n" });
  const locate = engineLocator(exec);
  const home = "C:\\Users\\me\\.config\\herdr-app";
  assert.equal(await locate(home, "Ubuntu"), `/mnt/c/Users/me/.config/herdr-app/${ENGINE}`);
  assert.equal(await locate(home, "Ubuntu"), `/mnt/c/Users/me/.config/herdr-app/${ENGINE}`);
  assert.deepEqual(calls, [["wslpath", "-u", home]], "asked once per home");
});

test("with WSL a home that is already a distro path is used as it is", async () => {
  const { exec, calls } = fakeExec({ code: 0, stdout: "" });
  const locate = engineLocator(exec);
  assert.equal(await locate("/mnt/c/Users/me/.config/herdr-app", "Ubuntu"), `/mnt/c/Users/me/.config/herdr-app/${ENGINE}`);
  assert.deepEqual(calls, []);
});

test("a failing wslpath says why and is asked again next time", async () => {
  let n = 0;
  const { exec, calls } = fakeExec(() => (++n === 1 ? { code: 1, stdout: "", stderr: "wslpath: bad path" } : { code: 0, stdout: "/mnt/d/herdr\n" }));
  const locate = engineLocator(exec);
  await assert.rejects(locate("D:\\herdr", "Debian"), /wslpath D:\\herdr: wslpath: bad path/);
  assert.equal(await locate("D:\\herdr", "Debian"), `/mnt/d/herdr/${ENGINE}`);
  assert.equal(calls.length, 2);
});

test("copying goes through Herdr's clipboard when it has one", async () => {
  let written = null;
  let fellBack = false;
  await copyWith({ write_to_clipboard: (t) => { written = t; } }, "note", async () => { fellBack = true; });
  assert.equal(written, "note");
  assert.equal(fellBack, false);
});

test("copying falls back to the engine without Herdr's clipboard", async () => {
  let fellBack = null;
  await copyWith({}, "note", async (t) => { fellBack = t; });
  assert.equal(fellBack, "note");
});

const fakeFiles = () => {
  const files = new Map(), dirs = [];
  return {
    files, dirs,
    write: async (path, text) => { files.set(path, text); },
    mkdir: async (path, opts) => { dirs.push([path, opts]); },
  };
};

test("a short text stays an argument, nothing is written", async () => {
  const io = fakeFiles();
  const text = "x".repeat(TEXT_ARG_MAX);
  assert.deepEqual(await passText(text, { home: "/h", engineHome: "/h", ...io }), ["--", text]);
  assert.equal(io.files.size, 0);
});

test("a long text goes through a file in the inbox", async () => {
  const io = fakeFiles();
  const text = "ä".repeat(TEXT_ARG_MAX + 1);
  const args = await passText(text, { home: "/h", engineHome: "/h", name: "a.txt", ...io });
  assert.deepEqual(args, ["--text-file", `/h/${INBOX}/a.txt`]);
  assert.equal(io.files.get(`/h/${INBOX}/a.txt`), text);
  assert.deepEqual(io.dirs, [[`/h/${INBOX}`, { recursive: true }]]);
});

test("in WSL the app writes the Windows path and the engine reads the distro's", async () => {
  const io = fakeFiles();
  const home = "C:\\Users\\me\\.config\\herdr-app";
  const engineHome = "/mnt/c/Users/me/.config/herdr-app";
  const args = await passText("y".repeat(TEXT_ARG_MAX * 2), { home, engineHome, name: "b.txt", ...io });
  assert.deepEqual(args, ["--text-file", `${engineHome}/${INBOX}/b.txt`]);
  assert.ok(io.files.has(`${home}/${INBOX}/b.txt`));
});

test("generated names differ", async () => {
  const io = fakeFiles();
  const long = "z".repeat(TEXT_ARG_MAX + 1);
  const a = await passText(long, { home: "/h", engineHome: "/h", ...io });
  const b = await passText(long, { home: "/h", engineHome: "/h", ...io });
  assert.notEqual(a[1], b[1]);
  assert.match(a[1], /\/data\/redpen\/in\/[a-z0-9-]+\.txt$/);
});

test("the home locator gives the engine's view of the home", async () => {
  const { exec } = fakeExec({ code: 0, stdout: "/mnt/c/h\n" });
  const locate = homeLocator(exec);
  assert.equal(await locate("/home/me/h", undefined), "/home/me/h");
  assert.equal(await locate("C:\\h", "Ubuntu"), "/mnt/c/h");
});

test("on Windows without WSL the engine is redpen.exe beside the home's separators", async () => {
  const { exec, calls } = fakeExec({ code: 0, stdout: "" });
  const locate = engineLocator(exec);
  const home = "C:\\Users\\me\\.config\\herdr-app";
  assert.equal(await locate(home, undefined, "windows"), `${home}\\mods\\redpen\\bin\\redpen.exe`);
  assert.equal(enginePath("C:/Users/me/herdr/", true), "C:/Users/me/herdr/mods/redpen/bin/redpen.exe");
  assert.deepEqual(calls, []);
});

test("on Windows with WSL the Linux engine is used, without .exe", async () => {
  const { exec } = fakeExec({ code: 0, stdout: "/mnt/c/Users/me/herdr\n" });
  const locate = engineLocator(exec);
  assert.equal(await locate("C:\\Users\\me\\herdr", "Ubuntu", "windows"), `/mnt/c/Users/me/herdr/${ENGINE}`);
});

test("macOS and Linux are unchanged", async () => {
  const { exec } = fakeExec({ code: 0, stdout: "" });
  const locate = engineLocator(exec);
  assert.equal(await locate("/Users/me/h", undefined, "macos"), `/Users/me/h/${ENGINE}`);
  assert.equal(await locate("/home/me/h", undefined, "linux"), `/home/me/h/${ENGINE}`);
});
