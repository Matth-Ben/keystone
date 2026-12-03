-- URGENT. Peut être appliquée seule, sans déployer le code.
--
-- 1. Un utilisateur connecté pouvait s'ajouter lui-même à n'importe quelle
--    organisation, avec n'importe quel rôle. L'application ajoute les membres
--    avec la clé service_role (et le trigger add_owner_as_admin), qui ne
--    dépendent pas de ces règles.
DROP POLICY IF EXISTS "insert_own_membership" ON public.organization_members;
DROP POLICY IF EXISTS "Users can insert members" ON public.organization_members;

-- 2. get_user_org_ids permettait à un visiteur anonyme de lister les
--    organisations de n'importe quel utilisateur.
REVOKE EXECUTE ON FUNCTION public.get_user_org_ids(uuid) FROM PUBLIC, anon, authenticated;

-- 3. Les fonctions SECURITY DEFINER doivent avoir un search_path fixe.
ALTER FUNCTION public.add_owner_as_admin() SET search_path = public;
ALTER FUNCTION public.log_secret_access() SET search_path = public;
