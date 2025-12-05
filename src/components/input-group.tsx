import React from 'react'
import { cn } from '../lib/utils'

export interface InputGroupProps {
    children: React.ReactNode
    className?: string
}

export const InputGroup = ({ children, className }: InputGroupProps) => (
    <div className={cn("flex items-center gap-2 bg-secondary/30 p-1 rounded-lg border border-border/50", className)}>
        {children}
    </div>
)
