"""Exercise the production frontend in the system WebKitGTK, not Playwright's WebKit.
Synthetic data only. This is separate from the packaged-app launch smoke test.
"""
import json
import sys
import time
import gi

gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gtk, WebKit2, GLib

window = Gtk.Window()
window.set_default_size(1320, 860)
view = WebKit2.WebView.new_with_context(WebKit2.WebContext.new_ephemeral())
window.add(view)
window.show_all()
manager = view.get_user_content_manager()
manager.register_script_message_handler("verification")
result = {"ok": False}

def finish(ok, message):
    result["ok"] = ok
    print(message, flush=True)
    Gtk.main_quit()

def received(_manager, value):
    message = value.get_js_value().to_string()
    print(message, flush=True)
    if message.startswith("PASS:"):
        finish(True, "WebKitGTK navigation verified")
    elif message.startswith("FAIL:"):
        finish(False, "WebKitGTK navigation failed")

manager.connect("script-message-received::verification", received)
view.connect("web-process-terminated", lambda *_: finish(False, "WebKit web process terminated"))
script = r"""
(() => {
  const report = s => window.webkit.messageHandlers.verification.postMessage(s);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function waitFor(fn, description) {
    for (let i = 0; i < 160; i++) {
      const value = fn();
      if (value) return value;
      await sleep(100);
    }
    throw new Error("Missing " + description);
  }
  async function run() {
    const ua = navigator.userAgent;
    if (!/AppleWebKit\//.test(ua) || /Chrome\//.test(ua) || !/Linux/.test(ua))
      throw new Error("Unexpected engine: " + ua);
    if (typeof document.startViewTransition !== "function")
      throw new Error("View Transitions API unavailable; cannot exercise the crash guard");
    let calls = 0;
    const native = document.startViewTransition.bind(document);
    document.startViewTransition = (...args) => { calls++; return native(...args); };
    report("STEP: engine " + ua);
    const field = await waitFor(() => document.querySelector('.home-start input.home-hero-input'), "new manuscript input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(field, "Linux verification");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(100);
    // Synthetic keydown does not execute the browser's default form submission.
    const submit = field.closest("form").querySelector('button[type="submit"]');
    report("STEP: submitting manuscript form");
    submit.click();
    await waitFor(() => document.querySelector('input.title-input'), "manuscript editor");
    report("STEP: manuscript editor opened");
    const close = document.querySelector('[role="dialog"] button[aria-label="Close"]');
    if (close) close.click();
    await sleep(400);
    const tabs = Array.from(document.querySelectorAll(".editor-top-tabs button"));
    if (tabs.length < 5) throw new Error("Expected editor tabs");
    // All the actual rail handlers are exercised, with repeated surface changes.
    for (let round = 0; round < 3; round++) {
      for (const index of [0, 1, 2, 4, 1]) {
        const tab = document.querySelectorAll(".editor-top-tabs button")[index];
        tab.click();
        await waitFor(() => document.querySelectorAll(".editor-top-tabs button")[index]?.classList.contains("is-active"), "active tab " + index);
        report("STEP: active tab " + index + " round " + round);
        await sleep(250);
      }
    }
    if (calls !== 0 || document.documentElement.style.getPropertyValue("--vt-duration"))
      throw new Error("Unsafe view transition executed: " + calls);
    report("PASS: " + JSON.stringify({ua, calls, switches:15}));
  }
  run().catch(error => report("FAIL: " + error.message + "\n" + error.stack + "\nDOM: " + document.body.innerText.slice(0, 1800)));
})();
"""
# Script injected after page load, when real frontend assets have been loaded.
def loaded(_view, event):
    if event == WebKit2.LoadEvent.FINISHED:
        view.evaluate_javascript(script, -1, None, None, None, None, None)

view.connect("load-changed", loaded)
GLib.timeout_add_seconds(100, lambda: (finish(False, "Navigation verification timed out"), False)[1])
view.load_uri("http://127.0.0.1:4180/")
Gtk.main()
sys.exit(0 if result["ok"] else 1)
