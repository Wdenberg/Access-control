import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/components/configuracoes/api";
import { useOperacao, type Pessoa } from "./comum";

export function fotoAtual(pessoa: Pessoa) {
  return "/api/v1/pessoas/" + pessoa.id + "/foto?v=" + encodeURIComponent(pessoa.fotoVersao ?? "");
}

function jpeg(origem: CanvasImageSource, largura: number, altura: number) {
  if (Math.min(largura, altura) < 240) throw new Error("Imagem pequena. Aproxime a câmera ou use uma foto maior.");
  const canvas = document.createElement("canvas");
  const escala = Math.min(1, 800 / largura, 1000 / altura);
  canvas.width = Math.round(largura * escala);
  canvas.height = Math.round(altura * escala);
  const contexto = canvas.getContext("2d");
  if (!contexto) throw new Error("Não foi possível preparar a imagem.");
  contexto.drawImage(origem, 0, 0, canvas.width, canvas.height);
  const foto = canvas.toDataURL("image/jpeg", 0.9);
  return foto.length > 950000 ? canvas.toDataURL("image/jpeg", 0.75) : foto;
}

export function CapturaFoto({ atual, foto, mudar, ocupado }: {
  atual?: string; foto: string; mudar: (foto: string) => void; ocupado: (v: boolean) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const fluxo = useRef<MediaStream>();
  const [aberta, abrir] = useState(false);
  const [pronta, preparar] = useState(false);
  const [erro, aviso] = useState("");
  const sequencia = useRef(0);
  useEffect(() => () => {
    sequencia.current++;
    fluxo.current?.getTracks().forEach(t => t.stop());
  }, []);
  function fechar() {
    sequencia.current++;
    fluxo.current?.getTracks().forEach(t => t.stop());
    if (video.current) video.current.srcObject = null;
    abrir(false); preparar(false); ocupado(false);
  }
  async function iniciar() {
    aviso(""); abrir(true); ocupado(true);
    const tentativa = ++sequencia.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false,
      });
      if (!video.current || tentativa !== sequencia.current) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      fluxo.current = stream;
      video.current.srcObject = stream;
      await video.current.play();
    } catch {
      if (tentativa !== sequencia.current) return;
      fechar();
      aviso("Câmera indisponível. Confira a permissão e use HTTPS ou localhost. Você também pode escolher uma foto.");
    }
  }
  function capturar() {
    const v = video.current;
    if (!v) return;
    try { mudar(jpeg(v, v.videoWidth, v.videoHeight)); fechar(); }
    catch { aviso("Aguarde a câmera focar e tente novamente."); }
  }
  async function importar(arquivo?: File) {
    if (!arquivo) return;
    const tentativa = ++sequencia.current;
    aviso(""); ocupado(true);
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type) || arquivo.size > 10485760)
        throw new Error("Escolha um JPEG, PNG ou WebP de até 10 MB.");
      const bitmap = await createImageBitmap(arquivo);
      try { if (tentativa === sequencia.current) mudar(jpeg(bitmap, bitmap.width, bitmap.height)); }
      finally { bitmap.close(); }
    } catch (e) { aviso(e instanceof Error && !(e instanceof DOMException) ? e.message : "Não foi possível abrir a foto."); }
    finally { if (tentativa === sequencia.current) ocupado(false); }
  }
  return <fieldset className="foto-morador">
    <legend>Foto do morador</legend>
    <p>Centralize o rosto, olhe de frente e use luz uniforme. Inclua apenas uma pessoa.</p>
    <video ref={video} hidden={!aberta} muted playsInline autoPlay onCanPlay={() => preparar(true)} aria-label="Prévia da câmera"/>
    {!aberta && (foto || atual) && <Image unoptimized src={foto || atual!} width={240} height={300}
      alt={foto ? "Prévia da nova foto" : "Foto atual do morador"}/>}
    <div className="portaria-acoes">
      {aberta ? <>
        <button type="button" className="btn btn-primary" onClick={capturar} disabled={!pronta}>Tirar foto</button>
        <button type="button" className="btn btn-secondary" onClick={fechar}>Fechar câmera</button>
      </> : <>
        <button type="button" className="btn btn-secondary" onClick={iniciar}>{foto ? "Tirar outra foto" : "Abrir câmera"}</button>
        {foto && <button type="button" className="btn btn-secondary" onClick={() => mudar("")}>Descartar nova foto</button>}
      </>}
    </div>
    {!aberta && <label>Escolher foto do computador ou celular
      <input className="input" type="file" accept="image/jpeg,image/png,image/webp"
        onChange={e => { void importar(e.target.files?.[0]); e.target.value = ""; }}/></label>}
    {erro && <p role="alert">{erro}</p>}
  </fieldset>;
}

type Terminal = { id: string; nome: string; userId: string | null; http: boolean };

export function DestinoFoto({ pessoaId }: { pessoaId?: string }) {
  const [lista, atualizar] = useState<Terminal[]>();
  const [id, selecionar] = useState("");
  useEffect(() => {
    let ativo = true;
    api<{ terminais: Terminal[] }>("/faciais/fotos" + (pessoaId ? "?pessoaId=" + encodeURIComponent(pessoaId) : ""))
      .then(r => { if (ativo) atualizar(r.terminais); }).catch(() => { if (ativo) atualizar([]); });
    return () => { ativo = false; };
  }, [pessoaId]);
  const escolhido = lista?.find(d => d.id === id);
  if (!lista) return <p role="status">Consultando terminais…</p>;
  if (!lista.length) return <p>Envio indisponível. Confira os terminais de foto configurados no servidor.</p>;
  return <>
    {lista.map(d => d.userId && <p key={d.id}>Foto enviada para {d.nome} · ID {d.userId}</p>)}
    <label>Destino da foto<select className="input" name="terminalFoto" value={id} required={!!pessoaId}
      onChange={e => selecionar(e.target.value)}>
      <option value="">{pessoaId ? "Selecione o terminal" : "Salvar somente no ZartDomus"}</option>
      {lista.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
    </select></label>
    {escolhido && <>
      <p>O terminal receberá nome, matrícula e foto. O envio não autoriza a entrada.</p>
      {escolhido.http && <p role="note">Conexão HTTP sem criptografia até o terminal. Use apenas na rede isolada de bancada.</p>}
      <label>Usuário do terminal<input className="input" name="loginFoto" autoComplete="off" required maxLength={100}/></label>
      <label>Senha do terminal<input className="input" name="senhaFoto" autoComplete="off" type="password" required maxLength={256}/></label>
      {pessoaId && <button className="btn btn-primary">Enviar foto ao terminal</button>}
    </>}
  </>;
}

export async function sincronizarFoto(pessoa: Pessoa, f: FormData) {
  const r = await api<{ userId: string }>("/faciais/fotos", "POST", {
    pessoaId: pessoa.id, versao: pessoa.fotoVersao, dispositivoId: f.get("terminalFoto"),
    login: f.get("loginFoto"), password: f.get("senhaFoto"),
  });
  return "Foto confirmada pelo terminal. ID do usuário " + r.userId + ".";
}

export function ReenviarFoto({ pessoa, aoEnviar }: { pessoa: Pessoa; aoEnviar?: () => void }) {
  const op = useOperacao();
  const [versao, recarregar] = useState(0);
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    aoEnviar?.();
    void op.executar(async () => {
      op.setAviso(await sincronizarFoto(pessoa, f));
      recarregar(v => v + 1);
    });
  }
  return <form className="config-form" onSubmit={enviar}>
    <fieldset className="foto-morador" disabled={op.ocupado}>
      <legend>Foto salva no ZartDomus</legend>
      <DestinoFoto key={versao} pessoaId={pessoa.id}/>
      <p role="status">{op.ocupado ? "Enviando foto…" : op.aviso}</p>
      {op.erro && <p role="alert">{op.erro}</p>}
    </fieldset>
  </form>;
}
