import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'outline-rose'

const VARIANT_CLASS: Record<Variant, string> = {
  primary: 'text-white',
  secondary: 'border',
  'outline-rose': 'border',
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const style =
    variant === 'primary'
      ? { background: props.disabled ? 'var(--color-border)' : 'var(--color-green)' }
      : variant === 'outline-rose'
        ? { borderColor: 'var(--color-rose)', color: 'var(--color-rose)', background: 'transparent' }
        : { borderColor: 'var(--color-border)', color: 'var(--color-ink)', background: 'var(--color-surface)' }

  return (
    <button
      {...props}
      className={`rounded-[10px] px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed ${VARIANT_CLASS[variant]} ${className}`}
      style={style}
    />
  )
}
