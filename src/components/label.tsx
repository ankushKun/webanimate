import React from 'react'
import { cn } from '../lib/utils'
import { LucideIcon } from 'lucide-react'

export interface LabelProps {
    children: React.ReactNode
    className?: string
    icon?: LucideIcon
}

export const Label = ({ children, className, icon: Icon }: LabelProps) => (
    <div className={cn("flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 mb-1.5", className)}>
        {Icon && <Icon size={12} strokeWidth={2.5} />}
        {children}
    </div>
)
