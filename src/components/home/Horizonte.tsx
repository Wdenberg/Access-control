import styles from "./home.module.css";

// As duas fachadas compartilham o mesmo módulo de janelas em perspectiva.
function Torre({ x, andares, escala = 1 }: { x: number; andares: number; escala?: number }) {
  const h = 16 * andares;
  return (
    <g transform={`translate(${x} 192) scale(${escala}) translate(0 ${-h})`}>
      <path d={`M-36 10 0 0 64 14V${h}H-36Z`} fill="var(--color-bg-primary)" />
      <path d={`M-36 10 0 0V${h}H-36Z`} fill="currentColor" fillOpacity=".12" />
      <path d={`M0 0V${h}`} />
      {Array.from({ length: andares }, (_, i) => (
        <g key={i} transform={`translate(0 ${i * 16})`}>
          <path d="M-36 14 0 4 64 18M0 7 64 21" />
          <path d="M-29 15v9m10-12v9m10-12v9M9 9v13m16-9v13m16-10v13m16-9v13" />
        </g>
      ))}
    </g>
  );
}

export function Horizonte() {
  return (
    <svg className={styles["horizonte"]} viewBox="0 0 1440 180" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="1248" cy="132" r="86" stroke="none" fill="var(--color-accent)" fillOpacity=".65" />
      <path d="M0 110h62V89h80v21h64v23h117v-9h84v29h148v-13h36v17h185v-13h120v-20h82V99h71v18h90V94h79v60h116V74h106" />
      <Torre x={32} andares={11} escala={0.86} />
      <Torre x={164} andares={7} />
      <Torre x={96} andares={6} escala={0.82} />
      <Torre x={308} andares={5} escala={0.8} />
      <Torre x={985} andares={5} escala={0.75} />
      <Torre x={1100} andares={8} />
      <Torre x={1205} andares={6} escala={0.87} />
      <Torre x={1358} andares={10} escala={1.14} />
      <Torre x={1292} andares={5} />
      <path d="M0 175h420v-13h87v13h372v-12h208v12h353" />
    </svg>
  );
}
