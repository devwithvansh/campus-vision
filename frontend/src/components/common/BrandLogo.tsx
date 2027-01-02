export function BrandLogo({ size = 26 }: { size?: number }) {
  return <img src="/logo.svg" width={size} height={size} alt="" className="shrink-0" />;
}
