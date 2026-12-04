import { getAllSecrets, getAllUserSecrets, getPersonalSecrets } from '@/lib/actions/secrets'
import { getOrganizationCookie, isPersonalView } from '@/lib/actions/organization-cookie'
import { getFolders, getAllUserFolders, getPersonalFolders } from '@/lib/actions/folders'
import { getClients, getAllUserClients } from '@/lib/actions/clients'
import { SecretsPageContent } from '@/components/secrets/secrets-page-content'
import { getUserOrganizations } from '@/lib/actions/organizations'
import type { OrgRole } from '@/lib/rbac'

export async function SecretsLoader() {
    const organizationId = await getOrganizationCookie()

    if (organizationId) {
        // Mode organisation : charger secrets, dossiers et clients en parallèle
        const [secretsResult, foldersResult, clientsResult] = await Promise.all([
            getAllSecrets(organizationId),
            getFolders(organizationId),
            getClients(organizationId)
        ])

        return (
            <SecretsPageContent
                key={organizationId}
                secrets={secretsResult.secrets}
                folders={foldersResult}
                clients={clientsResult}
                organizationId={organizationId}
                role={secretsResult.role}
            />
        )
    } else if (await isPersonalView()) {
        const [secrets, folders] = await Promise.all([getPersonalSecrets(), getPersonalFolders()])

        return (
            <SecretsPageContent
                key="personal"
                secrets={secrets}
                folders={folders}
                clients={[]}
                organizationId={null}
                role="admin"
            />
        )
    } else {
        // « Tout afficher » : secrets personnels + orgs, dossiers personnels + orgs, clients des orgs
        const [secrets, folders, clients, organizations] = await Promise.all([
            getAllUserSecrets(),
            getAllUserFolders(),
            getAllUserClients(),
            getUserOrganizations()
        ])
        const rolesByOrg = Object.fromEntries(
            organizations.map((o: { id: string; role: OrgRole }) => [o.id, o.role])
        )

        const orgNames = Object.fromEntries(
            organizations.map((o: { id: string; name: string }) => [o.id, o.name])
        )

        return (
            <SecretsPageContent
                key="all"
                secrets={secrets}
                folders={folders}
                clients={clients}
                organizationId={null}
                role="admin"
                rolesByOrg={rolesByOrg}
                orgNames={orgNames}
            />
        )
    }
}
