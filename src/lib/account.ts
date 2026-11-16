import type { SupabaseClient, User } from '@supabase/supabase-js'

/*
  Who's signed in, plus the account actions the Settings window offers.
  Only exists when the app uses the hosted database (Supabase). In browser-only mode
  there's no sign-in, so there's no account.
*/
export type Account = {
  name: string
  email: string
  signOut: () => void
  updateName: (name: string) => Promise<void>
  changePassword: (password: string) => Promise<void>
}

/** "ori.statlender@x.com" → "Ori Statlender", used until you set a name yourself. */
function nameFromEmail(email: string) {
  return email
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ')
}

export function accountFromUser(client: SupabaseClient, user: User): Account {
  const email = user.email ?? ''
  const meta = user.user_metadata ?? {}
  const name = (meta.name || meta.full_name || '').trim() || nameFromEmail(email) || 'You'
  return {
    name,
    email,
    signOut: () => void client.auth.signOut(),
    // The name lives on the sign-in account itself, so no database change is needed.
    updateName: async (n) => {
      const { error } = await client.auth.updateUser({ data: { name: n.trim() } })
      if (error) throw error
    },
    changePassword: async (password) => {
      const { error } = await client.auth.updateUser({ password })
      if (error) throw error
    },
  }
}

/** Up to two initials for the little avatar circle. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}
