export interface WidgetTextProps {
  text: string;
  isLarge?: boolean;
}

/** In a stat cell the figure inherits the cell's stat role and its sentiment color. */
export const WidgetText = ({ text, isLarge = false }: WidgetTextProps) =>
  isLarge ? <span className="text-2xl figure text-card-foreground">{text}</span> : <>{text}</>;
