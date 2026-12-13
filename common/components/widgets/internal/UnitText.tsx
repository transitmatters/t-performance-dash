interface UnitTextProps {
  text: string;
  isLarge?: boolean;
}

export const UnitText = ({ text }: UnitTextProps) => (
  // Regular weight, so the unit stays quieter than the semibold figure it rides beside.
  <span className="text-sm font-normal text-muted-foreground">{text}</span>
);
