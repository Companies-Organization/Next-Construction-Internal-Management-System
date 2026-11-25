'use client';
import Button, { type ButtonOwnProps } from '@mui/material/Button';
import Link from 'next/link';
import type { ReactNode } from 'react';

type LinkButtonProps = Pick<
  ButtonOwnProps,
  'variant' | 'color' | 'size' | 'startIcon' | 'endIcon' | 'fullWidth' | 'sx'
> & { href: string; children: ReactNode };

/** An MUI Button that navigates with Next's Link. Usable from server components. */
export function LinkButton({ href, children, ...props }: LinkButtonProps) {
  return (
    <Button component={Link} href={href} {...props}>
      {children}
    </Button>
  );
}
