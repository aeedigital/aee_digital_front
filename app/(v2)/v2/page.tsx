"use client";

import dynamic from "next/dynamic";

// O cadastro usa recursos do navegador (endereço com "#", sessão da aba), então só roda no cliente.
const CadastroV2 = dynamic(() => import("@/lib/v2/ui/app.jsx"), { ssr: false });

export default function Page() {
  return <CadastroV2 />;
}
