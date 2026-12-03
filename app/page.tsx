import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserOrganizations } from '@/lib/actions/organizations'

export default async function Home() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // redirect() lève une exception : on choisit la destination dans le try,
  // et on redirige en dehors
  let destination = '/secrets'
  try {
    const organizations = await getUserOrganizations()
    if (organizations.length === 0) {
      destination = '/onboarding'
    }
  } catch (error) {
    // En cas d'erreur, on reste sur /secrets
    console.error('Error loading organizations:', error)
  }

  redirect(destination)
}
