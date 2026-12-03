'use client'

import { useEffect, useState } from 'react'
import { Eye, EyeOff, Copy, Check, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { revealSecret } from '@/lib/actions/secrets'
import { unwrap } from '@/lib/action-result'
import { copyToClipboard } from '@/lib/clipboard'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

// Le mot de passe affiché est masqué seul après ce délai
const AUTO_HIDE_MS = 30_000

interface SecretValueProps {
    secretId: string
    className?: string
}

export function SecretValue({ secretId, className }: SecretValueProps) {
    const [value, setValue] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        if (value === null) return
        const timer = setTimeout(() => setValue(null), AUTO_HIDE_MS)
        return () => clearTimeout(timer)
    }, [value])

    const fetchValue = async () => {
        setLoading(true)
        try {
            return await revealSecret(secretId).then(unwrap)
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Impossible de déchiffrer le secret')
            return null
        } finally {
            setLoading(false)
        }
    }

    const handleReveal = async () => {
        setValue(value === null ? await fetchValue() : null)
    }

    const handleCopy = async () => {
        // Promesse non attendue : Safari exige que la copie démarre pendant le clic
        if (await copyToClipboard(value ?? revealSecret(secretId).then(unwrap), 'Mot de passe')) {
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        }
    }

    return (
        <div className={cn('flex items-center gap-1', className)}>
            <div className="font-mono text-sm border rounded px-2 py-1 bg-muted/50 min-w-0 flex-1 select-all break-all">
                {value ?? '••••••••••••••••'}
            </div>

            <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={handleReveal}
                disabled={loading}
                aria-label={value === null ? 'Afficher le mot de passe' : 'Masquer le mot de passe'}
            >
                {loading
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : value === null ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </Button>

            <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={handleCopy}
                disabled={loading}
                aria-label="Copier le mot de passe"
            >
                {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
            </Button>
        </div>
    )
}
