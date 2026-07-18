import React from 'react';

export interface AkilioWordmarkProps {
  className?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

function AkilioWordmark({ className, primaryColor = '#6D28D9', secondaryColor = '#0F1B3D' }: AkilioWordmarkProps) {
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320" role="img" aria-labelledby="title desc">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M90 235 L175 78 Q186 58 208 58 Q230 58 241 78 L326 235"
              stroke={primaryColor} strokeWidth="30"/>
        <path d="M91 235 H142" stroke={primaryColor} strokeWidth="30"/>
        <circle cx="186" cy="223" r="17" fill={primaryColor} stroke="none"/>

        <path d="M365 62 V238" stroke={secondaryColor} strokeWidth="30"/>
        <path d="M365 168 L458 84" stroke={secondaryColor} strokeWidth="30"/>
        <path d="M398 139 L468 238" stroke={secondaryColor} strokeWidth="30"/>

        <path d="M520 118 V238" stroke={secondaryColor} strokeWidth="30"/>
        <circle cx="520" cy="72" r="16" fill={primaryColor} stroke="none"/>

        <path d="M598 62 V205 Q598 238 628 238 H650" stroke={secondaryColor} strokeWidth="30"/>

        <path d="M710 118 V238" stroke={secondaryColor} strokeWidth="30"/>
        <circle cx="710" cy="72" r="16" fill={primaryColor} stroke="none"/>

        <circle cx="855" cy="178" r="66" stroke={primaryColor} strokeWidth="30"/>
      </g>
    </svg>
  );
}

export default AkilioWordmark;
