import type { ButtonHTMLAttributes } from 'react';
export function PlayButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} />;
}
