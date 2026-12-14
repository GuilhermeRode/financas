import { defineConfig, type Plugin } from "vite"
import react from "@vitejs/plugin-react"

// CSP só no build: o servidor de dev injeta scripts inline que ela bloquearia.
// O GitHub Pages não deixa configurar cabeçalhos, então vai como <meta>.
const csp: Plugin = {
  name: "csp",
  apply: "build",
  transformIndexHtml: (html) =>
    html.replace(
      "<head>",
      `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'" />
    <meta name="referrer" content="no-referrer" />`,
    ),
}

export default defineConfig({
  base: "./",
  plugins: [react(), csp],
})
