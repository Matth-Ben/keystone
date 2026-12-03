'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath } from 'next/cache'
import { requireOrgRole, assertCanWrite, assertCanDelete } from '@/lib/rbac'
import { requireUser, getMemberships } from '@/lib/access'
import { clientSchema, parseInput } from '@/lib/validation'
import { runAction, UserError } from '@/lib/action-result'

export interface Client {
    id: string
    name: string
    website: string | null
    description?: string | null
    organization_id: string
    logo_url: string | null
    links?: { label: string; url: string }[] | null
    drive_folder_url?: string | null
    created_at: string
}

// En modification : un champ absent est inchangé, un champ à null est effacé.
export interface ClientInput {
    name?: string
    website?: string | null
    description?: string | null
    drive_folder_url?: string | null
    links?: { label: string; url: string }[]
}

export async function getClients(organizationId: string, query?: string) {
    // Tous les rôles peuvent lire
    await requireOrgRole(organizationId)

    const adminClient = createAdminClient() as any
    let dbQuery = adminClient
        .from('clients')
        .select('*')
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .order('name', { ascending: true })

    if (query) {
        dbQuery = dbQuery.ilike('name', `%${query}%`)
    }

    const { data: clients, error } = await dbQuery

    if (error) {
        console.error('Error fetching clients:', error)
        throw new UserError('Erreur lors de la récupération des clients')
    }

    return clients as Client[]
}

/**
 * Clients de toutes les organisations de l'utilisateur
 */
export async function getAllUserClients(): Promise<Client[]> {
    const user = await requireUser()
    const orgIds = (await getMemberships(user.id)).map((m) => m.organization_id)
    if (orgIds.length === 0) return []

    const adminClient = createAdminClient() as any
    const { data: clients, error } = await adminClient
        .from('clients')
        .select('*')
        .in('organization_id', orgIds)
        .is('deleted_at', null)
        .order('name', { ascending: true })

    if (error) {
        console.error('Error fetching all user clients:', error)
        throw new UserError('Erreur lors de la récupération des clients')
    }

    return clients as Client[]
}

async function findClient(clientId: string): Promise<Client> {
    const adminClient = createAdminClient() as any
    const { data: client, error } = await adminClient
        .from('clients')
        .select('*')
        .eq('id', clientId)
        .is('deleted_at', null)
        .single()

    if (error || !client) throw new UserError('Client non trouvé')
    return client as Client
}

export async function getClient(clientId: string) {
    const client = await findClient(clientId)
    await requireOrgRole(client.organization_id)
    return client
}

export async function createClient(...args: Parameters<typeof createClientImpl>) {
    return runAction(() => createClientImpl(...args))
}

async function createClientImpl(data: ClientInput & { name: string; organizationId: string }) {
    const { role } = await requireOrgRole(data.organizationId)
    assertCanWrite(role)

    const values = parseInput(clientSchema, data)
    const adminClient = createAdminClient() as any

    const { data: newClient, error } = await adminClient
        .from('clients')
        .insert({
            name: values.name,
            website: values.website,
            drive_folder_url: values.drive_folder_url,
            // Envoyé seulement s'il est rempli : la colonne vient d'une migration
            ...(values.description ? { description: values.description } : {}),
            organization_id: data.organizationId,
        })
        .select()
        .single()

    if (error) {
        console.error('Error creating client:', error)
        throw new UserError('Erreur lors de la création du client')
    }

    revalidatePath('/clients')
    return newClient as Client
}

export async function updateClient(...args: Parameters<typeof updateClientImpl>) {
    return runAction(() => updateClientImpl(...args))
}

async function updateClientImpl(clientId: string, data: ClientInput) {
    const currentClient = await findClient(clientId)
    const { role } = await requireOrgRole(currentClient.organization_id)
    assertCanWrite(role)

    // Les clés à undefined sont ignorées par Supabase
    const { description, ...rest } = parseInput(clientSchema.partial(), data)
    const descriptionChanged = description !== undefined && (description || '') !== (currentClient.description || '')

    const adminClient = createAdminClient() as any
    const { error } = await adminClient
        .from('clients')
        .update({
            ...rest,
            ...(descriptionChanged ? { description } : {}),
            updated_at: new Date().toISOString(),
        })
        .eq('id', clientId)

    if (error) {
        console.error('Error updating client:', error)
        throw new UserError('Erreur lors de la mise à jour du client')
    }

    revalidatePath('/clients')
    revalidatePath(`/clients/${clientId}`)
    return { success: true }
}

/** Suppression logique du client et de ses secrets : rien n'est effacé en base. */
export async function deleteClient(...args: Parameters<typeof deleteClientImpl>) {
    return runAction(() => deleteClientImpl(...args))
}

async function deleteClientImpl(clientId: string) {
    const currentClient = await findClient(clientId)
    const { role } = await requireOrgRole(currentClient.organization_id)
    assertCanDelete(role)

    const adminClient = createAdminClient() as any
    const deletedAt = new Date().toISOString()

    // Même horodatage : permet de restaurer l'ensemble en une fois
    const { error: secretsError } = await adminClient
        .from('secrets')
        .update({ deleted_at: deletedAt })
        .eq('client_id', clientId)
        .is('deleted_at', null)

    if (secretsError) {
        console.error('Error deleting client secrets:', secretsError)
        throw new UserError('Erreur lors de la suppression du client')
    }

    const { error } = await adminClient
        .from('clients')
        .update({ deleted_at: deletedAt })
        .eq('id', clientId)

    if (error) {
        console.error('Error deleting client:', error)
        throw new UserError('Erreur lors de la suppression du client')
    }

    revalidatePath('/clients')
    revalidatePath('/secrets')
    return { success: true }
}
