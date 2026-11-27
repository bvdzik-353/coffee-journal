import type { SVGProps } from 'react';

interface CoffeeBeanIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

export function CoffeeBeanIcon({ size = 24, ...props }: CoffeeBeanIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M19.6 5.3c-2.7-2.2-7.4-1.7-11 1.3-4.1 3.4-5.1 8.7-2.3 11.6s7.5 2.2 11.2-1.4c3.4-3.2 4.8-8.8 2.1-11.5Z" />
      <path d="M8 6c3.7 2.1 5.9 5.4 6.3 8.1.3 2.2-.5 4.4-2.3 6.1" />
    </svg>
  );
}
