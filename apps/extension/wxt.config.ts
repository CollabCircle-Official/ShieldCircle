import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  srcDir: ".",
  manifest: {
    name: "ShieldCircle - Web Security Auditor",
    description: "Know what protects your website. Inspect authorized browser responses locally.",
    version: "0.2.0",
    permissions: ["activeTab", "scripting", "storage", "sidePanel", "webRequest", "webNavigation"],
    optional_host_permissions: ["http://*/*", "https://*/*"],
    action: { default_title: "Open ShieldCircle" },
    side_panel: { default_path: "sidepanel.html" },
    content_security_policy: { extension_pages: "script-src 'self'; object-src 'self'" },
    icons: { 16: "icon-16.png", 32: "icon-32.png", 48: "icon-48.png", 128: "icon-128.png" }
  }
});
