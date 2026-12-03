import { criarModelo } from "@/acoes/material";
import { Enviar, Form } from "@/components/cliente";
import { ImportarHtml } from "@/components/importar-html";
import { Cabecalho } from "@/components/ui";

export const metadata = { title: "Importar modelo" };

export default function NovoModelo() {
  return (
    <>
      <Cabecalho titulo="Importar modelo" voltar={{ href: "/previas", texto: "Prévias e modelos" }} sub="Importe um HTML, vários ZIPs ou selecione a pasta que contém vários sites. O nome de cada modelo vem da pasta ou do ZIP." />
      <Form acao={criarModelo} className="caixa max-w-[760px] p-5">
        <div className="flex flex-col gap-5">
          <ImportarHtml />
          <div>
            <Enviar>Importar modelo(s)</Enviar>
          </div>
        </div>
      </Form>
    </>
  );
}
