import Link from "next/link";

import { BuscaRastro } from "@/components/busca-rastro";
import { lerBuscaRastro } from "@/lib/busca-rastro";
import { ativo } from "@/lib/config";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Rastro" };
export const maxDuration = 180;

export default async function Rastro() {
  const usuario = await exigirUsuario();
  const [cfg, achados, busca] = await Promise.all([ativo("rastro"), db.negocio.count({ where: { origem: "rastro" } }), lerBuscaRastro(usuario.id)]);
  return (
    <>
      <header className="mb-8 max-w-[720px]">
        <p className="sobrelinha mb-2">Operação</p>
        <h1 className="text-[34px] leading-[1.02] sm:text-[44px]">O que vamos garimpar hoje?</h1>
        <p className="mt-3 text-[16px] text-tinta-3">
          O Rastro procura no Google Maps com um navegador de verdade. Sem site, nota alta e celular é o alvo mais quente.
          {achados > 0 && <> Já trouxe <b className="font-semibold text-tinta">{achados}</b> para a esteira. <Link href="/esteira" className="link">Ver negócios.</Link></>}
        </p>
      </header>
      {!cfg && (
        <div className="mb-6 rounded-[14px] border border-alerta/30 bg-alerta-suave px-5 py-4 text-[14px] text-alerta">
          O Rastro ainda não está ligado.{" "}
          <Link href="/conexoes?g=rastro" className="link text-alerta">
            Ligar em Conexões
          </Link>
          .
        </div>
      )}
      <BuscaRastro buscaInicial={busca} />
    </>
  );
}
