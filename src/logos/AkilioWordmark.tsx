import React from "react";

export interface AkilioWordmarkProps {
  className?: string;
  primaryColor?: string;
  secondaryColor?: string;
  style?: React.CSSProperties;
}

function AkilioWordmark({
  className,
  primaryColor = '#0F766E',
  secondaryColor = '#0F1B3D',
  style,
}: AkilioWordmarkProps) {
  return (
    <svg
      className={className}
      style={style}
      viewBox='0 0 1000 320'
      xmlns='http://www.w3.org/2000/svg'
    >
      <g id='Group'>
        <path
          id='Path'
          fill='none'
          stroke={primaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 90 235 L 175 78 C 182.333333 64.666667 193.333333 58 208 58 C 222.666667 58 233.666667 64.666667 241 78 L 326 235'
        />
        <path
          id='path1'
          fill='none'
          stroke={primaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 91 235 L 142 235'
        />
        <path
          id='path2'
          fill={primaryColor}
          stroke='none'
          d='M 203 223 C 203 232.38884 195.38884 240 186 240 C 176.61116 240 169 232.38884 169 223 C 169 213.61116 176.61116 206 186 206 C 195.38884 206 203 213.61116 203 223 Z'
        />
        <path
          id='path3'
          fill='none'
          stroke={secondaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 365 62 L 365 238'
        />
        <path
          id='path4'
          fill='none'
          stroke={secondaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 365 168 L 458 84'
        />
        <path
          id='path5'
          fill='none'
          stroke={secondaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 398 139 L 468 238'
        />
        <path
          id='path6'
          fill='none'
          stroke={secondaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 520 118 L 520 238'
        />
        <path
          id='path7'
          fill={primaryColor}
          stroke='none'
          d='M 536 72 C 536 80.836548 528.836548 88 520 88 C 511.163452 88 504 80.836548 504 72 C 504 63.163452 511.163452 56 520 56 C 528.836548 56 536 63.163452 536 72 Z'
        />
        <path
          id='path8'
          fill='none'
          stroke={secondaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 598 62 L 598 205 C 598 227 608 238 628 238 L 650 238'
        />
        <path
          id='path9'
          fill='none'
          stroke={secondaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 710 118 L 710 238'
        />
        <path
          id='path10'
          fill={primaryColor}
          stroke='none'
          d='M 726 72 C 726 80.836548 718.836548 88 710 88 C 701.163452 88 694 80.836548 694 72 C 694 63.163452 701.163452 56 710 56 C 718.836548 56 726 63.163452 726 72 Z'
        />
        <path
          id='path11'
          fill='none'
          stroke={primaryColor}
          strokeWidth='30'
          strokeLinecap='round'
          strokeLinejoin='round'
          d='M 921 178 C 921 214.45079 891.450806 244 855 244 C 818.549194 244 789 214.45079 789 178 C 789 141.54921 818.549194 112 855 112 C 891.450806 112 921 141.54921 921 178 Z'
        />
      </g>
    </svg>
  );
}

export default AkilioWordmark;
