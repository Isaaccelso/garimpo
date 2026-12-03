"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useContext, useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";

import { Enviar, Fechavel, Form, type Resultado } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";

type AcaoEditar = (estado: Resultado, dados: FormData) => Promise<Resultado>;
type AcaoExcluir = Exclude<NonNullable<ComponentProps<"form">["action"]>, string>;

function CancelarEdicao() {
  const fechar = useContext(Fechavel);

  return (
    <button type="button" onClick={() => fechar?.()} className="btn btn-fantasma">
      Cancelar
    </button>
  );
}

function SalvarEdicao({ desabilitado }: { desabilitado: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" className="btn btn-acao" disabled={pending || desabilitado} aria-busy={pending}>
      {pending ? "Salvando…" : "Salvar alterações"}
    </button>
  );
}

function FormEditarNota({ texto, editar }: { texto: string; editar: AcaoEditar }) {
  const [textoAtual, setTextoAtual] = useState(texto);
  const mudou = textoAtual.trim() !== texto.trim();

  return (
    <Form acao={editar} fecharAoSalvar className="flex flex-col gap-4">
      <label className="flex flex-col gap-2">
        <span className="text-[13px] text-tinta-2">Texto da anotação</span>
        <textarea
          name="texto"
          defaultValue={texto}
          onChange={(evento) => setTextoAtual(evento.currentTarget.value)}
          maxLength={4000}
          required
          rows={6}
          className="campo min-h-36 resize-y"
        />
      </label>
      <p className="-mt-2 text-[12px] text-tinta-3">Até 4.000 caracteres.</p>
      <div className="flex justify-end gap-2">
        <CancelarEdicao />
        <SalvarEdicao desabilitado={!mudou} />
      </div>
    </Form>
  );
}

export function NotaAcoes({ texto, editar, excluir }: { texto: string; editar: AcaoEditar; excluir: AcaoExcluir }) {
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);

  return (
    <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
      <Gaveta
        rotulo={
          <>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Editar anotação</span>
          </>
        }
        icone={null}
        titulo="Editar anotação"
        descricao="Atualize o texto e salve as alterações."
        botao="btn btn-fantasma btn-sm h-9 w-9 p-0 text-tinta-3 hover:text-acao"
      >
        <FormEditarNota texto={texto} editar={editar} />
      </Gaveta>

      <form action={excluir}>
        {confirmandoExclusao ? (
          <div role="group" aria-label="Confirmar exclusão da anotação" className="flex flex-wrap items-center justify-end gap-2">
            <span role="status" aria-live="polite" className="text-[12px] text-tinta-2">
              Excluir anotação?
            </span>
            <button type="button" onClick={() => setConfirmandoExclusao(false)} className="btn btn-fantasma btn-sm">
              Cancelar
            </button>
            <Enviar className="btn btn-perigo btn-sm" pendente="Excluindo…">
              Excluir
            </Enviar>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmandoExclusao(true)}
            className="btn btn-fantasma btn-sm h-9 w-9 p-0 text-tinta-3 hover:text-erro"
            aria-label="Excluir anotação"
            title="Excluir anotação"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </form>
    </div>
  );
}
