import Link from "next/link";

import { CapturaLeads } from "@/components/captura-leads";
import { ativo } from "@/lib/config";
import { buscarCapturas } from "@/lib/capturas";
import { consultarSessaoInstagram } from "@/lib/captura-servico";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Captura de leads" };

export default async function Captura() {
  const usuario = await exigirUsuario();
  const [cfg, ia, achados, iniciais] = await Promise.all([
    ativo("rastro"),
    ativo("ia"),
    db.negocio.count({ where: { origem: { in: ["rastro", "leadtrack", "instagram"] } } }),
    buscarCapturas(usuario.id),
  ]);
  const temSessao = cfg ? await consultarSessaoInstagram(cfg.valores) : false;

  return (
    <>
      <header className="mb-8 max-w-[780px]">
        <p className="sobrelinha mb-2">Operação · LeadTrack</p>
        <h1 className="text-[34px] leading-[1.02] sm:text-[44px]">Captura de leads</h1>
        <p className="mt-3 text-[16px] text-tinta-3">
          Encontre negócios pelo Maps, filtre quem não tem site ou tem um site fraco e analise potenciais clientes pelos comentários do Instagram.
          {achados > 0 && <> Já trouxe <b className="font-semibold text-tinta">{achados}</b> para a esteira. <Link href="/esteira" className="link">Ver negócios.</Link></>}
        </p>
      </header>
      {!cfg && (
        <div className="mb-6 rounded-[14px] border border-alerta/30 bg-alerta-suave px-5 py-4 text-[14px] text-alerta">
          O serviço de captura ainda não está ligado. <Link href="/conexoes?g=rastro" className="link text-alerta">Configurar LeadTrack em Conexões</Link>.
        </div>
      )}
      <CapturaLeads iniciais={iniciais} fonteInicial={String(cfg?.valores.fonte ?? "scraper")} temSessao={temSessao} temIa={!!ia} />
    </>
  );
}
