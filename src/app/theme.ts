import { createTheme, type MantineColorsTuple } from "@mantine/core";

const brand: MantineColorsTuple = [
  "#E6FFFA",
  "#C3FFF5",
  "#8FF7E8",
  "#57ECD9",
  "#2EE2CB",
  "#16E0C4",
  "#10B8A2",
  "#0B8F7E",
  "#07695C",
  "#03453D",
];

/** 中性深色阶：以锌灰为基准，避免纯黑底色与纯白正文。 */
const dark: MantineColorsTuple = [
  "#F4F4F5",
  "#E4E4E7",
  "#A1A1AA",
  "#71717A",
  "#52525B",
  "#3F3F46",
  "#27272A",
  "#1C1C1F",
  "#141416",
  "#0E0E10",
];

const fontFamily = '"Segoe UI Variable Text", "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif';

export const theme = createTheme({
  primaryColor: "brand",
  primaryShade: { light: 6, dark: 5 },
  colors: { brand, dark },
  fontFamily,
  fontFamilyMonospace: '"Cascadia Mono", Consolas, monospace',
  headings: {
    fontFamily,
    fontWeight: "600",
    sizes: {
      h1: { fontSize: "22px", lineHeight: "1.3" },
      h2: { fontSize: "16px", lineHeight: "1.4" },
      h3: { fontSize: "14px", lineHeight: "1.4" },
      h4: { fontSize: "13px", lineHeight: "1.5" },
    },
  },
  fontSizes: {
    xs: "12px",
    sm: "13px",
    md: "14px",
    lg: "16px",
    xl: "18px",
  },
  defaultRadius: "md",
  radius: {
    xs: "4px",
    sm: "6px",
    md: "8px",
    lg: "12px",
    xl: "16px",
  },
  cursorType: "pointer",
  components: {
    Card: {
      defaultProps: { withBorder: true, radius: "lg", padding: "lg" },
      styles: {
        root: {
          backgroundColor: "var(--mantine-color-dark-6)",
          borderColor: "var(--mantine-color-dark-5)",
        },
      },
    },
    Button: { defaultProps: { size: "sm", radius: "md", autoContrast: true } },
    ActionIcon: { defaultProps: { radius: "md" } },
    Badge: { defaultProps: { radius: "xl", size: "sm" } },
    TextInput: { defaultProps: { size: "sm", radius: "md" } },
    Select: { defaultProps: { size: "sm", radius: "md" } },
    Modal: {
      defaultProps: {
        centered: true,
        radius: "lg",
        closeButtonProps: { "aria-label": "关闭对话框" },
      },
    },
    Tooltip: { defaultProps: { withArrow: true, openDelay: 250 } },
    Table: {
      defaultProps: { verticalSpacing: "sm", horizontalSpacing: "md" },
      styles: {
        th: { color: "var(--mantine-color-dark-2)", fontSize: "12px", fontWeight: "500" },
        td: { fontSize: "13px" },
      },
    },
    SegmentedControl: { defaultProps: { radius: "md", size: "xs" } },
    Switch: { defaultProps: { color: "brand", size: "md" } },
    Slider: { defaultProps: { color: "brand" } },
  },
});