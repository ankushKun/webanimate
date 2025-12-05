import React from 'react'
import { cn } from '../lib/utils'

export interface CardProps {
    children: React.ReactNode
    className?: string
    title?: string
    action?: React.ReactNode
}

export const Card = ({ children, className, title, action }: CardProps) => (
    <div className={cn("bg-card/40 backdrop-blur-sm border border-border/50 rounded-xl overflow-hidden", className)}>
        {(title || action) && (
            <div className="px-3 py-2 border-b border-border/30 flex items-center justify-between bg-muted/20">
                {title && <h3 className="text-xs font-semibold text-foreground/80">{title}</h3>}
                {action && <div>{action}</div>}
            </div>
        )}
        <div className="p-3">
            {children}
        </div>
    </div>
)
