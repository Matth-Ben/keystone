-- Aligne le schéma sur ce que le code attend.
BEGIN;

-- La contrainte actuelle (client_id IS NOT NULL OR organization_id IS NOT NULL)
-- interdit tout secret personnel. La nouvelle règle : un secret rattaché à un
-- client appartient forcément à une organisation.
-- NOT VALID : les lignes existantes ne sont pas revérifiées.
DO $$
DECLARE c record;
BEGIN
    FOR c IN
        SELECT conname FROM pg_constraint
        WHERE conrelid = 'public.secrets'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%client_id IS NOT NULL%organization_id IS NOT NULL%'
    LOOP
        EXECUTE format('ALTER TABLE public.secrets DROP CONSTRAINT %I', c.conname);
    END LOOP;
END $$;

ALTER TABLE public.secrets DROP CONSTRAINT IF EXISTS secrets_client_requires_org;
ALTER TABLE public.secrets
    ADD CONSTRAINT secrets_client_requires_org
    CHECK (client_id IS NULL OR organization_id IS NOT NULL) NOT VALID;

-- Le formulaire client propose une description, absente de la table.
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS description text;

-- Dossiers personnels : la migration précédente n'a été appliquée qu'en partie.
-- Si un index échoue, des dossiers portent le même nom : les renommer puis relancer.
ALTER TABLE public.secret_folders ALTER COLUMN organization_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS unique_folder_name_per_org
    ON public.secret_folders (organization_id, name) WHERE organization_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS unique_folder_name_per_user
    ON public.secret_folders (created_by, name) WHERE organization_id IS NULL;

COMMIT;
