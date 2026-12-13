const ligacoes = new Set(["de", "da", "do", "dos", "das", "e"]);

export function formatarNomeProprio(nome: string): string {
  return nome.normalize("NFC").trim().toLocaleLowerCase("pt-BR").split(/\s+/u)
    .map((palavra, indice) => {
      if (indice > 0 && ligacoes.has(palavra)) return palavra;
      return palavra.replace(/(?:^|['’-])\p{L}/gu, inicio => inicio.toLocaleUpperCase("pt-BR"));
    })
    .join(" ");
}
