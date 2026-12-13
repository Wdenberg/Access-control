import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

/** O texto ou o controle que acompanha o ícone fornece o nome acessível. */
export function Icone({ icon, size = 20 }: { icon: IconSvgElement; size?: number }) {
  return (
    <HugeiconsIcon
      icon={icon}
      size={size}
      strokeWidth={1.8}
      className="shrink-0"
      aria-hidden="true"
      focusable="false"
    />
  );
}
