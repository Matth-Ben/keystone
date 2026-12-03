import Link from 'next/link'
import { Button } from '@/components/ui/button'

export default function NotFound() {
    return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-4 text-center">
            <h1 className="text-2xl font-bold">Page introuvable</h1>
            <p className="text-sm text-muted-foreground">
                Cet élément n&apos;existe pas ou vous n&apos;y avez pas accès.
            </p>
            <Button asChild>
                <Link href="/secrets">Retour aux secrets</Link>
            </Button>
        </div>
    )
}
