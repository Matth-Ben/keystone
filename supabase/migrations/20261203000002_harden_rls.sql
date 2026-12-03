-- Durcissement des règles RLS. Compatible avec le code actuellement déployé,
-- à une exception près : l'ancienne recherche ne montre plus de secrets aux lecteurs.
--
-- L'application écrit avec la clé service_role. L'extension navigateur utilise
-- la session de l'utilisateur : elle LIT secrets, clients et user_organizations,
-- et INSÈRE des secrets. Ces usages restent autorisés.
BEGIN;

-- secrets ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Enable insert for authenticated users" ON public.secrets;
DROP POLICY IF EXISTS "Enable update for users based on created_by" ON public.secrets;
DROP POLICY IF EXISTS "Enable delete for users based on created_by" ON public.secrets;
DROP POLICY IF EXISTS "Enable select for users based on created_by" ON public.secrets;
DROP POLICY IF EXISTS "Users can view secrets of their organization" ON public.secrets;
DROP POLICY IF EXISTS "Members can view secrets based on role" ON public.secrets;
DROP POLICY IF EXISTS "Admins and members can manage secrets" ON public.secrets;
DROP POLICY IF EXISTS "secrets_select" ON public.secrets;
DROP POLICY IF EXISTS "secrets_insert" ON public.secrets;

-- Les lecteurs ne peuvent pas révéler : ils ne reçoivent pas le mot de passe
-- chiffré en accès direct. Un membre retiré ne voit plus les secrets qu'il a créés.
CREATE POLICY "secrets_select" ON public.secrets FOR SELECT TO authenticated
USING (
    (organization_id IS NULL AND created_by = auth.uid())
    OR EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.organization_id = secrets.organization_id
          AND m.user_id = auth.uid()
          AND m.role IN ('admin', 'member')
    )
);

CREATE POLICY "secrets_insert" ON public.secrets FOR INSERT TO authenticated
WITH CHECK (
    created_by = auth.uid()
    AND (
        (
            organization_id IS NULL
            AND client_id IS NULL
            AND (folder_id IS NULL OR EXISTS (
                SELECT 1 FROM public.secret_folders f
                WHERE f.id = secrets.folder_id
                  AND f.organization_id IS NULL
                  AND f.created_by = auth.uid()
            ))
        )
        OR (
            EXISTS (
                SELECT 1 FROM public.organization_members m
                WHERE m.organization_id = secrets.organization_id
                  AND m.user_id = auth.uid()
                  AND m.role IN ('admin', 'member')
            )
            AND (client_id IS NULL OR EXISTS (
                SELECT 1 FROM public.clients c
                WHERE c.id = secrets.client_id
                  AND c.organization_id = secrets.organization_id
            ))
            AND (folder_id IS NULL OR EXISTS (
                SELECT 1 FROM public.secret_folders f
                WHERE f.id = secrets.folder_id
                  AND f.organization_id = secrets.organization_id
            ))
        )
    )
);

-- secret_folders ---------------------------------------------------------------
DROP POLICY IF EXISTS "org_members_can_select_folders" ON public.secret_folders;
DROP POLICY IF EXISTS "org_members_can_insert_folders" ON public.secret_folders;
DROP POLICY IF EXISTS "org_members_can_update_folders" ON public.secret_folders;
DROP POLICY IF EXISTS "org_admins_can_delete_folders" ON public.secret_folders;
DROP POLICY IF EXISTS "users_can_select_folders" ON public.secret_folders;
DROP POLICY IF EXISTS "users_can_insert_folders" ON public.secret_folders;
DROP POLICY IF EXISTS "users_can_update_folders" ON public.secret_folders;
DROP POLICY IF EXISTS "users_can_delete_folders" ON public.secret_folders;
DROP POLICY IF EXISTS "secret_folders_select" ON public.secret_folders;

CREATE POLICY "secret_folders_select" ON public.secret_folders FOR SELECT TO authenticated
USING (
    (organization_id IS NULL AND created_by = auth.uid())
    OR EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.organization_id = secret_folders.organization_id
          AND m.user_id = auth.uid()
    )
);

-- Écritures directes inutiles à l'application ---------------------------------
DROP POLICY IF EXISTS "Members can manage clients" ON public.clients;
DROP POLICY IF EXISTS "Members can manage projects" ON public.projects;
DROP POLICY IF EXISTS "Members can manage quick links" ON public.quick_links;
DROP POLICY IF EXISTS "create_org" ON public.organizations;
DROP POLICY IF EXISTS "Users can create organizations" ON public.organizations;
DROP POLICY IF EXISTS "Organization admins can update" ON public.organizations;

-- Les jetons d'invitation ne sont lisibles que par les admins.
DROP POLICY IF EXISTS "Members can view organization invitations" ON public.invitations;
DROP POLICY IF EXISTS "invitations_select_admins" ON public.invitations;
CREATE POLICY "invitations_select_admins" ON public.invitations FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.organization_id = invitations.organization_id
          AND m.user_id = auth.uid()
          AND m.role = 'admin'
    )
);

COMMIT;
