'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { requireUser, getMemberships } from '@/lib/access'

interface SearchResult {
    type: 'client' | 'project' | 'secret'
    id: string
    name: string
    description?: string
}

interface SearchableSecret {
    id: string
    title: string
    type: string
    username: string | null
    host: string | null
    url: string | null
    tags: string[] | null
    clients: { name: string } | null
}

const SEARCH_COLUMNS = 'id, title, type, username, host, url, tags, clients(name)'

export async function globalSearch(query: string, organizationId: string | null): Promise<SearchResult[]> {
    if (!query || query.trim().length < 2) return []

    const user = await requireUser()
    const memberOrgIds = (await getMemberships(user.id)).map((m) => m.organization_id)

    if (organizationId && !memberOrgIds.includes(organizationId)) {
        throw new Error('Accès refusé à cette organisation')
    }

    // Mode organisation : cette organisation. Sinon : tout ce qui est accessible.
    const orgIds = organizationId ? [organizationId] : memberOrgIds
    const adminClient = createAdminClient() as any
    const results: SearchResult[] = []
    const terms = query.trim().toLowerCase().split(/\s+/)

    if (orgIds.length > 0) {
        const { data: clients } = await adminClient
            .from('clients')
            .select('id, name, website')
            .in('organization_id', orgIds)
            .is('deleted_at', null)
            .ilike('name', `%${query.trim()}%`)
            .limit(5)

        for (const client of clients || []) {
            results.push({
                type: 'client',
                id: client.id,
                name: client.name,
                description: client.website || undefined,
            })
        }

        // Les projets héritent de l'organisation de leur client
        const { data: projects } = await adminClient
            .from('projects')
            .select('id, name, clients!inner(name, organization_id, deleted_at)')
            .in('clients.organization_id', orgIds)
            .is('clients.deleted_at', null)
            .is('deleted_at', null)
            .ilike('name', `%${query.trim()}%`)
            .limit(5)

        for (const project of projects || []) {
            results.push({
                type: 'project',
                id: project.id,
                name: project.name,
                description: project.clients?.name || undefined,
            })
        }
    }

    const secrets = () => adminClient.from('secrets').select(SEARCH_COLUMNS).is('deleted_at', null)
    const responses = await Promise.all([
        ...(organizationId ? [] : [secrets().is('organization_id', null).eq('created_by', user.id)]),
        ...(orgIds.length > 0 ? [secrets().in('organization_id', orgIds)] : []),
    ])

    // Filtrage ici pour chercher dans plusieurs champs à la fois ("client prod")
    const matches = responses
        .flatMap((r: any) => (r.data || []) as SearchableSecret[])
        .filter((s) => {
            const haystack = [s.clients?.name, s.title, s.type, s.username, s.host, s.url, ...(s.tags || [])]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
            return terms.every((term) => haystack.includes(term))
        })

    for (const secret of matches.slice(0, 8)) {
        results.push({
            type: 'secret',
            id: secret.id,
            name: secret.clients?.name ? `${secret.clients.name} - ${secret.title}` : secret.title,
            description: [secret.type, secret.username].filter(Boolean).join(' · '),
        })
    }

    return results
}
