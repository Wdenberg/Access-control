import { z } from "zod";
import { dispositivoSchema, pontoSchema, atualizarDispositivoSchema, atualizarPontoSchema } from "@/modules/dispositivos/dispositivo.schema";
import { useState, type FormEvent } from "react";

export type Ponto = {
  id: string; codigo: string; nome: string; tipo: z.infer<typeof pontoSchema>["tipo"]; ativo: boolean;
  enderecoIp: string | null; porta: number | null;
};
export type Dispositivo = {
  id: string; pontoId: string; tipo: z.infer<typeof dispositivoSchema>["tipo"]; modelo: string;
  ativo: boolean; firmware: string | null; numeroSerie: string | null; macAddress: string | null;
  faixa: string; responsavelAcionamento: boolean; ultimaAtividadeSimulada: string | null; ultimaComunicacao: string | null;
  estadoComunicacaoSimulada: "ONLINE" | "TIMEOUT" | null;
};
export type Alterar = (path: string, method: "POST" | "PATCH", dados: unknown) => Promise<boolean>;
type FormProps = { alterar: Alterar; erro: (msg: string) => void };

function problemas(e: z.ZodError) {
  return e.issues.map(i => [i.path.join("."), i.message].filter(Boolean).join(" — ")).join(". ");
}

export function FormPonto({ ponto, alterar, erro }: FormProps & { ponto?: Ponto }) {
  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const vazio = ponto ? null : undefined;
    const schema = ponto ? atualizarPontoSchema : pontoSchema;
    const r = schema.safeParse({
      codigo: f.get("codigo"), nome: f.get("nome"), tipo: f.get("tipo"), ativo: f.has("ativo"),
      enderecoIp: f.get("enderecoIp") || vazio, porta: f.get("porta") ? Number(f.get("porta")) : vazio,
    });
    if (!r.success) { erro(problemas(r.error)); return; }
    if (await alterar(ponto ? "/access-points/" + ponto.id : "/access-points", ponto ? "PATCH" : "POST", r.data)) {
      if (!ponto) form.reset();
      form.closest("details")?.removeAttribute("open");
    }
  }
  return <details className="config-details"><summary>{ponto ? "Editar ponto" : "Cadastrar ponto"}</summary>
    <form className="config-form" onSubmit={salvar}>
      <label>Código<input className="input" name="codigo" defaultValue={ponto?.codigo} required /></label>
      <label>Nome do ponto<input className="input" name="nome" defaultValue={ponto?.nome} required /></label>
      <label>Tipo de ponto<select className="input" name="tipo" defaultValue={ponto?.tipo}>
        {pontoSchema.shape.tipo.options.map(t => <option key={t} value={t}>{t.toLowerCase().replaceAll("_"," ")}</option>)}
      </select></label>
      <label>Endereço IP<input className="input" name="enderecoIp" defaultValue={ponto?.enderecoIp ?? ""} /></label>
      <label>Porta<input className="input" name="porta" type="number" min={1} max={65535} defaultValue={ponto?.porta ?? ""} /></label>
      <label><input type="checkbox" name="ativo" defaultChecked={ponto?.ativo ?? true} /> Ponto ativo</label>
      <button className="btn btn-primary">Salvar ponto</button>
    </form>
  </details>;
}

export function FormDispositivo({ dispositivo: d, pontos, alterar, erro }: FormProps & { dispositivo?: Dispositivo; pontos: Ponto[] }) {
  const tipoInicial = d?.tipo ?? dispositivoSchema.shape.tipo.options[0];
  const [tipo, setTipo] = useState<string>(tipoInicial);
  const usaFaixa = ["IDUHF", "IDUHF_LITE", "HIKVISION_LPR"].includes(tipo);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const vazio = d ? null : undefined;
    const schema = d ? atualizarDispositivoSchema : dispositivoSchema;
    const r = schema.safeParse({
      ...(usaFaixa ? { faixa: f.get("faixa") } : {}),
      modelo: f.get("modelo"), pontoId: f.get("pontoId"), tipo: f.get("tipo"), ativo: f.has("ativo"),
      firmware: f.get("firmware") || vazio, numeroSerie: f.get("numeroSerie") || vazio,
      macAddress: f.get("macAddress") || vazio, responsavelAcionamento: f.has("responsavelAcionamento"),
    });
    if (!r.success) { erro(problemas(r.error)); return; }
    if (await alterar(d ? "/devices/" + d.id : "/devices", d ? "PATCH" : "POST", r.data)) {
      if (!d) { form.reset(); setTipo(tipoInicial); }
      form.closest("details")?.removeAttribute("open");
    }
  }
  return <details className="config-details"><summary>{d ? "Editar dispositivo" : "Vincular dispositivo"}</summary>
    <form className="config-form" onSubmit={salvar}>
      <label>Ponto de acesso<select className="input" name="pontoId" defaultValue={d?.pontoId} required>
        {pontos.filter(p => p.ativo || p.id === d?.pontoId).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select></label>
      <label>Tipo de dispositivo<select className="input" name="tipo" value={tipo} onChange={e => setTipo(e.target.value)}>
        {dispositivoSchema.shape.tipo.options.map(t => <option key={t}>{t}</option>)}
      </select></label>
      {usaFaixa && <label>Faixa (UHF e LPR)<input className="input" name="faixa" maxLength={64} defaultValue={d?.faixa ?? "1"} required /></label>}
      <label>Modelo<input className="input" name="modelo" defaultValue={d?.modelo} required /></label>
      <label>Firmware<input className="input" name="firmware" defaultValue={d?.firmware ?? ""} /></label>
      <label>Número de série<input className="input" name="numeroSerie" defaultValue={d?.numeroSerie ?? ""} /></label>
      <label>Endereço MAC<input className="input" name="macAddress" defaultValue={d?.macAddress ?? ""} /></label>
      <label><input type="checkbox" name="ativo" defaultChecked={d?.ativo ?? true} /> Dispositivo ativo</label>
      <label><input type="checkbox" name="responsavelAcionamento" defaultChecked={d?.responsavelAcionamento} /> Responsável pelo acionamento do ponto</label>
      <button className="btn btn-primary">Salvar dispositivo</button>
    </form>
  </details>;
}
