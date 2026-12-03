'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath } from 'next/cache'
import { getClient } from './clients'
import { requireOrgRole, assertCanWrite, assertCanDelete } from '@/lib/rbac'
import { runAction, UserError } from '@/lib/action-result'

export interface Project {
    id: string
    name: string
    client_id: string
    // Calculé depuis le client : la table projects n'a pas cette colonne
    organization_id: string
    created_at: string
}

// Vérifie l'accès à un projet et retourne le projet + le rôle de l'utilisateur
async function checkProjectAccess(projectId: string) {
    const adminClient = createAdminClient() as any

    const { data, error } = await adminClient
        .from('projects')
        .select('*, clients(organization_id, deleted_at)')
        .eq('id', projectId)
        .is('deleted_at', null)
        .single()

    // Les projets d'un client supprimé le sont aussi
    if (error || !data || data.clients.deleted_at) {
        throw new UserError('Projet non trouvé')
    }

    const { clients, ...row } = data
    const project = { ...row, organization_id: clients.organization_id } as Project
    const { userId, role } = await requireOrgRole(project.organization_id)

    return { userId, role, project }
}

export async function getProjects(clientId: string) {
    // Vérifie l'accès au client (et donc à l'organisation)
    const client = await getClient(clientId)
    const adminClient = createAdminClient() as any

    const { data, error } = await adminClient
        .from('projects')
        .select('*')
        .eq('client_id', clientId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })

    if (error) {
        console.error('Error fetching projects:', error)
        throw new UserError('Erreur lors de la récupération des projets')
    }

    return data.map((p: Project) => ({ ...p, organization_id: client.organization_id })) as Project[]
}

export async function getProject(projectId: string) {
    const { project } = await checkProjectAccess(projectId)
    return project
}

export async function createProject(...args: Parameters<typeof createProjectImpl>) {
    return runAction(() => createProjectImpl(...args))
}

async function createProjectImpl(data: { name: string; clientId: string }) {
    const client = await getClient(data.clientId)
    const { role } = await requireOrgRole(client.organization_id)
    assertCanWrite(role)

    const adminClient = createAdminClient() as any
    const { data: newProject, error } = await adminClient
        .from('projects')
        .insert({ name: data.name, client_id: data.clientId })
        .select()
        .single()

    if (error) {
        console.error('Error creating project:', error)
        throw new UserError('Erreur lors de la création du projet')
    }

    revalidatePath(`/clients/${data.clientId}`)
    return { ...newProject, organization_id: client.organization_id } as Project
}

export async function updateProject(projectId: string, data: { name?: string }) {
    const { project, role } = await checkProjectAccess(projectId)
    assertCanWrite(role)

    const adminClient = createAdminClient() as any
    const { error } = await adminClient
        .from('projects')
        .update({ name: data.name })
        .eq('id', projectId)

    if (error) {
        console.error('Error updating project:', error)
        throw new UserError('Erreur lors de la mise à jour du projet')
    }

    revalidatePath(`/projects/${projectId}`)
    revalidatePath(`/clients/${project.client_id}`)
    return { success: true }
}

export async function deleteProject(...args: Parameters<typeof deleteProjectImpl>) {
    return runAction(() => deleteProjectImpl(...args))
}

async function deleteProjectImpl(projectId: string) {
    const { project, role } = await checkProjectAccess(projectId)
    assertCanDelete(role)

    // Suppression logique
    const adminClient = createAdminClient() as any
    const { error } = await adminClient
        .from('projects')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', projectId)

    if (error) {
        console.error('Error deleting project:', error)
        throw new UserError('Erreur lors de la suppression du projet')
    }

    revalidatePath(`/clients/${project.client_id}`)
    return { success: true }
}
