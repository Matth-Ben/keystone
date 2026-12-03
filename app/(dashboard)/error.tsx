'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'

export default function DashboardError({ error, reset }: { error: Error; reset: () => void }) {
    useEffect(() => {
        console.error(error)
    }, [error])

    return (
        <div className="flex h-[50vh] flex-col items-center justify-center gap-3 text-center">
            <h2 className="text-xl font-semibold">Quelque chose s&apos;est mal passé</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
                La page n&apos;a pas pu être chargée.
            </p>
            <Button onClick={reset}>Réessayer</Button>
        </div>
    )
}
