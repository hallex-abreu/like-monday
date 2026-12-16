import Image from "next/image";

// Proporção real dos arquivos em /public (831 x 156).
const RATIO = 831 / 156;
const HEIGHT = 24;
const WIDTH = Math.round(HEIGHT * RATIO);

export function Logo({ height = HEIGHT }: { height?: number }) {
  const width = Math.round(height * RATIO);
  return (
    <>
      {/* Tema claro: logo padrão. */}
      <Image
        src="/logo.png"
        alt="Friday"
        width={WIDTH}
        height={HEIGHT}
        priority
        style={{ height, width }}
        className="block dark:hidden"
      />
      {/* Tema escuro: variante para fundos escuros. */}
      <Image
        src="/logo-dark.png"
        alt="Friday"
        width={WIDTH}
        height={HEIGHT}
        priority
        style={{ height, width }}
        className="hidden dark:block"
      />
    </>
  );
}
