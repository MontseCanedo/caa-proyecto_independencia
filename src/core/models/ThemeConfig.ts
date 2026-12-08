export type ThemeId = "day" | "night";

export interface ThemeOption {
  id: ThemeId;
  label: string;
  description: string;
}

export const AVAILABLE_THEMES: ThemeOption[] = [
  {
    id: "day",
    label: "Day",
    description: "Tema diurno claro y legible con buen contraste",
  },
  {
    id: "night",
    label: "Night",
    description: "Modo nocturno de baja luminancia y tono cálido",
  },
];

export const DEFAULT_THEME: ThemeId = "day";
