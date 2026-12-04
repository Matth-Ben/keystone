import { Suspense } from 'react'
import { getOrganizationCookie, isPersonalView } from '@/lib/actions/organization-cookie'
import { SecretsLoader } from '@/components/secrets/secrets-loader'
import { SecretsSkeleton } from '@/components/secrets/secrets-skeleton'

export const metadata = {
    title: 'Tous les Secrets',
}

export default async function SecretsPage() {
    // Récupérer uniquement les cookies pour l'en-tête (très rapide)
    const organizationId = await getOrganizationCookie()
    const [title, subtitle] = organizationId
        ? ['Tous les secrets', 'Les secrets de votre organisation, de A à Z.']
        : (await isPersonalView())
            ? ['Mes secrets', 'Vos secrets personnels, visibles par vous seul.']
            : ['Tout', 'Vos secrets personnels et ceux de vos organisations.']

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
                <p className="text-muted-foreground">{subtitle}</p>
            </div>

            <Suspense fallback={<SecretsSkeleton />}>
                <SecretsLoader />
            </Suspense>
        </div>
    )
}
