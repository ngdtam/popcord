import type { SVGProps } from 'react';
import logoUrl from '../assets/logo.png';

type IconProps = SVGProps<SVGSVGElement>;

export function BrandMark({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  return (
    <img
      src={logoUrl}
      alt=""
      aria-hidden="true"
      className={size === 'lg' ? 'brand-logo brand-logo-lg' : 'brand-logo'}
    />
  );
}

export function IconPlay(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path d="M4.5 3.25L12.5 8L4.5 12.75V3.25Z" fill="currentColor" />
    </svg>
  );
}

export function IconPause(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <rect x="4" y="3.25" width="2.75" height="9.5" rx="0.75" fill="currentColor" />
      <rect x="9.25" y="3.25" width="2.75" height="9.5" rx="0.75" fill="currentColor" />
    </svg>
  );
}

export function IconBack(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9.75 3.5L5.25 8L9.75 12.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <circle cx="7.25" cy="7.25" r="4.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10.6 10.6L13.5 13.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M4.25 4.25L11.75 11.75M11.75 4.25L4.25 11.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconSubtitles(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M4.5 9.25H7.25M9 9.25H11.5M4.5 6.75H6.25M8 6.75H11.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconFilm(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <rect x="2" y="2.75" width="12" height="10.5" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M5.25 2.75V13.25M10.75 2.75V13.25M2 6.25H5.25M2 9.75H5.25M10.75 6.25H14M10.75 9.75H14"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

export function IconTv(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <rect x="2" y="4" width="12" height="8.5" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M5.5 2L8 4L10.5 2M5.5 14H10.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconUsers(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <circle cx="6" cy="5.5" r="2.25" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M2.25 13C2.5 10.75 4 9.5 6 9.5C8 9.5 9.5 10.75 9.75 13"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="11" cy="6.25" r="1.75" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M11.25 9.75C12.75 9.95 13.75 11.05 14 13"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M3.5 8.25L6.5 11.25L12.5 4.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 5V8.5M8 11H8.01" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function IconLogout(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M6.25 2.75H4C3.31 2.75 2.75 3.31 2.75 4V12C2.75 12.69 3.31 13.25 4 13.25H6.25M10.25 11L13.25 8L10.25 5M13 8H6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M6.25 3.5L10.75 8L6.25 12.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconFullscreen(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M2.75 6V3.5C2.75 3.09 3.09 2.75 3.5 2.75H6M10 2.75H12.5C12.91 2.75 13.25 3.09 13.25 3.5V6M13.25 10V12.5C13.25 12.91 12.91 13.25 12.5 13.25H10M6 13.25H3.5C3.09 13.25 2.75 12.91 2.75 12.5V10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconVolume(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M3 6.25H5.5L9 3.5V12.5L5.5 9.75H3V6.25Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 5.5C12.25 6.2 12.65 7.05 12.65 8C12.65 8.95 12.25 9.8 11.5 10.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconVolumeMute(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M3 6.25H5.5L9 3.5V12.5L5.5 9.75H3V6.25Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M11.25 6.25L14.25 9.75M14.25 6.25L11.25 9.75"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path
        d="M13 8H3.5M7.5 4L3.25 8L7.5 12"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconRewind(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path d="M7.5 4.25L2.75 8L7.5 11.75V4.25Z" fill="currentColor" />
      <path d="M13.25 4.25L8.5 8L13.25 11.75V4.25Z" fill="currentColor" />
    </svg>
  );
}

export function IconForward(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path d="M2.75 4.25L7.5 8L2.75 11.75V4.25Z" fill="currentColor" />
      <path d="M8.5 4.25L13.25 8L8.5 11.75V4.25Z" fill="currentColor" />
    </svg>
  );
}

export function IconSkipNext(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path d="M3.5 3.75L10 8L3.5 12.25V3.75Z" fill="currentColor" />
      <rect x="11.25" y="3.75" width="1.75" height="8.5" rx="0.6" fill="currentColor" />
    </svg>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <circle cx="8" cy="8" r="2.25" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M8 2.25V3.6M8 12.4V13.75M2.25 8H3.6M12.4 8H13.75M3.93 3.93L4.89 4.89M11.11 11.11L12.07 12.07M12.07 3.93L11.11 4.89M4.89 11.11L3.93 12.07"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
