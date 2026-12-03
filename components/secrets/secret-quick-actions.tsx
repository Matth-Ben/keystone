'use client'

import { useState } from 'react'
import { KeyRound, User, ExternalLink, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { revealSecret, type Secret } from '@/lib/actions/secrets'
import { unwrap } from '@/lib/action-result'
import { copyToClipboard } from '@/lib/clipboard'

export const externalUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`)

/** Actions directes depuis une ligne, sans ouvrir le détail. */
export function SecretQuickActions({ secret, canReveal }: { secret: Secret; canReveal: boolean }) {
    const [loading, setLoading] = useState(false)

    const copyPassword = async () => {
        setLoading(true)
        // La promesse est passée telle quelle : voir copyToClipboard (Safari)
        await copyToClipboard(revealSecret(secret.id).then(unwrap), 'Mot de passe')
        setLoading(false)
    }

    return (
        // La ligne est cliquable : les boutons ne doivent pas l'ouvrir
        <div
            className="ml-auto flex shrink-0 items-center gap-0.5"
            onClick={(e) => e.stopPropagation()}
        >
            {secret.username && (
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    title="Copier l'identifiant"
                    aria-label={`Copier l'identifiant de ${secret.title}`}
                    onClick={() => copyToClipboard(secret.username!, 'Identifiant')}
                >
                    <User className="h-4 w-4" />
                </Button>
            )}
            {canReveal && (
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    title="Copier le mot de passe"
                    aria-label={`Copier le mot de passe de ${secret.title}`}
                    disabled={loading}
                    onClick={copyPassword}
                >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                </Button>
            )}
            {secret.url && (
                <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                    <a
                        href={externalUrl(secret.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ouvrir l'URL"
                        aria-label={`Ouvrir l'URL de ${secret.title}`}
                    >
                        <ExternalLink className="h-4 w-4" />
                    </a>
                </Button>
            )}
        </div>
    )
}
