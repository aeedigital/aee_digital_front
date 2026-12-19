import type { Metadata } from "next";

import "@/lib/v2/estilos/tema.css";
import "@/lib/v2/estilos/telas.css";
import "@/lib/v2/estilos/movimento.css";
import "@/lib/v2/estilos/moderno.css";
import "@/lib/v2/estilos/historico.css";

export const metadata: Metadata = {
  title: "Aliança Digital",
  description: "Cadastro anual dos centros da Aliança Espírita Evangélica",
  other: { google: "notranslate" },
};

// Visual moderno por padrão; ?tema=classico mostra o anterior (a escolha fica guardada neste navegador).
const ESCOLHER_TEMA = `(function () {
  var t = (location.search.match(/[?&]tema=(\\w+)/) || [])[1], d = document.documentElement;
  try { if (t) localStorage.setItem('aee-tema', t); else t = localStorage.getItem('aee-tema'); } catch (_) {}
  d.setAttribute('data-tema', t === 'classico' ? 'classico' : 'moderno');
})();`;

// Layout próprio do cadastro v2: não herda o cabeçalho, o Tailwind nem o login do restante do site,
// para o visual ficar idêntico ao aprovado no protótipo.
export default function V2Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" translate="no" data-tema="moderno" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ESCOLHER_TEMA }} />
      </head>
      <body className="notranslate" translate="no">
        {children}
      </body>
    </html>
  );
}
