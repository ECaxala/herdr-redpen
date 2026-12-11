import { test } from "node:test";
import assert from "node:assert/strict";
import { ENGINE, copyWith, engineLocator } from "../mods/redpen/host.js";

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
