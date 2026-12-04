import { logoUrl } from "../assets";

/** 应用标识：统一尺寸与圆角，标题栏与侧栏共用。 */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <img
      src={logoUrl}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ display: "block", borderRadius: size / 2, flex: "0 0 auto" }}
    />
  );
}