import Image from 'next/image'
import { cn } from '@/lib/utils'

type TakuLogoProps = { variant?: 'mark' | 'horizontal' | 'stacked'; className?: string }

export function TakuLogo({ variant = 'horizontal', className }: TakuLogoProps) {
  if (variant === 'mark') return <span aria-label="Taku" role="img" className={cn('inline-block', className)}><Image src="/logo.png" alt="" width={48} height={48} className="size-10 object-contain"/></span>
  return <span className={cn('inline-flex items-center gap-2 text-foreground', className)}><Image src="/logo.png" alt="" aria-hidden="true" width={48} height={48} className={cn('object-contain', variant === 'stacked' ? 'size-11' : 'size-9')}/><span className={cn('font-sora text-xl font-semibold tracking-tight', variant === 'stacked' && 'text-2xl')}>Taku</span></span>
}
